'use strict';

const moment = require('moment-timezone');
const client = require('./client');
const repository = require('./repository');
const sync = require('./sync');
const { expandEvents } = require('./expand');
const secretCipher = require('../../shared/crypto/secretCipher');
const { NotFoundError, ValidationError } = require('../../shared/errors');

// Where Google used to put the birthdays of contacts.
const CONTACTS_CALENDAR = 'addressbook#contacts@';
const WRITER_ROLES = ['owner', 'writer'];
// All-day events are stored at midnight UTC, so a day either way covers
// every timezone.
const WINDOW_PAD_DAYS = 2;

const canEdit = (calendar) => WRITER_ROLES.includes(calendar.access_role);

// Google's secret iCal address holds the id of the calendar it reads.
function calendarIdInAddress(url) {
    const match = /\/calendar\/ical\/([^/]+)\//.exec(url);
    if (!match) return null;
    try {
        return decodeURIComponent(match[1]);
    } catch {
        return null;
    }
}

// Read-only links to calendars that are linked as well, by calendar id.
async function findDuplicateFeeds(userId) {
    const duplicates = new Map();
    for (const feed of await repository.findFeedAddresses(userId)) {
        if (feed.url_host !== 'calendar.google.com') continue;
        try {
            const id = calendarIdInAddress(
                secretCipher.decrypt(feed.url_encrypted)
            );
            if (id) duplicates.set(id, feed.uid);
        } catch {
            // Written under a key this server no longer has.
        }
    }
    return duplicates;
}

function serializeCalendar(calendar, duplicateFeeds) {
    return {
        uid: calendar.uid,
        name: calendar.name,
        color: calendar.color,
        is_primary: calendar.is_primary,
        can_edit: canEdit(calendar),
        selected: calendar.selected,
        counts_as_busy: calendar.counts_as_busy,
        is_default: calendar.is_default,
        show_on_calendar: calendar.show_on_calendar,
        last_synced_at: calendar.last_synced_at,
        last_error: calendar.last_error,
        duplicate_feed_uid: calendar.selected
            ? (duplicateFeeds.get(calendar.google_id) ?? null)
            : null,
    };
}

async function getOverview(userId) {
    const account = client.isConfigured()
        ? await repository.findAccount(userId)
        : null;
    if (!account) {
        return {
            configured: client.isConfigured(),
            account: null,
            calendars: [],
        };
    }
    const [calendars, duplicateFeeds] = await Promise.all([
        repository.findCalendars(account.id),
        findDuplicateFeeds(userId),
    ]);
    return {
        configured: true,
        account: { email: account.email, needs_relink: account.needs_relink },
        calendars: calendars.map((calendar) =>
            serializeCalendar(calendar, duplicateFeeds)
        ),
    };
}

async function requireAccount(userId) {
    const account = client.isConfigured()
        ? await repository.findAccount(userId)
        : null;
    if (!account) throw new NotFoundError('No Google account is linked');
    return account;
}

async function requireCalendar(userId, uid) {
    const account = await requireAccount(userId);
    const calendar = await repository.findCalendar(account.id, uid);
    if (!calendar) throw new NotFoundError('Calendar not found');
    return { account, calendar };
}

const FLAGS = ['selected', 'counts_as_busy', 'show_on_calendar'];

async function updateCalendar(userId, uid, body = {}) {
    const { account, calendar } = await requireCalendar(userId, uid);
    const updates = {};
    for (const flag of FLAGS) {
        if (body[flag] === undefined) continue;
        if (typeof body[flag] !== 'boolean') {
            throw new ValidationError(`${flag} must be true or false`);
        }
        updates[flag] = body[flag];
    }
    const selected = updates.selected ?? calendar.selected;
    if (body.is_default === true && !(selected && canEdit(calendar))) {
        throw new ValidationError(
            'New events can only go to a calendar you use here and can edit'
        );
    }

    const wasSelected = calendar.selected;
    await calendar.update(updates);
    if (body.is_default === true) {
        await repository.setDefaultCalendar(calendar);
    }
    if (wasSelected && !selected) {
        await repository.clearEvents(calendar);
        if (calendar.is_default) await chooseNewDefault(account, calendar);
    } else if (!wasSelected && selected) {
        try {
            await sync.syncCalendar(account, calendar);
        } catch {
            // The calendar row says what went wrong.
        }
    }
    return getOverview(userId);
}

async function chooseNewDefault(account, previous) {
    await previous.update({ is_default: false });
    const next = (
        await repository.findCalendars(account.id, { selected: true })
    ).find(canEdit);
    if (next) await repository.setDefaultCalendar(next);
}

// Asks Google what changed. Runs when the calendar opens, and the page loads
// its events again only when the answer is yes.
async function syncNow(userId, { list = false } = {}) {
    const account = await requireAccount(userId);
    let changed = false;
    try {
        changed = await sync.syncAccount(account, { list });
    } catch (err) {
        if (!(err instanceof client.NeedsRelinkError)) throw err;
    }
    return { changed, ...(await getOverview(userId)) };
}

// Events of the chosen calendars in the same shape the read-only links use,
// so every page that shows those shows these too.
async function eventsBetween(
    user,
    startDate,
    endDate,
    timezone,
    { shownOnly = false } = {}
) {
    if (!client.isConfigured()) return { events: [], errors: [] };
    const account = await repository.findAccount(user.id);
    if (!account) return { events: [], errors: [] };
    const calendars = await repository.findCalendars(account.id, {
        selected: true,
        ...(shownOnly ? { show_on_calendar: true } : {}),
    });
    if (calendars.length === 0) return { events: [], errors: [] };

    const rows = await repository.findEventsForWindow(
        calendars.map((calendar) => calendar.id),
        moment
            .tz(startDate, timezone)
            .subtract(WINDOW_PAD_DAYS, 'days')
            .toDate(),
        moment.tz(endDate, timezone).add(WINDOW_PAD_DAYS, 'days').toDate()
    );
    const rowsByCalendar = new Map(calendars.map(({ id }) => [id, []]));
    rows.forEach((row) => rowsByCalendar.get(row.google_calendar_id).push(row));

    const events = calendars.flatMap((calendar) =>
        expandEvents(
            rowsByCalendar.get(calendar.id),
            startDate,
            endDate,
            timezone
        ).map((event) => ({
            ...event,
            busy: event.busy && calendar.counts_as_busy,
            source: 'google',
            // The person's own clock, which is what the event form edits.
            ...(event.all_day
                ? {}
                : {
                      start_local: moment
                          .tz(event.start, timezone)
                          .format('YYYY-MM-DDTHH:mm'),
                      end_local: moment
                          .tz(event.end, timezone)
                          .format('YYYY-MM-DDTHH:mm'),
                  }),
            // Google writes some kinds, such as birthdays, itself.
            can_edit:
                canEdit(calendar) &&
                event.event_type === 'default' &&
                !event.locked,
            feed_uid: calendar.uid,
            feed_name: calendar.name,
            color: calendar.color,
            is_birthday:
                event.event_type === 'birthday' ||
                calendar.google_id.startsWith(CONTACTS_CALENDAR),
        }))
    );
    const errors = calendars
        .filter((calendar) => calendar.last_error)
        .map((calendar) => ({
            feed_uid: calendar.uid,
            message: calendar.last_error,
        }));
    return { events, errors };
}

module.exports = {
    canEdit,
    getOverview,
    requireCalendar,
    updateCalendar,
    syncNow,
    eventsBetween,
};
