'use strict';

const crypto = require('crypto');
const QRCode = require('qrcode');
const { User } = require('../../models');
const { createApiToken } = require('../users/apiTokenService');
const { ValidationError, UnauthorizedError } = require('../../shared/errors');
const { assertNotSuspended } = require('../../services/accountSuspension');

// Pairing codes connect the Android app to an account without typing a
// password into the phone: the web app (or an in-app browser tab, for SSO
// accounts) asks for a short-lived code, the phone redeems it once and gets
// its own API key in return. Codes live in memory only, hashed, for a few
// minutes, which is fine for tududi's single-process deployment: a restart
// simply means pairing again.

const CODE_TTL_MS = 5 * 60 * 1000;
const MAX_PENDING_PER_USER = 5;
const MAX_PENDING_TOTAL = 1000;
const DEVICE_NAME_MAX = 60;

const pending = new Map(); // sha256(code) -> { userId, expiresAt, codeChallenge }

const hash = (value) =>
    crypto.createHash('sha256').update(String(value)).digest('hex');

const base64url = (buffer) =>
    buffer
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

function prune(now = Date.now()) {
    for (const [key, entry] of pending) {
        if (entry.expiresAt <= now) pending.delete(key);
    }
}

function pendingCountFor(userId) {
    let count = 0;
    for (const entry of pending.values()) {
        if (entry.userId === userId) count++;
    }
    return count;
}

// PKCE (RFC 7636, S256 only): an app that starts the browser flow sends the
// challenge here and the verifier on redeem, so a code caught on its way
// back to the app cannot be used by anyone else.
function isValidChallenge(challenge) {
    return (
        typeof challenge === 'string' && /^[A-Za-z0-9_-]{43}$/.test(challenge)
    );
}

function createPairing(userId, { codeChallenge } = {}, now = Date.now()) {
    if (codeChallenge !== undefined && codeChallenge !== null) {
        if (!isValidChallenge(codeChallenge)) {
            throw new ValidationError(
                'code_challenge must be a base64url SHA-256 value.'
            );
        }
    }
    prune(now);

    // Keep only the newest few codes per user, and a hard cap overall.
    if (pendingCountFor(userId) >= MAX_PENDING_PER_USER) {
        for (const [key, entry] of pending) {
            if (entry.userId === userId) {
                pending.delete(key);
                break;
            }
        }
    }
    if (pending.size >= MAX_PENDING_TOTAL) {
        const oldest = pending.keys().next().value;
        pending.delete(oldest);
    }

    const code = base64url(crypto.randomBytes(32));
    const expiresAt = now + CODE_TTL_MS;
    pending.set(hash(code), {
        userId,
        expiresAt,
        codeChallenge: codeChallenge || null,
    });
    return { code, expiresAt: new Date(expiresAt) };
}

function cleanDeviceName(name) {
    if (typeof name !== 'string') return null;
    // eslint-disable-next-line no-control-regex
    const cleaned = name.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    return cleaned ? cleaned.slice(0, DEVICE_NAME_MAX) : null;
}

async function redeemPairing(
    { code, codeVerifier, deviceName } = {},
    now = Date.now()
) {
    if (typeof code !== 'string' || !code) {
        throw new ValidationError('code is required.');
    }
    prune(now);

    const key = hash(code);
    const entry = pending.get(key);
    if (!entry) {
        throw new UnauthorizedError(
            'This pairing code has expired or was already used.'
        );
    }

    if (entry.codeChallenge) {
        const expected = Buffer.from(entry.codeChallenge);
        const actual = Buffer.from(
            typeof codeVerifier === 'string'
                ? base64url(
                      crypto.createHash('sha256').update(codeVerifier).digest()
                  )
                : ''
        );
        if (
            expected.length !== actual.length ||
            !crypto.timingSafeEqual(expected, actual)
        ) {
            // A wrong verifier burns the code: it was intercepted or mangled.
            pending.delete(key);
            throw new UnauthorizedError('Pairing could not be verified.');
        }
    }

    // Single use, whatever happens next.
    pending.delete(key);

    const user = await User.findByPk(entry.userId, {
        attributes: [
            'id',
            'uid',
            'email',
            'name',
            'surname',
            'timezone',
            'suspended_at',
        ],
    });
    if (!user) {
        throw new UnauthorizedError('This account no longer exists.');
    }
    assertNotSuspended(user);

    const device = cleanDeviceName(deviceName);
    const { rawToken, tokenRecord } = await createApiToken({
        userId: user.id,
        name: device ? `Android app (${device})` : 'Android app',
    });

    return {
        token: rawToken,
        api_key_id: tokenRecord.id,
        user: {
            uid: user.uid,
            email: user.email,
            name: user.name,
            surname: user.surname,
            timezone: user.timezone,
        },
    };
}

// The address the phone should use. The web app sends its own origin and
// base path; only plain http(s) URLs without credentials are accepted.
function cleanServerUrl(value) {
    if (typeof value !== 'string' || value.length > 2048) return null;
    let url;
    try {
        url = new URL(value);
    } catch {
        return null;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    url.search = '';
    url.hash = '';
    return url.toString().replace(/\/+$/, '');
}

// tududi://pair?server=...&code=... opens the app straight from the phone's
// camera; the app's own scanner reads the same link.
function pairLink(serverUrl, code) {
    const params = new URLSearchParams({ server: serverUrl, code });
    return `tududi://pair?${params.toString()}`;
}

async function pairQrSvg(link) {
    return QRCode.toString(link, {
        type: 'svg',
        margin: 1,
        errorCorrectionLevel: 'M',
    });
}

function _resetForTests() {
    pending.clear();
}

module.exports = {
    CODE_TTL_MS,
    createPairing,
    redeemPairing,
    isValidChallenge,
    cleanServerUrl,
    pairLink,
    pairQrSvg,
    _resetForTests,
};
