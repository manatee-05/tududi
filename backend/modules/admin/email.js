'use strict';

const { User, EmailDelivery } = require('../../models');
const emailService = require('../../services/emailService');
const { ValidationError } = require('../../shared/errors');

const RECENT_FAILURES = 20;

async function recentFailures() {
    const rows = await EmailDelivery.findAll({
        where: { status: 'failed' },
        order: [['id', 'DESC']],
        limit: RECENT_FAILURES,
        raw: true,
    });
    return rows.map((row) => ({
        id: row.id,
        user_id: row.user_id,
        email: row.email,
        recipient: row.recipient,
        subject: row.subject,
        error: row.error,
        at: row.created_at,
    }));
}

async function status() {
    const { describeEmail } = require('./system');
    return { ...describeEmail(), failures: await recentFailures() };
}

// Checks the mail server, then sends a message to the admin who asked and to
// nobody else, so this can't be used to write to other people.
async function sendTest(requesterId) {
    if (!emailService.isEmailEnabled()) {
        throw new ValidationError('Email is not set up on this server');
    }
    const user = await User.findByPk(requesterId);
    if (!user?.email) {
        throw new ValidationError('Your account has no email address');
    }
    const connection = await emailService.verifyEmailConnection();
    if (!connection.success) {
        return { sent: false, to: user.email, error: connection.reason };
    }
    const result = await emailService.sendEmail({
        to: user.email,
        subject: 'Test email from Tasks',
        text: 'This server can send email. An admin sent this message from the Email page to check.',
    });
    return {
        sent: !!result.success,
        to: user.email,
        error: result.success ? null : result.reason,
    };
}

module.exports = { status, sendTest };
