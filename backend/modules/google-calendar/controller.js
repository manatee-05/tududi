'use strict';

const events = require('./events');
const link = require('./link');
const service = require('./service');
const { getConfig } = require('../../config/config');
const { UnauthorizedError } = require('../../shared/errors');
const { logError } = require('../../services/logService');

// Hands the handler the signed-in user and sends errors on.
const forUser = (handler) => async (req, res, next) => {
    try {
        if (!req.currentUser) {
            throw new UnauthorizedError('Authentication required');
        }
        await handler(req, res, req.currentUser);
    } catch (err) {
        next(err);
    }
};

const settingsUrl = (outcome) =>
    `${getConfig().frontendUrl.replace(/\/+$/, '')}/profile?section=calendars&google=${outcome}`;

module.exports = {
    overview: forUser(async (req, res, user) => {
        res.json(await service.getOverview(user.id));
    }),

    link: forUser(async (req, res, user) => {
        res.json({ url: await link.start(user.id) });
    }),

    // Google sends the browser here, so every outcome ends on a page.
    callback: forUser(async (req, res, user) => {
        try {
            await link.finish(user.id, req.query);
            res.redirect(settingsUrl('linked'));
        } catch (err) {
            if (!(err instanceof link.LinkError)) {
                logError('Linking Google Calendar failed', err);
            }
            res.redirect(settingsUrl(err.reason || 'failed'));
        }
    }),

    unlink: forUser(async (req, res, user) => {
        await link.unlink(user.id);
        res.status(204).end();
    }),

    sync: forUser(async (req, res, user) => {
        res.json(
            await service.syncNow(user.id, { list: req.body?.list === true })
        );
    }),

    updateCalendar: forUser(async (req, res, user) => {
        res.json(
            await service.updateCalendar(user.id, req.params.uid, req.body)
        );
    }),

    eventDetails: forUser(async (req, res, user) => {
        const { uid, eventId } = req.params;
        res.json(await events.details(user, uid, eventId));
    }),

    createEvent: forUser(async (req, res, user) => {
        res.status(201).json(await events.create(user, req.body));
    }),

    updateEvent: forUser(async (req, res, user) => {
        const { uid, eventId } = req.params;
        res.json(await events.update(user, uid, eventId, req.body));
    }),

    deleteEvent: forUser(async (req, res, user) => {
        const { uid, eventId } = req.params;
        await events.remove(user, uid, eventId, req.body);
        res.status(204).end();
    }),
};
