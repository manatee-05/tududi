'use strict';

// Places copied Google events on days. Repeats go through the same iCal code
// as the read-only calendar links, so both follow one set of rules.

const moment = require('moment-timezone');
const {
    parseCalendar,
    eventsForRange,
} = require('../calendar-feeds/icsEvents');

const escapeText = (value) =>
    String(value ?? '')
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r?\n/g, '\\n');

// DTSTART and friends in the zone the series is written in, which is also
// how an occurrence is matched to the one it replaces.
function timeLine(name, time, zone) {
    if (time.date) {
        return `${name};VALUE=DATE:${time.date.replace(/-/g, '')}`;
    }
    const at = moment(time.dateTime);
    return zone
        ? `${name};TZID=${zone}:${at.tz(zone).format('YYYYMMDD[T]HHmmss')}`
        : `${name}:${at.utc().format('YYYYMMDD[T]HHmmss[Z]')}`;
}

const zoneOf = (time) =>
    time?.timeZone && moment.tz.zone(time.timeZone) ? time.timeZone : null;

function toVevent(row, series) {
    const { data } = row;
    const own = zoneOf(data.start);
    const start = data.start || data.originalStartTime;
    const lines = [
        'BEGIN:VEVENT',
        `UID:${row.series_google_id || row.google_id}`,
        `X-GOOGLE-ID:${row.google_id}`,
        timeLine('DTSTART', start, own),
    ];
    if (data.end) lines.push(timeLine('DTEND', data.end, own));
    if (row.series_google_id && data.originalStartTime) {
        lines.push(
            timeLine(
                'RECURRENCE-ID',
                data.originalStartTime,
                series ? zoneOf(series.data.start) : own
            )
        );
    }
    lines.push(...(data.recurrence || []));
    lines.push(`SUMMARY:${escapeText(data.summary)}`);
    if (data.status === 'cancelled') lines.push('STATUS:CANCELLED');
    if (data.transparency === 'transparent') lines.push('TRANSP:TRANSPARENT');
    if (data.hangoutLink) {
        lines.push(`X-GOOGLE-CONFERENCE:${data.hangoutLink}`);
    }
    if (data.location) lines.push(`LOCATION:${escapeText(data.location)}`);
    if (data.description) {
        lines.push(`DESCRIPTION:${escapeText(data.description)}`);
    }
    lines.push('END:VEVENT');
    return lines.join('\r\n');
}

function expandEvents(rows, startDate, endDate, timezone) {
    const byId = new Map(rows.map((row) => [row.google_id, row]));
    const text = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        ...rows
            // A cancelled occurrence whose series is gone has nothing left
            // to cancel.
            .filter(
                (row) =>
                    row.data.status !== 'cancelled' ||
                    byId.has(row.series_google_id)
            )
            .map((row) => toVevent(row, byId.get(row.series_google_id))),
        'END:VCALENDAR',
    ].join('\r\n');

    return eventsForRange(
        parseCalendar(text),
        startDate,
        endDate,
        timezone,
        (event, originalStart) => {
            const googleId =
                event.component.getFirstPropertyValue('x-google-id');
            const row = byId.get(googleId);
            return {
                event_id: googleId,
                series_id:
                    row.series_google_id || (row.is_series ? googleId : null),
                // Names the occurrence of a series that has no row of its own.
                original_start: row.is_series ? originalStart : null,
                etag: row.etag,
                location: row.data.location || null,
                has_guests: (row.data.attendees || []).length > 0,
                event_type: row.data.eventType || 'default',
                // Someone else's event that guests may not change.
                locked:
                    !!row.data.organizer &&
                    !row.data.organizer.self &&
                    !row.data.guestsCanModify,
            };
        }
    );
}

module.exports = { expandEvents };
