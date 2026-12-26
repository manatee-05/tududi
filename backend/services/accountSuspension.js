'use strict';

const { ForbiddenError } = require('../shared/errors');

const SUSPENDED_MESSAGE =
    'This account is suspended. Contact your administrator.';

// Every way into the app loads a User row and asks this before going on:
// session cookies, API keys, OAuth tokens, SSO, sign-in links and CalDAV.
const isSuspended = (user) => !!user?.suspended_at;

function assertNotSuspended(user) {
    if (isSuspended(user)) throw new ForbiddenError(SUSPENDED_MESSAGE);
}

// For background work that only has a user id: messages, reminders, webhooks
// and calendar sync stop while the account is suspended.
async function isUserIdSuspended(userId) {
    const { User } = require('../models');
    const count = await User.count({
        where: {
            id: userId,
            suspended_at: { [require('sequelize').Op.ne]: null },
        },
    });
    return count > 0;
}

module.exports = {
    SUSPENDED_MESSAGE,
    isSuspended,
    assertNotSuspended,
    isUserIdSuspended,
};
