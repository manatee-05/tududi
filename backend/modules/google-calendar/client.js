'use strict';

// Talks to Google: the OAuth endpoints and the Calendar API. Nothing here
// touches the database except the tokens on the account row.

const axios = require('axios');
const { getConfig } = require('../../config/config');
const secretCipher = require('../../shared/crypto/secretCipher');
const { AppError } = require('../../shared/errors');

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const API_URL = 'https://www.googleapis.com/calendar/v3';
const PEOPLE_URL = 'https://people.googleapis.com/v1';
const TIMEOUT_MS = 20000;
// Renew a little early, so a token cannot run out halfway through a sync.
const EXPIRY_MARGIN_MS = 60 * 1000;

const EVENTS_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const LIST_SCOPE =
    'https://www.googleapis.com/auth/calendar.calendarlist.readonly';
const CONTACTS_SCOPE = 'https://www.googleapis.com/auth/contacts.readonly';
const SCOPES = ['openid', 'email', EVENTS_SCOPE, LIST_SCOPE];

// `googleStatus` is the HTTP status Google answered with, when it did.
class GoogleError extends AppError {
    constructor(message, googleStatus = null) {
        super(message, 502, 'GOOGLE_ERROR');
        this.googleStatus = googleStatus;
    }
}

class NeedsRelinkError extends AppError {
    constructor() {
        super('Link your Google account again', 409, 'GOOGLE_NEEDS_RELINK');
    }
}

function credentials() {
    const { clientId, clientSecret } = getConfig().googleCalendar;
    return clientId && clientSecret ? { clientId, clientSecret } : null;
}

const isConfigured = () => credentials() !== null;

const redirectUri = () =>
    `${getConfig().backendUrl.replace(/\/+$/, '')}/api/google-calendar/callback`;

// `contacts` asks for reading contacts on top; `email` suggests the account.
function authorizationUrl({ state, codeChallenge, contacts, email }) {
    const params = new URLSearchParams({
        client_id: credentials().clientId,
        redirect_uri: redirectUri(),
        response_type: 'code',
        scope: [...SCOPES, ...(contacts ? [CONTACTS_SCOPE] : [])].join(' '),
        ...(email ? { login_hint: email } : {}),
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        // Google only hands out a refresh token with these two.
        access_type: 'offline',
        prompt: 'consent',
    });
    return `${AUTH_URL}?${params}`;
}

async function postToken(fields) {
    const { clientId, clientSecret } = credentials();
    const { data } = await axios.post(
        TOKEN_URL,
        new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            ...fields,
        }).toString(),
        {
            timeout: TIMEOUT_MS,
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        }
    );
    return data;
}

// The ID token comes straight from Google over TLS in answer to our own
// request, so its claims can be read without checking the signature.
function readIdToken(idToken) {
    try {
        const claims = JSON.parse(
            Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8')
        );
        return { sub: claims.sub, email: claims.email };
    } catch {
        throw new GoogleError('Google did not say which account this is');
    }
}

async function exchangeCode(code, codeVerifier) {
    let data;
    try {
        data = await postToken({
            grant_type: 'authorization_code',
            code,
            code_verifier: codeVerifier,
            redirect_uri: redirectUri(),
        });
    } catch (err) {
        throw new GoogleError(
            'Google did not accept the link',
            err.response?.status
        );
    }
    return {
        ...readIdToken(data.id_token),
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: new Date(Date.now() + data.expires_in * 1000),
        scopes: data.scope || '',
    };
}

async function renewAccessToken(account) {
    let data;
    try {
        data = await postToken({
            grant_type: 'refresh_token',
            refresh_token: secretCipher.decrypt(
                account.refresh_token_encrypted
            ),
        });
    } catch (err) {
        if (err.response?.data?.error === 'invalid_grant') {
            await account.update({ needs_relink: true });
            throw new NeedsRelinkError();
        }
        throw new GoogleError('Could not reach Google', err.response?.status);
    }
    await account.update({
        access_token_encrypted: secretCipher.encrypt(data.access_token),
        access_token_expires_at: new Date(Date.now() + data.expires_in * 1000),
    });
    return data.access_token;
}

async function accessToken(account) {
    if (account.needs_relink) throw new NeedsRelinkError();
    const usable =
        account.access_token_encrypted &&
        account.access_token_expires_at &&
        account.access_token_expires_at.getTime() - EXPIRY_MARGIN_MS >
            Date.now();
    return usable
        ? secretCipher.decrypt(account.access_token_encrypted)
        : renewAccessToken(account);
}

// Calls the Calendar API, or another Google address given as `url`. A token Google turned down early is renewed once.
async function request(
    account,
    { method = 'GET', path, url = `${API_URL}${path}`, params, data, headers }
) {
    const send = (token) =>
        axios.request({
            method,
            url,
            params,
            data,
            timeout: TIMEOUT_MS,
            headers: { ...headers, Authorization: `Bearer ${token}` },
        });
    try {
        const token = await accessToken(account);
        try {
            return (await send(token)).data;
        } catch (err) {
            if (err.response?.status !== 401) throw err;
            return (await send(await renewAccessToken(account))).data;
        }
    } catch (err) {
        if (err instanceof AppError) throw err;
        const status = err.response?.status ?? null;
        throw new GoogleError(
            status
                ? err.response.data?.error?.message ||
                      'Google refused the request'
                : 'Could not reach Google',
            status
        );
    }
}

// Best effort: the link is removed here whether or not Google answers.
async function revoke(account) {
    try {
        await axios.post(
            REVOKE_URL,
            new URLSearchParams({
                token: secretCipher.decrypt(account.refresh_token_encrypted),
            }).toString(),
            {
                timeout: TIMEOUT_MS,
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
            }
        );
    } catch {
        // Already revoked, or Google is out of reach.
    }
}

module.exports = {
    EVENTS_SCOPE,
    LIST_SCOPE,
    CONTACTS_SCOPE,
    PEOPLE_URL,
    GoogleError,
    NeedsRelinkError,
    isConfigured,
    authorizationUrl,
    exchangeCode,
    request,
    revoke,
};
