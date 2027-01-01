'use strict';

const { rateLimit } = require('express-rate-limit');
const { User, OIDCIdentity } = require('../../models');
const { getConfig } = require('../../config/config');
const { createRateLimitStore } = require('../../middleware/rateLimitStore');
const { retryAfterSeconds } = require('../../middleware/rateLimiter');
const {
    isSuspended,
    SUSPENDED_MESSAGE,
} = require('../../services/accountSuspension');
const { getSettings, isApiEnabled } = require('./config');
const { ConnectError } = require('./errors');
const { verifyToken } = require('./tokenVerifier');
const audit = require('./audit');

const BEARER = /^Bearer +([^\s]+)$/i;

// Every endpoint is built through here, so none can exist without a scope.
// Only the token decides who the user is; sessions, API keys and anything in
// the request that names a user are ignored.
function requireScope(scope, action) {
    if (!scope || !action) {
        throw new Error('A connect endpoint needs a scope and an action');
    }

    return async (req, res, next) => {
        try {
            if (!isApiEnabled()) {
                throw new ConnectError(
                    404,
                    'not_enabled',
                    'Sharing with other apps is not set up on this server.'
                );
            }

            const token = BEARER.exec(req.headers.authorization || '')?.[1];
            if (!token) {
                throw new ConnectError(
                    401,
                    'missing_token',
                    'Send a Manatee ID access token as a Bearer token.'
                );
            }

            const { subject, clientId, scopes } = await verifyToken(token);

            // The token is genuine from here on, so the call goes in the log
            // whichever way it ends.
            req.connect = { subject, clientId, user: null };
            res.on('finish', () => {
                audit.logCall(req, {
                    action,
                    status: res.statusCode,
                    code: res.locals.connectErrorCode,
                });
            });

            const settings = getSettings();
            if (!settings.clientIds.includes(clientId)) {
                throw new ConnectError(
                    403,
                    'untrusted_client',
                    'This app is not allowed to use this API.'
                );
            }

            // By subject only, never by email: an address can be changed or
            // reused, and Manatee ID does not verify it.
            const identity = await OIDCIdentity.findOne({
                where: {
                    provider_slug: settings.providerSlug,
                    subject,
                },
                include: [{ model: User, as: 'User' }],
            });
            req.connect.user = identity?.User ?? null;

            if (!scopes.has(scope)) {
                throw new ConnectError(
                    403,
                    'insufficient_scope',
                    `The access token needs the scope ${scope}.`,
                    { scope }
                );
            }
            if (!identity?.User) {
                throw new ConnectError(
                    403,
                    'account_not_linked',
                    'This person has no account here yet. They need to sign in here with Manatee ID once.'
                );
            }
            if (isSuspended(identity.User)) {
                throw new ConnectError(
                    403,
                    'account_suspended',
                    SUSPENDED_MESSAGE
                );
            }

            req.currentUser = identity.User;
            return next();
        } catch (error) {
            return next(error);
        }
    };
}

// Counted per calling app and user, so one busy app can't use up another's
// budget. The general /api limits apply before this one.
const createLimiter = (name, limitKey) => {
    const { enabled, connect } = getConfig().rateLimiting;
    return rateLimit({
        store: createRateLimitStore(name),
        windowMs: connect.windowMs,
        max: connect[limitKey],
        standardHeaders: true,
        legacyHeaders: false,
        skip: () => !enabled,
        keyGenerator: (req) => `${req.connect.clientId}|${req.connect.user.id}`,
        handler: (req, res, next) => {
            const seconds = retryAfterSeconds(req);
            if (seconds) res.set('Retry-After', String(seconds));
            next(
                new ConnectError(
                    429,
                    'rate_limited',
                    'Too many requests. Try again later.'
                )
            );
        },
    });
};

const readLimiter = createLimiter('connect-read', 'readMax');
const writeLimiter = createLimiter('connect-write', 'writeMax');

module.exports = { requireScope, readLimiter, writeLimiter };
