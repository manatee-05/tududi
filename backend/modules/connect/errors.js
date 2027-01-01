'use strict';

// An answer to a calling project. `code` is stable and meant for programs,
// `message` for the person reading the log.
class ConnectError extends Error {
    constructor(status, code, message, { scope } = {}) {
        super(message);
        this.name = 'ConnectError';
        this.status = status;
        this.code = code;
        this.scope = scope;
    }
}

const invalidToken = (message) =>
    new ConnectError(401, 'invalid_token', message);

const invalidRequest = (message) =>
    new ConnectError(400, 'invalid_request', message);

// Another project can't be called for this user until they sign in again and
// allow it.
class ConsentRequiredError extends Error {
    constructor(scope) {
        super(`Sign in with Manatee ID again to allow ${scope}.`);
        this.name = 'ConsentRequiredError';
        this.code = 'consent_required';
        this.scope = scope;
    }
}

module.exports = {
    ConnectError,
    ConsentRequiredError,
    invalidToken,
    invalidRequest,
};
