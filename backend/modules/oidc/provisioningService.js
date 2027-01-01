const { User, OIDCIdentity } = require('../../models');
const providerConfig = require('./providerConfig');
const { sequelize } = require('../../models');
const {
    getDefaultNotificationPreferences,
} = require('../../utils/notificationPreferences');
const peopleService = require('../people/service');
const { logError } = require('../../services/logService');
const { getConfig } = require('../../config/config');
const invitations = require('../auth/invitationService');
const {
    OidcUserError,
    NEEDS_INVITATION,
    NOT_CONNECTED,
    USE_INVITATION_LINK,
    INVITATION_INVALID,
    IDENTITY_TAKEN,
} = require('./errors');

// A hosted instance has one superadmin, so an admin email domain never
// makes a second one.
async function mayAddAdmin(transaction) {
    const { getConfig } = require('../../config/config');
    if (getConfig().hosted?.enabled !== true) return true;
    const { Role } = require('../../models');
    const admins = await Role.count({
        where: { is_admin: true },
        transaction,
    });
    return admins === 0;
}

function shouldBeAdmin(config, email) {
    if (!config.adminEmailDomains || config.adminEmailDomains.length === 0) {
        return false;
    }

    const domain = String(email || '').split('@')[1];
    if (!domain) return false;

    const wanted = domain.trim().toLowerCase();
    return config.adminEmailDomains.some(
        (allowed) => String(allowed).trim().toLowerCase() === wanted
    );
}

// Some providers send the claim as the string "true".
function isEmailVerified(claims) {
    return claims.email_verified === true || claims.email_verified === 'true';
}

function clean(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
}

// The account name comes from the profile claims: given and family name when
// the provider sends them, else the display name.
function nameFromClaims(claims) {
    const given = clean(claims.given_name);
    const family = clean(claims.family_name);
    if (given || family) {
        return { name: given || family, surname: given ? family : null };
    }
    return { name: clean(claims.name), surname: null };
}

// Fills in the name of an account that has none yet, so an SSO account does
// not keep showing the part of its email before the @. A name the user set
// themselves is never replaced. The User hooks rename the account's person.
async function fillMissingName(user, claims, transaction) {
    if (!user || clean(user.name) || clean(user.surname)) return;

    const { name, surname } = nameFromClaims(claims);
    if (!name) return;

    await user.update({ name, surname }, { transaction });
}

// Whether someone without an account may open one by signing in. That is the
// admin's "Let anyone create an account". A self-hosted instance that has no
// admin yet lets the first person in, who becomes its admin.
async function mayJoinUninvited(transaction) {
    const { isRegistrationEnabled } = require('../auth/registrationService');
    if (await isRegistrationEnabled()) return true;
    if (getConfig().hosted?.enabled === true) return false;
    const { Role } = require('../../models');
    const admins = await Role.count({
        where: { is_admin: true },
        transaction,
    });
    return admins === 0;
}

function identityFields(providerSlug, claims) {
    return {
        provider_slug: providerSlug,
        subject: claims.sub,
        email: claims.email,
        name: claims.name,
        given_name: claims.given_name,
        family_name: claims.family_name,
        picture: claims.picture,
        raw_claims: claims,
        first_login_at: new Date(),
        last_login_at: new Date(),
    };
}

// Someone came from the link in their invitation email. Holding the link is
// what proves the invitation is theirs, so the email at the provider does not
// have to match the invited one and is not checked.
async function acceptInvitation(providerSlug, claims, tokenHash) {
    const config = await providerConfig.getProvider(providerSlug);
    if (!config) {
        throw new Error(`Provider not found: ${providerSlug}`);
    }

    const user = await sequelize.transaction(async (transaction) => {
        const invited = await invitations.findByTokenHash(tokenHash, {
            transaction,
            lock: true,
        });
        if (!invited) throw new OidcUserError(INVITATION_INVALID);

        const taken = await OIDCIdentity.findOne({
            where: { provider_slug: providerSlug, subject: claims.sub },
            transaction,
        });
        if (taken) throw new OidcUserError(IDENTITY_TAKEN);

        await OIDCIdentity.create(
            { user_id: invited.id, ...identityFields(providerSlug, claims) },
            { transaction }
        );
        await invited.update(
            {
                email_verified: true,
                password_reset_token_hash: null,
                password_reset_token_expires_at: null,
            },
            { transaction }
        );
        await fillMissingName(invited, claims, transaction);
        return invited;
    });

    await require('../../services/entitlementsService').startTrial(user.id);
    return { user, isNewUser: false };
}

async function findOrCreateIdentity(providerSlug, claims) {
    const identity = await OIDCIdentity.findOne({
        where: {
            provider_slug: providerSlug,
            subject: claims.sub,
        },
        include: [{ model: User, as: 'User' }],
    });

    return identity;
}

async function provisionUser(providerSlug, claims, req) {
    const config = await providerConfig.getProvider(providerSlug);
    if (!config) {
        throw new Error(`Provider not found: ${providerSlug}`);
    }

    const transaction = await sequelize.transaction();

    try {
        let identity = await OIDCIdentity.findOne({
            where: {
                provider_slug: providerSlug,
                subject: claims.sub,
            },
            include: [{ model: User, as: 'User' }],
            transaction,
        });

        if (identity) {
            await identity.update(
                {
                    last_login_at: new Date(),
                    email: claims.email || identity.email,
                    name: claims.name || identity.name,
                    picture: claims.picture || identity.picture,
                    raw_claims: claims,
                },
                { transaction }
            );
            await fillMissingName(identity.User, claims, transaction);

            await transaction.commit();
            return { user: identity.User, isNewUser: false };
        }

        if (!config.autoProvision) {
            await transaction.rollback();
            throw new OidcUserError(NOT_CONNECTED);
        }

        if (!claims.email) {
            await transaction.rollback();
            throw new OidcUserError('Email claim is required for provisioning');
        }

        // The provider's word on the email is enough by default: many
        // providers (Authentik among them) report email_verified as false or
        // leave it out. That makes the provider responsible for who holds an
        // address, because it is matched to existing accounts below. Where
        // people can type any address into the provider, requireVerifiedEmail
        // refuses unverified ones.
        if (config.requireVerifiedEmail && !isEmailVerified(claims)) {
            await transaction.rollback();
            throw new OidcUserError(
                'Your identity provider has not verified this email address'
            );
        }

        let user = await User.findOne({
            where: { email: String(claims.email).trim().toLowerCase() },
            transaction,
        });

        // An invitation that is still waiting is claimed through its link, not
        // by showing up with its address: the provider may let people type any
        // address. One it has verified is as good as the link.
        if (
            user &&
            !isEmailVerified(claims) &&
            (await invitations.isPending(user, transaction)) &&
            !(await mayJoinUninvited(transaction))
        ) {
            await transaction.rollback();
            throw new OidcUserError(USE_INVITATION_LINK);
        }

        let isNewUser = false;

        if (!user) {
            if (!(await mayJoinUninvited(transaction))) {
                await transaction.rollback();
                throw new OidcUserError(NEEDS_INVITATION);
            }

            const { isTakenMailbox } = require('../auth/registrationService');
            if (await isTakenMailbox(claims.email, transaction)) {
                await transaction.rollback();
                throw new OidcUserError(
                    'An account already exists for this email address. Sign in with it instead.'
                );
            }

            user = await User.create(
                {
                    ...nameFromClaims(claims),
                    email: claims.email,
                    email_verified: true,
                    password_digest: null,
                    notification_preferences:
                        getDefaultNotificationPreferences(),
                },
                { transaction }
            );

            isNewUser = true;

            if (
                shouldBeAdmin(config, claims.email) &&
                (await mayAddAdmin(transaction))
            ) {
                const { Role } = require('../../models');
                await Role.update(
                    { is_admin: true },
                    { where: { user_id: user.id }, transaction }
                );
            }
        }

        identity = await OIDCIdentity.create(
            {
                user_id: user.id,
                ...identityFields(providerSlug, claims),
            },
            { transaction }
        );
        if (!isNewUser) await fillMissingName(user, claims, transaction);

        await transaction.commit();

        if (isNewUser) {
            try {
                await peopleService.createSelfPerson(user);
            } catch (err) {
                logError(err, 'Failed to create self-person for new OIDC user');
            }
            // The provider vouched for the address, so the trial starts now.
            await require('../../services/entitlementsService').startTrial(
                user.id
            );
        }

        return { user, isNewUser };
    } catch (error) {
        if (!transaction.finished) {
            await transaction.rollback();
        }
        throw error;
    }
}

async function linkIdentityToUser(userId, providerSlug, claims) {
    const config = await providerConfig.getProvider(providerSlug);
    if (!config) {
        throw new Error(`Provider not found: ${providerSlug}`);
    }

    const transaction = await sequelize.transaction();

    try {
        const existingIdentity = await OIDCIdentity.findOne({
            where: {
                provider_slug: providerSlug,
                subject: claims.sub,
            },
            transaction,
        });

        if (existingIdentity) {
            if (existingIdentity.user_id === userId) {
                await transaction.commit();
                return existingIdentity;
            }

            await transaction.rollback();
            throw new OidcUserError(
                'This OIDC identity is already linked to another user'
            );
        }

        const user = await User.findByPk(userId, { transaction });
        if (!user) {
            await transaction.rollback();
            throw new Error('User not found');
        }

        const identity = await OIDCIdentity.create(
            {
                user_id: userId,
                ...identityFields(providerSlug, claims),
            },
            { transaction }
        );
        await fillMissingName(user, claims, transaction);

        await transaction.commit();
        return identity;
    } catch (error) {
        if (!transaction.finished) {
            await transaction.rollback();
        }
        throw error;
    }
}

module.exports = {
    provisionUser,
    acceptInvitation,
    linkIdentityToUser,
    findOrCreateIdentity,
    nameFromClaims,
    shouldBeAdmin,
    isEmailVerified,
};
