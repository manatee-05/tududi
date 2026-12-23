'use strict';

// Linking and unlinking a Google account.

const crypto = require('crypto');
const client = require('./client');
const repository = require('./repository');
const sync = require('./sync');
const stateManager = require('../oidc/stateManager');
const secretCipher = require('../../shared/crypto/secretCipher');
const { ValidationError } = require('../../shared/errors');

// Kept apart from sign-in providers, whose states share the table.
const STATE_OWNER = 'google-calendar';

// The outcomes the calendar settings know how to explain.
class LinkError extends Error {
    constructor(reason) {
        super(reason);
        this.reason = reason;
    }
}

async function start(userId) {
    if (!client.isConfigured()) {
        throw new ValidationError('Google Calendar is not set up here');
    }
    if (!secretCipher.hasKeyMaterial()) {
        throw new ValidationError(
            'Cannot link Google: set TUDUDI_ENCRYPTION_KEY (or TUDUDI_SESSION_SECRET) on the server first'
        );
    }
    const codeVerifier = crypto.randomBytes(48).toString('base64url');
    const { state } = await stateManager.createState(STATE_OWNER, null, {
        userId,
        codeVerifier,
    });
    return client.authorizationUrl({
        state,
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
    if (saved.providerSlug !== STATE_OWNER || saved.userId !== userId) {
        throw new LinkError('expired');
    }
    if (!(await stateManager.consumeState(state))) {
        throw new LinkError('expired');
    }
    return saved;
}

async function finish(userId, { code, state, error }) {
    const saved = await readState(state, userId);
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
        !granted.includes(client.LIST_SCOPE)
    ) {
        throw new LinkError('permission');
    }
    if (!tokens.refreshToken || !tokens.sub) throw new LinkError('failed');

    const previous = await repository.findAccount(userId);
    if (previous && previous.google_sub !== tokens.sub) {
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
}

module.exports = { LinkError, start, finish, unlink };
