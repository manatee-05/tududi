'use strict';

const moment = require('moment-timezone');

// What Tasks keeps of a Google event. Anything else, such as reminders or
// extended properties, stays in Google.
const KEPT = [
    'status',
    'summary',
    'description',
    'location',
    'htmlLink',
    'hangoutLink',
    'transparency',
    'start',
    'end',
    'recurrence',
    'originalStartTime',
    'organizer',
    'guestsCanModify',
    'eventType',
];

function instant(time) {
    if (!time) return null;
    if (time.date) return moment.utc(time.date).toDate();
    return time.dateTime ? new Date(time.dateTime) : null;
}

function toRow(event) {
    const data = {};
    KEPT.forEach((key) => {
        if (event[key] !== undefined) data[key] = event[key];
    });
    if (event.attendees) {
        data.attendees = event.attendees.map(
            ({ email, displayName, responseStatus, self, organizer }) => ({
                email,
                displayName,
                responseStatus,
                self,
                organizer,
            })
        );
    }
    return {
        google_id: event.id,
        series_google_id: event.recurringEventId || null,
        is_series: Array.isArray(event.recurrence),
        starts_at: instant(event.start),
        ends_at: instant(event.end),
        etag: event.etag || null,
        data,
    };
}

module.exports = { toRow };
