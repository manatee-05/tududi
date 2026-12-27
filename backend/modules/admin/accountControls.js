'use strict';

const {
    User,
    Role,
    ApiToken,
    OIDCIdentity,
    AuthAuditLog,
    sequelize,
} = require('../../models');
const rolesService = require('../../services/rolesService');
const apiTokenService = require('../users/apiTokenService');
const oauthService = require('../oauth/service');
const auditService = require('../oidc/auditService');
const activity = require('./activity');
const {
    destroyUserSessions,
    countUserSessions,
} = require('../../services/sessionService');
const {
    NotFoundError,
    ValidationError,
    ForbiddenError,
} = require('../../shared/errors');

const { EVENT_TYPES, logAdminAction } = auditService;

// What the instance admin can see and do about one account's access. Callers
// have checked that the requester is that admin.

async function findUser(id) {
    const user = await User.findByPk(id);
    if (!user) throw new NotFoundError('User not found');
    return user;
}

async function describeAccess(userId) {
    const user = await findUser(userId);
    const [sessions, tokens, apps, identities, providers, recent, lastSignIn] =
        await Promise.all([
            countUserSessions(user.id),
            ApiToken.findAll({
                where: { user_id: user.id, revoked_at: null },
                order: [['created_at', 'DESC']],
            }),
            oauthService.listConnections(user.id),
            OIDCIdentity.findAll({
                where: { user_id: user.id },
                order: [['created_at', 'ASC']],
            }),
            require('../oidc/providerConfig')
                .getAllProviders()
                .catch(() => []),
            activity.list({ userId: user.id, limit: 10 }),
            AuthAuditLog.max('created_at', {
                where: { user_id: user.id, event_type: 'login_success' },
            }),
        ]);
    const providerName = new Map(providers.map((p) => [p.slug, p.name]));

    return {
        user_id: user.id,
        suspended_at: user.suspended_at,
        has_password: !!user.password_digest,
        last_sign_in_at: lastSignIn || null,
        sessions,
        api_keys: tokens.map(apiTokenService.serializeApiToken),
        apps,
        identities: identities.map((i) => ({
            id: i.id,
            provider: providerName.get(i.provider_slug) || i.provider_slug,
            email: i.email,
            last_login_at: i.last_login_at,
        })),
        recent: recent.events,
    };
}

async function suspend(requesterId, userId, req) {
    if (userId === requesterId) {
        throw new ForbiddenError('You cannot suspend your own account');
    }
    const user = await findUser(userId);
    if (user.suspended_at) return { suspended_at: user.suspended_at };

    const now = new Date();
    await sequelize.transaction(async (transaction) => {
        const role = await Role.findOne({
            where: { user_id: user.id },
            transaction,
        });
        if (role?.is_admin) {
            await rolesService.assertAnotherAdminRemains(
                transaction,
                'Cannot suspend the last admin',
                user.id
            );
        }
        await user.update({ suspended_at: now }, { transaction });
    });
    await destroyUserSessions(user.id);
    await logAdminAction(
        EVENT_TYPES.ADMIN_USER_SUSPENDED,
        requesterId,
        req,
        user.id
    );
    return { suspended_at: now };
}

async function reactivate(requesterId, userId, req) {
    const user = await findUser(userId);
    if (!user.suspended_at) return { suspended_at: null };
    await user.update({ suspended_at: null });
    await logAdminAction(
        EVENT_TYPES.ADMIN_USER_REACTIVATED,
        requesterId,
        req,
        user.id
    );
    return { suspended_at: null };
}

// Ends every browser session. An admin doing this to their own account keeps
// the one they are using.
async function signOut(requesterId, userId, req) {
    const user = await findUser(userId);
    const signedOut = await destroyUserSessions(user.id, {
        exceptSid: user.id === requesterId ? req.sessionID : null,
    });
    await logAdminAction(
        EVENT_TYPES.ADMIN_USER_SIGNED_OUT,
        requesterId,
        req,
        user.id
    );
    return { signed_out: signedOut };
}

async function revokeKey(requesterId, userId, keyId, req) {
    const token = await apiTokenService.revokeApiToken(keyId, userId);
    if (!token) throw new NotFoundError('API key not found');
    await logAdminAction(
        EVENT_TYPES.ADMIN_KEY_REVOKED,
        requesterId,
        req,
        userId,
        { name: token.name }
    );
}

async function disconnectApp(requesterId, userId, uid, req) {
    if (typeof uid !== 'string' || !/^[\w-]{1,64}$/.test(uid)) {
        throw new ValidationError('Invalid app');
    }
    const app = (await oauthService.listConnections(userId)).find(
        (a) => a.uid === uid
    );
    if (!app || !(await oauthService.revokeConnection(userId, uid))) {
        throw new NotFoundError('App not found');
    }
    await logAdminAction(
        EVENT_TYPES.ADMIN_APP_DISCONNECTED,
        requesterId,
        req,
        userId,
        { name: app.client_name }
    );
}

module.exports = {
    describeAccess,
    suspend,
    reactivate,
    signOut,
    revokeKey,
    disconnectApp,
};
