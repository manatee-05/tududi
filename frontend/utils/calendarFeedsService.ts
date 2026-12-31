import {
    handleAuthResponse,
    getDefaultHeaders,
    getPostHeadersWithCsrf,
} from './authUtils';
import { getApiPath } from '../config/paths';
import { NO_GOOGLE, fetchGoogleOverview } from './googleCalendarService';

export interface CalendarFeed {
    uid: string;
    name: string;
    url_host: string;
    color: string | null;
    last_fetched_at: string | null;
    last_error: string | null;
    show_on_calendar: boolean;
}

export interface CalendarEvent {
    uid: string;
    title: string;
    // Meeting or event link from the feed, when it names one
    link?: string | null;
    all_day: boolean;
    busy: boolean;
    start: string;
    end: string;
    start_minute: number | null;
    end_minute: number | null;
    feed_uid: string;
    feed_name: string;
    color: string | null;
    // The rest is only sent for a linked Google calendar.
    source?: 'google' | 'birthday';
    // Whose birthday it is.
    person_uid?: string;
    can_edit?: boolean;
    event_id?: string;
    series_id?: string | null;
    original_start?: string | null;
    etag?: string;
    location?: string | null;
    has_guests?: boolean;
    start_local?: string;
    end_local?: string;
}

export interface CalendarRangeEvent extends CalendarEvent {
    date: string;
}

export interface CalendarRangeResponse {
    start: string;
    end: string;
    events: CalendarRangeEvent[];
    errors: { feed_uid: string; message: string }[];
}

export interface CalendarEventsResponse {
    date: string;
    events: CalendarEvent[];
    errors: { feed_uid: string; message: string }[];
}

const fetchFeedList = async (): Promise<{
    feeds: CalendarFeed[];
    has_birthdays?: boolean;
}> => {
    const response = await fetch(getApiPath('calendar-feeds'), {
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(response, "Couldn't load calendars. Try again.");
    return response.json();
};

export const fetchCalendarFeeds = async (): Promise<CalendarFeed[]> =>
    (await fetchFeedList()).feeds;

// Whether any calendar is connected, and whether there are events to show.
// Counts read-only links and linked Google calendars alike. Birthdays from
// People are shown even without a calendar.
export const fetchCalendarStatus = async (): Promise<{
    connected: boolean;
    shown: boolean;
}> => {
    const [list, google] = await Promise.all([
        fetchFeedList().catch(() => ({ feeds: [], has_birthdays: false })),
        fetchGoogleOverview().catch(() => NO_GOOGLE),
    ]);
    const calendars = [
        ...list.feeds,
        ...google.calendars.filter((calendar) => calendar.selected),
    ];
    return {
        connected: calendars.length > 0 || google.account !== null,
        shown:
            !!list.has_birthdays ||
            calendars.some((calendar) => calendar.show_on_calendar),
    };
};

export const createCalendarFeed = async (data: {
    name: string;
    url: string;
    color?: string | null;
}): Promise<CalendarFeed> => {
    const response = await fetch(getApiPath('calendar-feeds'), {
        method: 'POST',
        credentials: 'include',
        headers: await getPostHeadersWithCsrf(),
        body: JSON.stringify(data),
    });
    await handleAuthResponse(
        response,
        "Couldn't add that calendar. Try again."
    );
    const body = await response.json();
    return body.feed;
};

export const updateCalendarFeed = async (
    uid: string,
    data: {
        name?: string;
        url?: string;
        color?: string | null;
        show_on_calendar?: boolean;
    }
): Promise<CalendarFeed> => {
    const response = await fetch(
        getApiPath(`calendar-feeds/${encodeURIComponent(uid)}`),
        {
            method: 'PATCH',
            credentials: 'include',
            headers: await getPostHeadersWithCsrf(),
            body: JSON.stringify(data),
        }
    );
    await handleAuthResponse(
        response,
        "Couldn't update that calendar. Try again."
    );
    const body = await response.json();
    return body.feed;
};

export const deleteCalendarFeed = async (uid: string): Promise<void> => {
    const response = await fetch(
        getApiPath(`calendar-feeds/${encodeURIComponent(uid)}`),
        {
            method: 'DELETE',
            credentials: 'include',
            headers: await getPostHeadersWithCsrf(),
        }
    );
    await handleAuthResponse(
        response,
        "Couldn't remove that calendar. Try again."
    );
};

export const fetchCalendarEvents = async (
    date?: string,
    options: { refresh?: boolean } = {}
): Promise<CalendarEventsResponse> => {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    if (options.refresh) params.set('refresh', '1');
    const query = params.toString() ? `?${params.toString()}` : '';
    const response = await fetch(getApiPath(`calendar-feeds/events${query}`), {
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(
        response,
        "Couldn't load calendar events. Try again."
    );
    return response.json();
};

export const fetchCalendarEventsRange = async (
    start: string,
    end: string
): Promise<CalendarRangeResponse> => {
    const query = `?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`;
    const response = await fetch(getApiPath(`calendar-feeds/events${query}`), {
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(
        response,
        "Couldn't load calendar events. Try again."
    );
    return response.json();
};
