'use strict';

const { Op } = require('sequelize');
const { User, OIDCIdentity } = require('../../models');
const { isSuspended } = require('../../services/accountSuspension');
const { hashToken } = require('./passwordResetService');
const { NotFoundError } = require('../../shared/errors');

// An invited member already has an account row without any way to sign in
// (members/service.js), and the emailed link carries its set-password token.
// The link opens /invite, where the person joins with single sign-on or a
// password. Either one uses the invitation up.

// Nobody has signed in to this account and it is waiting for its person.
async function isPending(user, transaction = null) {
    if (user.password_digest || user.email_verified !== false) return false;
    const identities = await OIDCIdentity.count({
        where: { user_id: user.id },
        transaction,
    });
    return identities === 0;
}

async function findByTokenHash(tokenHash, { transaction, lock } = {}) {
    const user = await User.findOne({
        where: {
            password_reset_token_hash: tokenHash,
            password_reset_token_expires_at: { [Op.gt]: new Date() },
        },
        transaction,
        lock,
    });
    if (!user || isSuspended(user)) return null;
    return (await isPending(user, transaction)) ? user : null;
}

async function findByToken(token) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
        return null;
    }
    return findByTokenHash(hashToken(token));
}

// Whose invitation a link is, for the page it opens. Only someone with the
// link, which was sent to that address, gets to see it.
async function peek(token) {
    const user = await findByToken(token);
    if (!user) throw new NotFoundError('This invitation does not work');
    return { email: user.email };
}

module.exports = { isPending, findByTokenHash, findByToken, peek };
