'use strict';

// Linking and unlinking a Google account.

const crypto = require('crypto');
const client = require('./client');
const repository = require('./repository');
const sync = require('./sync');
const peopleRepository = require('../people/repository');
const stateManager = require('../oidc/stateManager');
const secretCipher = require('../../shared/crypto/secretCipher');
const { canRead } = require('./contacts');
const { ValidationError } = require('../../shared/errors');

// Kept apart from sign-in providers, whose states share the table.
const CALENDAR_STATE = 'google-calendar';
const CONTACTS_STATE = 'google-contacts';

// The outcomes the pages know how to explain. `contacts` says the link was
// started for contacts, so the answer belongs on the People page.
class LinkError extends Error {
    constructor(reason, contacts = false) {
        super(reason);
        this.reason = reason;
        this.contacts = contacts;
    }
}

async function start(userId, { contacts = false } = {}) {
    if (!client.isConfigured()) {
        throw new ValidationError('Google Calendar is not set up here');
    }
    if (!secretCipher.hasKeyMaterial()) {
        throw new ValidationError(
            'Cannot link Google: set TUDUDI_ENCRYPTION_KEY (or TUDUDI_SESSION_SECRET) on the server first'
        );
    }
    const account = await repository.findAccount(userId);
    if (contacts && !account) {
        throw new ValidationError('Link Google Calendar first');
    }
    const codeVerifier = crypto.randomBytes(48).toString('base64url');
    const { state } = await stateManager.createState(
        contacts ? CONTACTS_STATE : CALENDAR_STATE,
        null,
        { userId, codeVerifier }
    );
    return client.authorizationUrl({
        state,
        // A new link replaces the old one, so it asks for all of it again.
        contacts: contacts || canRead(account),
        email: contacts ? account.email : null,
        codeChallenge: crypto
            .createHash('sha256')
            .update(codeVerifier)
            .digest('base64url'),
    });
}

async function readState(state, userId) {
    let saved;
    try {
        saved = await stateManager.validateState(state);
    } catch {
        throw new LinkError('expired');
    }
    // Only the person who asked to link may finish, so nobody can be led
    // into linking someone else's Google account to their own.
    if (
        ![CALENDAR_STATE, CONTACTS_STATE].includes(saved.providerSlug) ||
        saved.userId !== userId
    ) {
        throw new LinkError('expired');
    }
    if (!(await stateManager.consumeState(state))) {
        throw new LinkError('expired');
    }
    return {
        codeVerifier: saved.codeVerifier,
        contacts: saved.providerSlug === CONTACTS_STATE,
    };
}

// Answers whether the link was started for contacts.
async function finish(userId, query) {
    const saved = await readState(query.state, userId);
    const { contacts } = saved;
    try {
        await saveLink(userId, query, saved);
    } catch (err) {
        if (err instanceof LinkError) err.contacts = contacts;
        throw err;
    }
    return { contacts };
}

async function saveLink(userId, { code, error }, saved) {
    if (error || !code) throw new LinkError('declined');

    let tokens;
    try {
        tokens = await client.exchangeCode(code, saved.codeVerifier);
    } catch {
        throw new LinkError('failed');
    }
    // Google lets people untick a permission on its page.
    const granted = tokens.scopes.split(' ');
    if (
        !granted.includes(client.EVENTS_SCOPE) ||
        !granted.includes(client.LIST_SCOPE) ||
        (saved.contacts && !granted.includes(client.CONTACTS_SCOPE))
    ) {
        throw new LinkError('permission');
    }
    if (!tokens.refreshToken || !tokens.sub) throw new LinkError('failed');

    const previous = await repository.findAccount(userId);
    if (previous && previous.google_sub !== tokens.sub) {
        // Asking for contacts must not swap the calendars underneath.
        if (saved.contacts) throw new LinkError('other_account');
        await peopleRepository.forgetGoogle(userId);
        await repository.deleteAccount(previous);
    }
    const account = await repository.saveAccount(userId, {
        google_sub: tokens.sub,
        email: tokens.email || '',
        refresh_token_encrypted: secretCipher.encrypt(tokens.refreshToken),
        access_token_encrypted: secretCipher.encrypt(tokens.accessToken),
        access_token_expires_at: tokens.expiresAt,
        scopes: tokens.scopes,
        needs_relink: false,
    });
    try {
        await sync.syncCalendarList(account);
    } catch {
        // The link itself worked. The next sync fills the list in.
    }
    // The first copy can take a while; the calendar page shows it when done.
    sync.syncAccount(account).catch(() => {});
}

async function unlink(userId) {
    const account = await repository.findAccount(userId);
    if (!account) return;
    await client.revoke(account);
    await repository.deleteAccount(account);
    await peopleRepository.forgetGoogle(userId);
}

module.exports = { LinkError, start, finish, unlink };
