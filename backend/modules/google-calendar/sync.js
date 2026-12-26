'use strict';

// Copies Google's calendars and events into Tasks. After the first full
// copy Google hands out a token, and each later run asks only for what
// changed since. https://developers.google.com/workspace/calendar/api/guides/sync

const client = require('./client');
const repository = require('./repository');
const { toRow } = require('./eventRows');
const { logError } = require('../../services/logService');

const KEEP_PAST_DAYS = 400;
const PAGE_SIZE = 2500;
const LIST_MAX_AGE_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const running = new Map();

async function allPages(account, path, params) {
    const items = [];
    let page = {};
    do {
        page = await client.request(account, {
            path,
            params: { ...params, pageToken: page.nextPageToken },
        });
        items.push(...(page.items || []));
    } while (page.nextPageToken);
    return { items, syncToken: page.nextSyncToken || null };
}

// Keeps the list of calendars in step with Google and leaves the person's
// own choices alone. Only the main calendar starts out selected.
async function syncCalendarList(account) {
    const { items } = await allPages(account, '/users/me/calendarList', {
        maxResults: 250,
    });
    const known = new Map(
        (await repository.findCalendars(account.id)).map((row) => [
            row.google_id,
            row,
        ])
    );
    for (const item of items) {
        if (item.deleted) continue;
        const values = {
            name: item.summaryOverride || item.summary || item.id,
            color: item.backgroundColor || null,
            time_zone: item.timeZone || null,
            access_role: item.accessRole,
            is_primary: item.primary === true,
        };
        const existing = known.get(item.id);
        known.delete(item.id);
        if (existing) {
            await existing.update(values);
        } else {
            await repository.createCalendar(account.id, {
                google_id: item.id,
                selected: values.is_primary,
                is_default: values.is_primary,
                ...values,
            });
        }
    }
    for (const gone of known.values()) await repository.deleteCalendar(gone);
    await account.update({ calendars_synced_at: new Date() });
}

async function fetchChanges(account, calendar) {
    const path = `/calendars/${encodeURIComponent(calendar.google_id)}/events`;
    const params = { maxResults: PAGE_SIZE };
    const full = async () => ({
        ...(await allPages(account, path, {
            ...params,
            timeMin: new Date(
                Date.now() - KEEP_PAST_DAYS * DAY_MS
            ).toISOString(),
        })),
        replaceAll: true,
    });
    if (!calendar.sync_token) return full();
    try {
        return await allPages(account, path, {
            ...params,
            syncToken: calendar.sync_token,
        });
    } catch (err) {
        // 410: the token is too old, so start over with a full copy.
        if (err.googleStatus === 410) return full();
        throw err;
    }
}

async function runCalendarSync(account, calendar) {
    try {
        const { items, syncToken, replaceAll } = await fetchChanges(
            account,
            calendar
        );
        const isGone = (item) =>
            item.status === 'cancelled' && !item.recurringEventId;
        // A cancelled occurrence is kept: it is what takes that day out of
        // the series.
        const rows = new Map(
            items
                .filter((item) => !isGone(item))
                .map((item) => [item.id, toRow(item)])
        );
        await repository.applySync(calendar, {
            rows: [...rows.values()],
            deletedIds: items.filter(isGone).map((item) => item.id),
            syncToken,
            replaceAll: replaceAll === true,
        });
        return items.length > 0;
    } catch (err) {
        if (!(err instanceof client.NeedsRelinkError)) {
            await calendar.update({ last_error: err.message });
        }
        throw err;
    }
}

// Two requests for the same calendar at once share one run.
function syncCalendar(account, calendar) {
    if (!running.has(calendar.id)) {
        running.set(
            calendar.id,
            runCalendarSync(account, calendar).finally(() =>
                running.delete(calendar.id)
            )
        );
    }
    return running.get(calendar.id);
}

// Returns whether anything changed. One calendar failing does not stop the
// others; its row says what went wrong.
async function syncAccount(account, { list = false } = {}) {
    const listAge = Date.now() - (account.calendars_synced_at?.getTime() ?? 0);
    if (list || listAge > LIST_MAX_AGE_MS) await syncCalendarList(account);

    const calendars = await repository.findCalendars(account.id, {
        selected: true,
    });
    const results = await Promise.allSettled(
        calendars.map((calendar) => syncCalendar(account, calendar))
    );
    const relink = results.find(
        (result) => result.reason instanceof client.NeedsRelinkError
    );
    if (relink) throw relink.reason;
    return results.some((result) => result.value === true);
}

async function syncAllAccounts() {
    if (!client.isConfigured()) return;
    for (const account of await repository.findLinkedAccounts()) {
        try {
            await syncAccount(account);
        } catch (err) {
            if (!(err instanceof client.NeedsRelinkError)) {
                logError(`Google Calendar sync failed: ${err.message}`);
            }
        }
    }
}

module.exports = {
    syncAccount,
    syncAllAccounts,
    syncCalendar,
    syncCalendarList,
};
