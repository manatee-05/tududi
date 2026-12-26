'use strict';

// A small in-memory Google: tokens, one account's calendars, and enough of
// the events API to sync, edit and repeat. `handle` takes an axios request.

const moment = require('moment-timezone');

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

class FakeGoogle {
    constructor() {
        this.calendars = [];
        this.events = new Map();
        this.contacts = [];
        this.log = [];
        this.requests = [];
        this.version = 0;
        this.email = 'dana@example.com';
        this.scope =
            'openid email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly';
        this.refreshFails = false;
        this.expiredTokens = false;
    }

    addCalendar(id, fields = {}) {
        this.calendars.push({
            id,
            summary: id,
            accessRole: 'owner',
            timeZone: 'America/New_York',
            backgroundColor: '#0b8043',
            ...fields,
        });
        this.events.set(id, new Map());
    }

    addContact(id, displayName, date) {
        const contact = {
            resourceName: `people/${id}`,
            names: [{ metadata: { primary: true }, displayName }],
            ...(date ? { birthdays: [{ date }] } : {}),
        };
        this.contacts = this.contacts.filter(
            (other) => other.resourceName !== contact.resourceName
        );
        this.contacts.push(contact);
    }

    // Saves an event as if someone changed it in Google itself.
    put(calendarId, event) {
        const id = event.id || `event${++this.version}`;
        const saved = {
            status: 'confirmed',
            organizer: { email: calendarId, self: true },
            htmlLink: `https://calendar.google.com/event?eid=${id}`,
            ...event,
            id,
            etag: `"${++this.version}"`,
        };
        this.events.get(calendarId).set(id, saved);
        this.log.push({ calendarId, id, version: this.version });
        return saved;
    }

    drop(calendarId, id) {
        const event = this.events.get(calendarId).get(id);
        const gone = { id, status: 'cancelled', etag: `"${++this.version}"` };
        if (event?.recurringEventId) {
            gone.recurringEventId = event.recurringEventId;
            gone.originalStartTime = event.originalStartTime;
        }
        this.events.get(calendarId).set(id, gone);
        this.log.push({ calendarId, id, version: this.version });
    }

    // The first year of a daily or weekly series.
    instances(calendarId, id) {
        const all = this.events.get(calendarId);
        const series = all.get(id);
        const rule = Object.fromEntries(
            series.recurrence[0]
                .replace('RRULE:', '')
                .split(';')
                .map((part) => part.split('='))
        );
        const zone = series.start.timeZone || 'UTC';
        const allDay = !!series.start.date;
        const start = moment.tz(
            series.start.date || series.start.dateTime,
            zone
        );
        const end = moment.tz(series.end.date || series.end.dateTime, zone);
        const length = end.diff(start, 'minutes');
        const items = [];
        for (let day = 0; day < 365; day++) {
            const at = start.clone().add(day, 'days');
            if (
                rule.FREQ === 'WEEKLY' &&
                !(rule.BYDAY || DAYS[start.day()])
                    .split(',')
                    .includes(DAYS[at.day()])
            ) {
                continue;
            }
            const instanceId = `${id}_${
                allDay
                    ? at.format('YYYYMMDD')
                    : at.clone().utc().format('YYYYMMDD[T]HHmmss[Z]')
            }`;
            const time = (value) =>
                allDay
                    ? { date: value.format('YYYY-MM-DD') }
                    : { dateTime: value.format(), timeZone: zone };
            items.push(
                all.get(instanceId) || {
                    ...series,
                    recurrence: undefined,
                    id: instanceId,
                    recurringEventId: id,
                    originalStartTime: time(at),
                    start: time(at),
                    end: time(at.clone().add(length, 'minutes')),
                }
            );
        }
        return items;
    }

    handle(config) {
        const { method = 'GET', url, params = {}, data, headers = {} } = config;
        this.requests.push({ method, url, params, data });
        const ok = (body) => ({ status: 200, data: body });
        const fail = (status, message = 'error', body) => {
            throw Object.assign(new Error(message), {
                response: { status, data: body || { error: { message } } },
            });
        };

        if (url.endsWith('/token')) {
            const form = new URLSearchParams(data);
            if (form.get('grant_type') === 'refresh_token') {
                if (this.refreshFails) {
                    fail(400, 'gone', { error: 'invalid_grant' });
                }
                this.expiredTokens = false;
                return ok({ access_token: 'fresh', expires_in: 3600 });
            }
            const claims = Buffer.from(
                JSON.stringify({ sub: `sub-${this.email}`, email: this.email })
            ).toString('base64url');
            return ok({
                access_token: 'first',
                refresh_token: 'refresh',
                expires_in: 3600,
                scope: this.scope,
                id_token: `head.${claims}.sign`,
            });
        }
        if (url.endsWith('/revoke')) return ok({});
        if (this.expiredTokens) fail(401);

        if (url === 'https://people.googleapis.com/v1/people/me/connections') {
            return ok({ connections: this.contacts });
        }
        const path = url.replace('https://www.googleapis.com/calendar/v3', '');
        if (path === '/users/me/calendarList') {
            return ok({ items: this.calendars });
        }
        const [, calendarId, eventId, extra] =
            /^\/calendars\/([^/]+)\/events(?:\/([^/]+))?(?:\/(\w+))?$/
                .exec(path)
                .map((part) => part && decodeURIComponent(part));
        const events = this.events.get(calendarId);
        if (!events) fail(404, 'Not Found');

        if (extra === 'instances') {
            const wanted = new Date(params.originalStart).getTime();
            return ok({
                items: this.instances(calendarId, eventId).filter(
                    ({ originalStartTime: at }) =>
                        new Date(at.date || at.dateTime).getTime() === wanted
                ),
            });
        }
        if (!eventId && method === 'GET') {
            if (params.syncToken === 'too-old') fail(410);
            const since = Number(params.syncToken || 0);
            const changed = new Set(
                this.log
                    .filter(
                        (entry) =>
                            entry.calendarId === calendarId &&
                            entry.version > since
                    )
                    .map((entry) => entry.id)
            );
            return ok({
                items: [...changed]
                    .map((id) => events.get(id))
                    .filter(
                        (event) =>
                            params.syncToken ||
                            event.status !== 'cancelled' ||
                            event.recurringEventId
                    ),
                nextSyncToken: String(this.version),
            });
        }
        if (method === 'POST') return ok(this.put(calendarId, clean(data)));

        const [seriesId, stamp] = eventId.split('_');
        const event =
            events.get(eventId) ||
            (stamp &&
                this.instances(calendarId, seriesId).find(
                    (item) => item.id === eventId
                ));
        if (!event || event.status === 'cancelled') {
            fail(event ? 410 : 404, 'Not Found');
        }
        if (method === 'GET') return ok(event);
        if (headers['If-Match'] && headers['If-Match'] !== event.etag) {
            fail(412, 'Precondition Failed');
        }
        if (method === 'DELETE') {
            events.set(eventId, event);
            this.drop(calendarId, eventId);
            return ok('');
        }
        return ok(this.put(calendarId, { ...event, ...clean(data) }));
    }
}

// Google leaves out the fields a request sets to null, and answers with the
// offset of a time that was sent without one.
function clean(data) {
    const strip = ({ date, dateTime, timeZone }) =>
        date
            ? { date }
            : { dateTime: moment.tz(dateTime, timeZone).format(), timeZone };
    const result = { ...data };
    if (data.start) result.start = strip(data.start);
    if (data.end) result.end = strip(data.end);
    return result;
}

module.exports = { FakeGoogle };
