'use strict';

// Creates, changes and deletes events in Google. Google is asked for news
// first, so an edit is never made on top of a version nobody here has seen.

const moment = require('moment-timezone');
const client = require('./client');
const repository = require('./repository');
const sync = require('./sync');
const service = require('./service');
const repeatRules = require('./repeat');
const { toRow } = require('./eventRows');
const { getSafeTimezone } = require('../../utils/timezone-utils');
const {
    ConflictError,
    ForbiddenError,
    ValidationError,
} = require('../../shared/errors');

const DATE = 'YYYY-MM-DD';
const DATE_TIME = 'YYYY-MM-DDTHH:mm';
const MAX_TEXT = { title: 1024, location: 1024, description: 8192 };
const MAX_GUESTS = 100;
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const GOOGLE_FIELD = {
    title: 'summary',
    location: 'location',
    description: 'description',
};

const eventsPath = (calendar, eventId) =>
    `/calendars/${encodeURIComponent(calendar.google_id)}/events${
        eventId ? `/${encodeURIComponent(eventId)}` : ''
    }`;

const changedInGoogle = () =>
    new ConflictError(
        'This event changed in Google Calendar. The newer version is shown now, so check it and try again.'
    );

function readText(body) {
    const fields = {};
    for (const [name, max] of Object.entries(MAX_TEXT)) {
        if (body[name] === undefined) continue;
        if (typeof body[name] !== 'string' || body[name].length > max) {
            throw new ValidationError(
                `${name} must be text of at most ${max} characters`
            );
        }
        fields[GOOGLE_FIELD[name]] = body[name].trim();
    }
    return fields;
}

// The start and end as sent: dates for an all-day event, where the end is
// its last day, or local times in `time_zone`.
function readTimes(body, defaultZone) {
    const allDay = body.all_day === true;
    const zone = body.time_zone ?? defaultZone;
    if (typeof zone !== 'string' || !moment.tz.zone(zone)) {
        throw new ValidationError('time_zone must be a timezone name');
    }
    const format = allDay ? DATE : DATE_TIME;
    const read = (name) => {
        const at = moment.tz(String(body[name] ?? ''), format, true, zone);
        if (!at.isValid()) {
            throw new ValidationError(`${name} must be in the form ${format}`);
        }
        return at;
    };
    const start = read('start');
    const end = read('end');
    if (allDay ? end.isBefore(start) : !end.isAfter(start)) {
        throw new ValidationError('The event has to end after it starts');
    }
    return {
        allDay,
        zone,
        start,
        end: allDay ? end.add(1, 'day') : end,
    };
}

// Both kinds of field are sent, because switching an event between all day
// and timed has to clear the other kind.
const toGoogleTime = (at, allDay, zone) =>
    allDay
        ? { date: at.format(DATE), dateTime: null, timeZone: null }
        : {
              date: null,
              dateTime: at.format('YYYY-MM-DDTHH:mm:ss'),
              timeZone: zone,
          };

const googleTimes = ({ start, end, allDay, zone }) => ({
    start: toGoogleTime(start, allDay, zone),
    end: toGoogleTime(end, allDay, zone),
});

function readGuests(guests) {
    if (
        !Array.isArray(guests) ||
        guests.length > MAX_GUESTS ||
        guests.some((email) => typeof email !== 'string' || !EMAIL.test(email))
    ) {
        throw new ValidationError(
            `guests must be a list of up to ${MAX_GUESTS} email addresses`
        );
    }
    return [...new Set(guests.map((email) => email.toLowerCase()))];
}

// Keeps what Google knows about guests who stay, such as their answer. The
// organizer is on the list too and is never dropped.
function mergeGuests(current = [], emails) {
    const kept = current.filter(
        (guest) =>
            guest.organizer ||
            guest.self ||
            emails.includes((guest.email || '').toLowerCase())
    );
    const known = new Set(kept.map((guest) => guest.email?.toLowerCase()));
    return [
        ...kept,
        ...emails
            .filter((email) => !known.has(email))
            .map((email) => ({ email })),
    ];
}

const sendUpdates = (body) => (body.notify_guests === true ? 'all' : 'none');

function assertEditable(calendar) {
    if (!calendar.selected || !service.canEdit(calendar)) {
        throw new ForbiddenError('You can only view this calendar');
    }
}

// Shows the saved event at once. A changed series can touch occurrences that
// have rows of their own, so Google is also asked what else moved.
async function store(account, calendar, event) {
    await repository.upsertEvent(calendar, toRow(event));
    await sync.syncCalendar(account, calendar).catch(() => {});
}

async function create(user, body = {}) {
    const { account, calendar } = await service.requireCalendar(
        user.id,
        body.calendar_uid
    );
    assertEditable(calendar);
    const times = readTimes(body, getSafeTimezone(user.timezone));
    const data = { ...readText(body), ...googleTimes(times) };
    if (body.repeat) {
        data.recurrence = repeatRules.toRule(
            body.repeat,
            times.start,
            times.allDay
        );
    }
    if (body.guests?.length > 0) {
        data.attendees = readGuests(body.guests).map((email) => ({ email }));
    }
    const event = await client.request(account, {
        method: 'POST',
        path: eventsPath(calendar),
        params: { sendUpdates: sendUpdates(body) },
        data,
    });
    await store(account, calendar, event);
    return { calendar_uid: calendar.uid, event_id: event.id };
}

const isSameStart = (time, start) =>
    time?.date
        ? time.date === start
        : new Date(time?.dateTime).getTime() === new Date(start).getTime();

// Finds what an edit or delete is about, after checking that the version the
// person was looking at is still the current one.
async function findTarget(user, calendarUid, eventId, body) {
    const { account, calendar } = await service.requireCalendar(
        user.id,
        calendarUid
    );
    assertEditable(calendar);
    await sync.syncCalendar(account, calendar);

    const row = await repository.findEvent(calendar.id, eventId);
    if (!row || row.data.status === 'cancelled' || row.etag !== body.etag) {
        throw changedInGoogle();
    }
    const seriesId = row.series_google_id || (row.is_series ? eventId : null);
    const wholeSeries = seriesId !== null && body.scope === 'all';
    if (seriesId && !['one', 'all'].includes(body.scope)) {
        throw new ValidationError('scope must be one or all');
    }

    // An occurrence nobody changed yet has no row, only a place in the series.
    if (row.is_series && !wholeSeries) {
        const { items = [] } = await client.request(account, {
            path: `${eventsPath(calendar, eventId)}/instances`,
            params: { originalStart: String(body.original_start ?? '') },
        });
        // Checked rather than trusted: changing the wrong day is worse than
        // changing none.
        const live = items.find((item) =>
            isSameStart(item.originalStartTime, body.original_start)
        );
        if (!live) throw changedInGoogle();
        return { account, calendar, live, wholeSeries };
    }
    const live = await client.request(account, {
        path: eventsPath(calendar, wholeSeries ? seriesId : eventId),
    });
    return { account, calendar, live, wholeSeries };
}

// Applies the change made to one occurrence to the first one, from which
// Google counts all the others.
function seriesTimes(live, times, fromStart) {
    const wasAllDay = !!live.start.date;
    const zone = times.allDay
        ? times.zone
        : live.start.timeZone && moment.tz.zone(live.start.timeZone)
          ? live.start.timeZone
          : times.zone;
    // Clock times without a zone, so the change of the clocks between the
    // two days does not shift the series.
    const clock = (at) =>
        moment.utc(at.clone().tz(zone).format('YYYY-MM-DDTHH:mm:ss'));
    const first = wasAllDay
        ? moment.utc(live.start.date)
        : clock(moment.tz(live.start.dateTime, zone));
    const before = wasAllDay
        ? moment.utc(fromStart, DATE, true)
        : clock(moment.tz(fromStart, zone));
    if (!before.isValid()) {
        throw new ValidationError('from_start must be when the event started');
    }
    const after = times.allDay
        ? moment.utc(times.start.format(DATE))
        : clock(times.start);

    const dayShift = after
        .clone()
        .startOf('day')
        .diff(before.clone().startOf('day'), 'days');
    const start = first
        .clone()
        .startOf('day')
        .add(dayShift, 'days')
        .add(after.hours() * 60 + after.minutes(), 'minutes');
    const length = times.allDay
        ? times.end.diff(times.start, 'days')
        : times.end.diff(times.start, 'minutes');
    return {
        allDay: times.allDay,
        zone,
        start,
        end: start.clone().add(length, times.allDay ? 'days' : 'minutes'),
        dayShift,
    };
}

async function send(account, calendar, live, options) {
    try {
        return await client.request(account, {
            path: eventsPath(calendar, live.id),
            headers: { 'If-Match': live.etag },
            ...options,
        });
    } catch (err) {
        if (err.googleStatus === 412) {
            await sync.syncCalendar(account, calendar).catch(() => {});
            throw changedInGoogle();
        }
        throw err;
    }
}

async function update(user, calendarUid, eventId, body = {}) {
    const text = readText(body);
    const times =
        body.start !== undefined
            ? readTimes(body, getSafeTimezone(user.timezone))
            : null;
    const guests = body.guests !== undefined ? readGuests(body.guests) : null;
    const { account, calendar, live, wholeSeries } = await findTarget(
        user,
        calendarUid,
        eventId,
        body
    );

    const data = { ...text };
    let start = live.start.date
        ? moment.tz(live.start.date, getSafeTimezone(user.timezone))
        : moment.tz(
              live.start.dateTime,
              live.start.timeZone || getSafeTimezone(user.timezone)
          );
    let allDay = !!live.start.date;
    if (times) {
        const next = wholeSeries
            ? seriesTimes(live, times, body.from_start)
            : times;
        Object.assign(data, googleTimes(next));
        if (wholeSeries && next.dayShift !== 0 && !body.repeat) {
            data.recurrence = repeatRules.shiftRule(
                live.recurrence || [],
                next.dayShift
            );
        }
        start = moment.tz(next.start.format('YYYY-MM-DDTHH:mm:ss'), next.zone);
        allDay = next.allDay;
    }
    if (body.repeat) {
        if (live.recurringEventId) {
            throw new ValidationError(
                'One occurrence cannot repeat. Change the whole series instead.'
            );
        }
        data.recurrence = repeatRules.toRule(body.repeat, start, allDay);
    }
    if (guests) data.attendees = mergeGuests(live.attendees, guests);

    const event = await send(account, calendar, live, {
        method: 'PATCH',
        params: { sendUpdates: sendUpdates(body) },
        data,
    });
    await store(account, calendar, event);
    return { calendar_uid: calendar.uid, event_id: event.id };
}

async function remove(user, calendarUid, eventId, body = {}) {
    const { account, calendar, live } = await findTarget(
        user,
        calendarUid,
        eventId,
        body
    );
    try {
        await send(account, calendar, live, {
            method: 'DELETE',
            params: { sendUpdates: sendUpdates(body) },
        });
    } catch (err) {
        // Someone else already deleted it.
        if (err.googleStatus !== 410 && err.googleStatus !== 404) throw err;
    }
    await sync.syncCalendar(account, calendar);
}

// Everything the event form shows. For an occurrence of a series that is the
// series; the page already knows the day and time of the occurrence.
async function details(user, calendarUid, eventId) {
    const { calendar } = await service.requireCalendar(user.id, calendarUid);
    const row = await repository.findEvent(calendar.id, eventId);
    if (!row || row.data.status === 'cancelled') throw changedInGoogle();
    const series = row.series_google_id
        ? await repository.findEvent(calendar.id, row.series_google_id)
        : row;
    const { data } = row;
    return {
        etag: row.etag,
        title: data.summary || '',
        location: data.location || '',
        description: data.description || '',
        link: data.htmlLink || null,
        repeat: repeatRules.fromRule(
            series?.data.recurrence,
            series?.data.start?.timeZone || getSafeTimezone(user.timezone)
        ),
        guests: (data.attendees || [])
            .filter((guest) => !guest.self)
            .map((guest) => ({
                email: guest.email,
                name: guest.displayName || null,
                response: guest.responseStatus || 'needsAction',
                organizer: guest.organizer === true,
            })),
    };
}

module.exports = { create, update, remove, details };
