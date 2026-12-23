'use strict';

const contacts = require('./contacts');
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

const outcomeUrl = (outcome, forContacts) =>
    `${getConfig().frontendUrl.replace(/\/+$/, '')}${
        forContacts ? '/people?' : '/profile?section=calendars&'
    }google=${outcome}`;

module.exports = {
    overview: forUser(async (req, res, user) => {
        res.json(await service.getOverview(user.id));
    }),

    link: forUser(async (req, res, user) => {
        res.json({
            url: await link.start(user.id, {
                contacts: req.body?.contacts === true,
            }),
        });
    }),

    // Google sends the browser here, so every outcome ends on a page.
    callback: forUser(async (req, res, user) => {
        try {
            const done = await link.finish(user.id, req.query);
            res.redirect(outcomeUrl('linked', done.contacts));
        } catch (err) {
            if (!(err instanceof link.LinkError)) {
                logError('Linking Google Calendar failed', err);
            }
            res.redirect(outcomeUrl(err.reason || 'failed', err.contacts));
        }
    }),

    unlink: forUser(async (req, res, user) => {
        await link.unlink(user.id);
        res.status(204).end();
    }),

    contactsStatus: forUser(async (req, res, user) => {
        res.json(await contacts.status(user.id));
    }),

    contacts: forUser(async (req, res, user) => {
        res.json({ contacts: await contacts.list(user.id) });
    }),

    chooseContacts: forUser(async (req, res, user) => {
        res.json({
            contacts: await contacts.choose(user.id, req.body?.contacts),
        });
    }),

    stopContacts: forUser(async (req, res, user) => {
        await contacts.stop(user.id);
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
