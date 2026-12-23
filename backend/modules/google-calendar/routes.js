'use strict';

const express = require('express');
const router = express.Router();
const controller = require('./controller');

router.get('/', controller.overview);
router.post('/link', controller.link);
router.get('/callback', controller.callback);
router.post('/sync', controller.sync);
router.patch('/calendars/:uid', controller.updateCalendar);
router.post('/events', controller.createEvent);
router
    .route('/calendars/:uid/events/:eventId')
    .get(controller.eventDetails)
    .patch(controller.updateEvent)
    .delete(controller.deleteEvent);
router.delete('/', controller.unlink);

module.exports = router;
