'use strict';

const { createRemoteJWKSet, jwtVerify, decodeJwt } = require('jose');
const { getSettings, isSecureUrl, normalizeIssuer } = require('./config');
const { ConnectError, invalidToken } = require('./errors');

// The provider's published keys are asymmetric, so an HMAC or "none" token
// must never verify.
const ALGORITHMS = [
    'RS256',
    'RS384',
    'RS512',
    'PS256',
    'PS384',
    'PS512',
    'ES256',
    'ES384',
    'ES512',
    'EdDSA',
];
const DISCOVERY_TTL_MS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;
const CLOCK_TOLERANCE_SECONDS = 5;

const discovered = new Map(); // configured issuer -> { expires, result }

async function discover(issuer) {
    const response = await fetch(
        `${normalizeIssuer(issuer)}/.well-known/openid-configuration`,
        { redirect: 'error', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
    );
    if (!response.ok) throw new Error(`answered ${response.status}`);
    const document = await response.json();
    if (normalizeIssuer(document.issuer) !== normalizeIssuer(issuer)) {
        throw new Error('names a different issuer');
    }
    if (!isSecureUrl(document.jwks_uri)) throw new Error('has no usable keys');
    return {
        issuer: document.issuer,
        keys: createRemoteJWKSet(new URL(document.jwks_uri), {
            timeoutDuration: FETCH_TIMEOUT_MS,
        }),
    };
}

// Concurrent requests share one lookup, and a failed one is not kept.
function getIssuer(issuer) {
    const cached = discovered.get(issuer);
    if (cached && cached.expires > Date.now()) return cached.result;
    const result = discover(issuer);
    discovered.set(issuer, { expires: Date.now() + DISCOVERY_TTL_MS, result });
    result.catch(() => discovered.delete(issuer));
    return result;
}

const unavailable = (error, issuer) => {
    console.error(`[Connect] Keys of ${issuer} not available:`, error.message);
    return new ConnectError(
        503,
        'temporarily_unavailable',
        'The identity provider could not be reached to check this token. Try again shortly.'
    );
};

const KEY_FETCH_ERRORS = new Set([
    'ERR_JWKS_TIMEOUT',
    'ERR_JWKS_INVALID',
    // The generic one: the key endpoint answered with something other than 200
    'ERR_JOSE_GENERIC',
]);

// Checks signature, issuer, audience and dates, and says who is calling for
// whom. The client ID is not compared to the trusted ones here, so a refusal
// can still be logged with the name of the project behind it.
async function verifyToken(token) {
    const settings = getSettings();

    // Read before the signature is checked, only to pick one of our own
    // configured issuers; the token never supplies an address to fetch.
    let claimed;
    try {
        claimed = normalizeIssuer(decodeJwt(token).iss);
    } catch {
        throw invalidToken('The access token is not a valid JWT.');
    }
    const configured = settings.issuers.find(
        (issuer) => normalizeIssuer(issuer) === claimed
    );
    if (!configured) {
        throw invalidToken('The access token is from an unknown issuer.');
    }

    let provider;
    try {
        provider = await getIssuer(configured);
    } catch (error) {
        throw unavailable(error, configured);
    }

    let payload;
    try {
        ({ payload } = await jwtVerify(token, provider.keys, {
            issuer: provider.issuer,
            audience: settings.audiences,
            algorithms: ALGORITHMS,
            clockTolerance: CLOCK_TOLERANCE_SECONDS,
            requiredClaims: ['exp', 'sub'],
        }));
    } catch (error) {
        if (error.code === 'ERR_JWT_EXPIRED') {
            throw invalidToken('The access token has expired.');
        }
        if (error.claim === 'aud') {
            throw invalidToken('The access token is not meant for this app.');
        }
        if (error.claim === 'nbf') {
            throw invalidToken('The access token is not valid yet.');
        }
        if (KEY_FETCH_ERRORS.has(error.code) || error instanceof TypeError) {
            throw unavailable(error, configured);
        }
        throw invalidToken('The access token is not valid.');
    }

    if (typeof payload.sub !== 'string' || !payload.sub) {
        throw invalidToken('The access token does not name a user.');
    }

    // Authentik names the client in azp; RFC 9068 calls it client_id.
    const { azp, client_id: clientIdClaim } = payload;
    const clientId = azp ?? clientIdClaim;
    if (
        typeof clientId !== 'string' ||
        !clientId ||
        (clientIdClaim !== undefined && clientIdClaim !== clientId)
    ) {
        throw invalidToken('The access token does not name the calling app.');
    }

    return {
        subject: payload.sub,
        clientId,
        // Only access tokens carry a scope claim, so an ID token gets no
        // further than the scope check.
        scopes: new Set(
            typeof payload.scope === 'string'
                ? payload.scope.split(' ').filter(Boolean)
                : []
        ),
    };
}

module.exports = {
    verifyToken,
    clearIssuerCache: () => discovered.clear(),
};
