'use strict';

const fs = require('fs').promises;
const path = require('path');
const { Op } = require('sequelize');
const {
    sequelize,
    User,
    Role,
    UserMfa,
    Feedback,
    AuthAuditLog,
    EmailDelivery,
    OIDCIdentity,
} = require('../../models');
const { getConfig } = require('../../config/config');
const { isPasswordAuthEnabled } = require('../../config/authConfig');
const { readiness } = require('../../services/healthService');
const emailService = require('../../services/emailService');
const secretCipher = require('../../shared/crypto/secretCipher');
const { logError } = require('../../services/logService');

const DAY_MS = 24 * 60 * 60 * 1000;
// Fewer than this in a day is people mistyping.
const FAILED_SIGN_INS_WORTH_A_LOOK = 10;
const LOW_DISK_SHARE = 0.1;

async function describeFolder(folder) {
    const info = {
        path: path.resolve(folder),
        writable: false,
        free_bytes: null,
        total_bytes: null,
    };
    try {
        await fs.access(info.path, fs.constants.W_OK);
        info.writable = true;
    } catch (error) {
        // Made on the first upload or backup, so a missing folder is fine as
        // long as it can be made.
        if (error.code === 'ENOENT') {
            info.writable = await fs
                .access(path.dirname(info.path), fs.constants.W_OK)
                .then(() => true)
                .catch(() => false);
        }
    }
    for (const candidate of [info.path, path.dirname(info.path)]) {
        try {
            const stats = await fs.statfs(candidate);
            info.free_bytes = stats.bavail * stats.bsize;
            info.total_bytes = stats.blocks * stats.bsize;
            break;
        } catch {
            // The folder may not exist yet; its parent is on the same disk.
        }
    }
    return info;
}

async function describeDatabase() {
    const ready = await readiness();
    const info = {
        status: ready.status,
        latency_ms: null,
        // null when the database has no record of its migrations, as after
        // `npm run db:init`.
        pending_migrations: ready.pendingMigrations,
        size_bytes: null,
        version: null,
    };
    try {
        const started = Date.now();
        await sequelize.query('SELECT 1');
        info.latency_ms = Date.now() - started;
        const [[row]] = await sequelize.query(
            `SELECT pg_database_size(current_database()) AS size,
                    current_setting('server_version') AS version`
        );
        info.size_bytes = Number(row.size);
        info.version = row.version;
    } catch (error) {
        logError(error, 'Could not read the database size');
    }
    return info;
}

function describeEmail() {
    const { enabled, smtp, from } = getConfig().emailConfig;
    return {
        enabled,
        configured: emailService.hasValidEmailConfig(),
        host: smtp.host || null,
        port: smtp.port || null,
        secure: smtp.secure,
        signs_in: !!(smtp.auth.user && smtp.auth.pass),
        from: from.address || null,
    };
}

async function describeSignIn() {
    const { isRegistrationEnabled } = require('../auth/registrationService');
    const {
        getAllProviders,
        isOidcEnabled,
    } = require('../oidc/providerConfig');
    const [registration, sso, providers] = await Promise.all([
        isRegistrationEnabled(),
        isOidcEnabled(),
        getAllProviders(),
    ]);
    return {
        registration_enabled: registration,
        password_enabled: isPasswordAuthEnabled(),
        sso_enabled: sso,
        sso_providers: sso ? providers.map((p) => p.name) : [],
    };
}

async function describe() {
    const config = getConfig();
    const [database, uploads, backups, signIn] = await Promise.all([
        describeDatabase(),
        describeFolder(config.uploadPath),
        describeFolder(config.backupPath),
        describeSignIn(),
    ]);
    return {
        version: require('../../../package.json').version,
        node: process.version,
        environment: config.environment,
        uptime_seconds: Math.round(process.uptime()),
        address: config.frontendUrl,
        scheduler_enabled: !config.disableScheduler,
        encryption_key: secretCipher.hasKeyMaterial(),
        hosted: config.hosted?.enabled === true,
        database,
        storage: { uploads, backups },
        email: describeEmail(),
        sign_in: signIn,
    };
}

// Admins who sign in with a password alone. An admin who only uses SSO has
// their second step, if any, at the identity provider.
async function countAdminsWithoutMfa() {
    const admins = await Role.findAll({
        where: { is_admin: true },
        attributes: ['user_id'],
        raw: true,
    });
    const ids = admins.map((a) => a.user_id);
    if (ids.length === 0) return 0;
    const [withPassword, enrolled] = await Promise.all([
        User.findAll({
            where: {
                id: ids,
                password_digest: { [Op.ne]: null },
                suspended_at: null,
            },
            attributes: ['id'],
            raw: true,
        }),
        UserMfa.findAll({
            where: { user_id: ids },
            attributes: ['user_id'],
            raw: true,
        }),
    ]);
    const on = new Set(enrolled.map((e) => e.user_id));
    return withPassword.filter((u) => !on.has(u.id)).length;
}

// Members with an email who were invited and have not signed in yet. The same
// rule as accountStatusOf's "invited".
async function countPendingInvites() {
    const waiting = await User.findAll({
        where: {
            password_digest: null,
            email: { [Op.ne]: null },
            email_verified: false,
            suspended_at: null,
        },
        attributes: ['id'],
        raw: true,
    });
    if (waiting.length === 0) return 0;
    const ids = waiting.map((u) => u.id);
    const linked = await OIDCIdentity.count({
        where: { user_id: ids },
        distinct: true,
        col: 'user_id',
    });
    return ids.length - linked;
}

// What an admin should act on, worst first. Each item is a key the page has
// words and a link for, plus the numbers those words need.
async function attention(system) {
    const items = [];
    const add = (key, severity, values = {}) =>
        items.push({ key, severity, ...values });

    const pending = system.database.pending_migrations?.length ?? 0;
    if (pending > 0) {
        add('migrations_pending', 'error', { count: pending });
    }
    if (!system.storage.uploads.writable) {
        add('uploads_not_writable', 'error', {
            path: system.storage.uploads.path,
        });
    }
    const { free_bytes: free, total_bytes: total } = system.storage.uploads;
    if (free !== null && total > 0 && free / total < LOW_DISK_SHARE) {
        add('disk_low', 'warning', { free_bytes: free });
    }
    if (!system.sign_in.password_enabled && !system.sign_in.sso_enabled) {
        add('no_sign_in_method', 'error');
    }
    if (!system.encryption_key) add('encryption_key_missing', 'warning');
    if (!system.scheduler_enabled) add('scheduler_off', 'warning');
    if (system.email.enabled && !system.email.configured) {
        add('email_incomplete', 'error');
    }
    // A new account has to confirm its address by email, so registration
    // without email only produces people who are turned away.
    const registration = system.sign_in.registration_enabled;
    const canEmail = system.email.enabled && system.email.configured;
    if (registration && !canEmail) add('registration_without_email', 'warning');

    const now = Date.now();
    const [failedSignIns, failedEmails, noMfa, invites, feedback] =
        await Promise.all([
            AuthAuditLog.count({
                where: {
                    event_type: ['login_failed', 'mfa_failed'],
                    created_at: { [Op.gte]: new Date(now - DAY_MS) },
                },
            }),
            system.email.enabled
                ? EmailDelivery.count({
                      where: {
                          status: 'failed',
                          created_at: { [Op.gte]: new Date(now - 7 * DAY_MS) },
                      },
                  })
                : 0,
            countAdminsWithoutMfa(),
            countPendingInvites(),
            Feedback.count({ where: { resolved_at: null } }),
        ]);

    if (failedEmails > 0)
        add('emails_failed', 'warning', { count: failedEmails });
    if (failedSignIns >= FAILED_SIGN_INS_WORTH_A_LOOK) {
        add('failed_sign_ins', 'warning', { count: failedSignIns });
    }
    if (noMfa > 0) add('admins_without_mfa', 'warning', { count: noMfa });
    if (registration && canEmail && !system.hosted) {
        add('registration_open', 'info');
    }
    if (invites > 0) add('invites_pending', 'info', { count: invites });
    if (feedback > 0) add('feedback_open', 'info', { count: feedback });

    const order = { error: 0, warning: 1, info: 2 };
    return items.sort((a, b) => order[a.severity] - order[b.severity]);
}

async function status() {
    const system = await describe();
    return { system, attention: await attention(system) };
}

module.exports = { status, describe, describeEmail };
