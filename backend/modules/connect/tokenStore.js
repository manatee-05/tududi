'use strict';

// The way out: calling other Manatee ID projects for a user. Sign-in asks for
// their scopes, the refresh token that comes back is kept encrypted, and each
// call gets a fresh access token from it.

const { sequelize, ConnectToken, User } = require('../../models');
const { encrypt, decrypt } = require('../../shared/crypto/secretCipher');
const { isSuspended } = require('../../services/accountSuspension');
const { logError } = require('../../services/logService');
const { getSettings } = require('./config');
const { ConsentRequiredError } = require('./errors');

const splitScopes = (scope) =>
    typeof scope === 'string' ? scope.split(' ').filter(Boolean) : null;

// The scope sign-in should ask for. Unchanged unless other projects' scopes
// are configured and this is the provider that hands them out.
function signInScope(providerSlug, scope) {
    const { requestedScopes, providerSlug: ours } = getSettings();
    if (requestedScopes.length === 0 || providerSlug !== ours) return scope;
    return [
        ...new Set([
            ...scope.split(' '),
            ...requestedScopes,
            // Without it Authentik gives out no refresh token.
            'offline_access',
        ]),
    ].join(' ');
}

// Keeps what a sign-in brought back. Never fails the sign-in: without the
// token only the calls to other projects are missing.
async function saveFromSignIn(userId, providerSlug, { refreshToken, scope }) {
    const { requestedScopes, providerSlug: ours } = getSettings();
    if (requestedScopes.length === 0 || providerSlug !== ours) return;
    if (!refreshToken) return;

    try {
        // A provider may leave the scope out when it granted all of them.
        const granted = splitScopes(scope) ?? requestedScopes;
        const scopes = requestedScopes.filter((s) => granted.includes(s));
        if (scopes.length === 0) {
            await forget(userId, providerSlug);
            return;
        }
        await ConnectToken.upsert(
            {
                user_id: userId,
                provider_slug: providerSlug,
                refresh_token: encrypt(refreshToken),
                scopes,
            },
            { conflictFields: ['user_id', 'provider_slug'] }
        );
    } catch (error) {
        logError(error, 'Could not keep the token for other projects');
    }
}

function forget(userId, providerSlug, options = {}) {
    return ConnectToken.destroy({
        where: { user_id: userId, provider_slug: providerSlug },
        ...options,
    });
}

// An access token to call another project with. Throws ConsentRequiredError
// when the user has not allowed the scope or has taken it back; they allow it
// again by signing in. Any other error is temporary and leaves the stored
// token alone.
async function getAccessToken(userId, scope) {
    const { requestedScopes, providerSlug } = getSettings();
    if (!requestedScopes.includes(scope)) {
        throw new Error(`${scope} is not in TUDUDI_CONNECT_REQUEST_SCOPES`);
    }

    const user = await User.findByPk(userId);
    if (!user || isSuspended(user)) throw new ConsentRequiredError(scope);

    // The row stays locked while refreshing: a rotated refresh token works
    // once, and two refreshes at the same time would look like a stolen one.
    const accessToken = await sequelize.transaction(async (transaction) => {
        const row = await ConnectToken.findOne({
            where: { user_id: userId, provider_slug: providerSlug },
            transaction,
            lock: transaction.LOCK.UPDATE,
        });
        if (!row || !row.scopes.includes(scope)) return null;

        let tokens;
        try {
            tokens = await require('../oidc/service').refreshAccessToken(
                providerSlug,
                decrypt(row.refresh_token)
            );
        } catch (error) {
            // The user took consent back, or the token ran out.
            if (error.error === 'invalid_grant') {
                await row.destroy({ transaction });
                return null;
            }
            throw error;
        }

        const granted = splitScopes(tokens.scope);
        const scopes = granted
            ? row.scopes.filter((s) => granted.includes(s))
            : row.scopes;
        await row.update(
            {
                scopes,
                ...(tokens.refreshToken && {
                    refresh_token: encrypt(tokens.refreshToken),
                }),
            },
            { transaction }
        );
        return scopes.includes(scope) ? tokens.accessToken : null;
    });

    if (!accessToken) throw new ConsentRequiredError(scope);
    return accessToken;
}

module.exports = { signInScope, saveFromSignIn, getAccessToken, forget };
