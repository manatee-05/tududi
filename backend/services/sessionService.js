const { Op } = require('sequelize');
const { sequelize } = require('../models');
const { logError } = require('./logService');

// connect-session-sequelize stores each session's JSON in a `data` column,
// so a user's sessions are the rows whose JSON carries their id. Used to
// sign a user out everywhere after a password reset or account deletion.
const sessionsOf = (userId) => ({
    [Op.or]: [
        { data: { [Op.like]: `%"userId":${userId},%` } },
        { data: { [Op.like]: `%"userId":${userId}}%` } },
    ],
});

async function destroyUserSessions(userId, { exceptSid = null } = {}) {
    const Session = sequelize.models.Session;
    if (!Session) return 0;

    const where = sessionsOf(userId);
    if (exceptSid) {
        where.sid = { [Op.ne]: exceptSid };
    }

    try {
        return await Session.destroy({ where });
    } catch (error) {
        logError('Failed to destroy user sessions:', error);
        return 0;
    }
}

// How many browsers the user is signed in on.
async function countUserSessions(userId) {
    const Session = sequelize.models.Session;
    if (!Session) return 0;
    return Session.count({
        where: { ...sessionsOf(userId), expires: { [Op.gt]: new Date() } },
    });
}

module.exports = { destroyUserSessions, countUserSessions };
