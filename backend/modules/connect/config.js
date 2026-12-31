'use strict';

// Settings for sharing data with the other Manatee ID projects. Read on every
// call, so nothing is fixed at start-up and tests can change them. Every list
// is empty by default, and an empty list accepts nobody.

// Commas or spaces; none of these values can contain either.
const list = (value) =>
    String(value || '')
        .split(/[\s,]+/)
        .filter(Boolean);

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

const normalizeIssuer = (issuer) => String(issuer || '').replace(/\/+$/, '');

// Keys and tokens are only fetched over HTTPS; plain HTTP is for local tests.
function isSecureUrl(value) {
    try {
        const url = new URL(value);
        return (
            url.protocol === 'https:' ||
            (url.protocol === 'http:' && LOOPBACK.has(url.hostname))
        );
    } catch {
        return false;
    }
}

function getSettings(env = process.env) {
    return {
        // Authentik gives every provider its own issuer by default, so each
        // calling project adds one.
        issuers: list(env.TUDUDI_CONNECT_ISSUERS).filter(isSecureUrl),
        audiences: list(env.TUDUDI_CONNECT_AUDIENCE),
        clientIds: list(env.TUDUDI_CONNECT_CLIENT_IDS),
        // The sign-in provider whose subjects name the users.
        providerSlug: env.TUDUDI_CONNECT_PROVIDER_SLUG || 'manatee-id',
        // Scopes of other projects that sign-in asks for.
        requestedScopes: list(env.TUDUDI_CONNECT_REQUEST_SCOPES),
    };
}

const isApiEnabled = (settings = getSettings()) =>
    settings.issuers.length > 0 &&
    settings.audiences.length > 0 &&
    settings.clientIds.length > 0;

module.exports = { getSettings, isApiEnabled, isSecureUrl, normalizeIssuer };
