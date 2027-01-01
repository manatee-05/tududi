'use strict';

const auditService = require('../oidc/auditService');
const { getSettings } = require('./config');

const cut = (value, max) =>
    typeof value === 'string' ? value.slice(0, max) : null;

// One line per call from another project: which one, for whom, what it did and
// how it ended. Never the token or the content.
function logCall(req, { action, status, code }) {
    const { clientId, user, subject } = req.connect;
    return auditService.logEvent({
        userId: user?.id ?? null,
        eventType:
            status < 400
                ? auditService.EVENT_TYPES.APP_API_CALL
                : auditService.EVENT_TYPES.APP_API_REFUSED,
        authMethod: auditService.AUTH_METHODS.APP_TOKEN,
        providerSlug: getSettings().providerSlug,
        ipAddress: req.ip || null,
        // The column holds 255 characters; a longer one must not cost the row.
        userAgent: cut(req.get('user-agent'), 255),
        metadata: {
            name: cut(clientId, 255),
            action,
            status,
            ...(code && { code }),
            ...(!user && { subject: cut(subject, 255) }),
        },
    });
}

module.exports = { logCall };
