'use strict';

const { Op } = require('sequelize');
const { AuthAuditLog, User } = require('../../models');
const { ValidationError } = require('../../shared/errors');

const PAGE_SIZE = 50;

// The filters on the Activity page, as the event types behind each.
const CATEGORIES = {
    sign_ins: { [Op.in]: ['login_success', 'login_failed', 'logout'] },
    failed: { [Op.in]: ['login_failed', 'mfa_failed'] },
    admin: { [Op.like]: 'admin\\_%' },
    security: {
        [Op.or]: [
            { [Op.like]: 'mfa\\_%' },
            { [Op.like]: 'oidc\\_%' },
            { [Op.like]: 'sign\\_in\\_link\\_%' },
            { [Op.eq]: 'password_reset' },
        ],
    },
};

// The column holds JSON text inside a JSON column, so it comes back as a
// string; rows written by hand may already be objects.
function parseMetadata(value) {
    if (!value) return {};
    if (typeof value === 'object') return value;
    try {
        return JSON.parse(value) || {};
    } catch {
        return {};
    }
}

const actorIdOf = (details) =>
    details.actor_id ??
    details.reset_by ??
    details.issued_by ??
    details.revoked_by ??
    null;

const labelOf = (user) =>
    user
        ? [user.name, user.surname].filter(Boolean).join(' ') || user.email
        : null;

async function describe(rows) {
    const events = rows.map((row) => ({
        row,
        details: parseMetadata(row.metadata),
    }));
    const ids = new Set();
    for (const { row, details } of events) {
        if (row.user_id) ids.add(row.user_id);
        const actor = Number(actorIdOf(details));
        if (Number.isInteger(actor) && actor > 0) ids.add(actor);
    }
    const users = ids.size
        ? await User.findAll({
              where: { id: [...ids] },
              attributes: ['id', 'email', 'name', 'surname'],
          })
        : [];
    const byId = new Map(users.map((u) => [u.id, u]));
    const person = (id) => {
        const user = byId.get(Number(id));
        return user
            ? { id: user.id, label: labelOf(user), email: user.email }
            : null;
    };

    return events.map(({ row, details }) => ({
        id: row.id,
        type: row.event_type,
        method: row.auth_method,
        provider: row.provider_slug,
        at: row.created_at,
        ip: row.ip_address,
        user_agent: row.user_agent,
        user: person(row.user_id),
        actor: person(actorIdOf(details)),
        // What the page shows, and nothing else that may be in there.
        details: {
            email: details.email ?? null,
            label: details.label ?? null,
            fields: details.fields ?? null,
            role: details.role ?? null,
            name: details.name ?? null,
            action: details.action ?? null,
            enabled: details.enabled ?? null,
        },
    }));
}

async function list({ category, userId, before, limit = PAGE_SIZE } = {}) {
    const where = {};
    if (category) {
        if (!Object.hasOwn(CATEGORIES, category)) {
            throw new ValidationError('Unknown category');
        }
        where.event_type = CATEGORIES[category];
    }
    if (userId) where.user_id = userId;
    if (before) where.id = { [Op.lt]: before };

    const rows = await AuthAuditLog.findAll({
        where,
        order: [['id', 'DESC']],
        limit: limit + 1,
    });
    const page = rows.slice(0, limit);
    return {
        events: await describe(page),
        next_before: rows.length > limit ? page[page.length - 1].id : null,
    };
}

module.exports = { list };
