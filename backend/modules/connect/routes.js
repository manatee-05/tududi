'use strict';

const express = require('express');
const { requireSubscription } = require('../../middleware/entitlements');
const { requireScope, readLimiter, writeLimiter } = require('./guard');
const { TASKS_READ, TASKS_CREATE } = require('./scopes');
const { ConnectError } = require('./errors');
const { listQuery, taskParams, newTask, parse } = require('./validation');
const service = require('./service');

const router = express.Router();

router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

const read = (action) => [
    requireScope(TASKS_READ, action),
    readLimiter,
    requireSubscription,
];
const create = (action) => [
    requireScope(TASKS_CREATE, action),
    writeLimiter,
    requireSubscription,
];

const answer = (status, handler) => async (req, res, next) => {
    try {
        res.status(status).json(await handler(req));
    } catch (error) {
        next(error);
    }
};

router.get(
    '/tasks',
    read('tasks.list'),
    answer(200, (req) =>
        service.listTasks(req.currentUser, parse(listQuery, req.query))
    )
);

router.get(
    '/tasks/:uid',
    read('tasks.get'),
    answer(200, (req) =>
        service.getTask(req.currentUser, parse(taskParams, req.params).uid)
    )
);

router.post(
    '/tasks',
    create('tasks.create'),
    answer(201, (req) =>
        service.createTask(req.currentUser, parse(newTask, req.body))
    )
);

// Anything else ends here rather than reaching the app's own API.
router.use((req, res, next) => {
    next(new ConnectError(404, 'not_found', 'There is no such endpoint.'));
});

const quoted = (value) => `"${String(value).replace(/["\\]/g, '')}"`;

router.use((error, req, res, next) => {
    if (!(error instanceof ConnectError)) return next(error);

    res.locals.connectErrorCode = error.code;
    if (error.code === 'missing_token') {
        res.set('WWW-Authenticate', 'Bearer');
    } else if (
        error.code === 'invalid_token' ||
        error.code === 'insufficient_scope'
    ) {
        const parts = [
            `error=${quoted(error.code)}`,
            `error_description=${quoted(error.message)}`,
        ];
        if (error.scope) parts.push(`scope=${quoted(error.scope)}`);
        res.set('WWW-Authenticate', `Bearer ${parts.join(', ')}`);
    }
    return res
        .status(error.status)
        .json({ error: error.code, message: error.message });
});

module.exports = router;
