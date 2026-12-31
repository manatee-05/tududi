import {
    getDefaultHeaders,
    getPostHeadersWithCsrf,
    handleAuthResponse,
} from './authUtils';
import { getApiPath } from '../config/paths';

export interface GoogleCalendar {
    uid: string;
    name: string;
    color: string | null;
    is_primary: boolean;
    can_edit: boolean;
    selected: boolean;
    counts_as_busy: boolean;
    is_default: boolean;
    show_on_calendar: boolean;
    last_synced_at: string | null;
    last_error: string | null;
    // A read-only link to this same calendar, which would show it twice.
    duplicate_feed_uid: string | null;
}

export interface GoogleOverview {
    // False when the server has no Google client; nothing is offered then.
    configured: boolean;
    account: { email: string; needs_relink: boolean } | null;
    calendars: GoogleCalendar[];
}

export type RepeatFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface EventRepeat {
    frequency: RepeatFrequency;
    interval: number;
    days: string[];
    until: string | null;
    count: number | null;
}

export interface EventGuest {
    email: string;
    name: string | null;
    response: string;
    organizer: boolean;
}

export interface GoogleEventDetails {
    etag: string;
    title: string;
    location: string;
    description: string;
    link: string | null;
    repeat: EventRepeat | { frequency: 'custom' } | null;
    guests: EventGuest[];
}

// Dates for an all-day event, whose end is its last day; otherwise local
// times like 2027-01-05T14:00 on the person's own clock.
export interface EventTimes {
    all_day: boolean;
    start: string;
    end: string;
}

export interface EventInput extends Partial<EventTimes> {
    title?: string;
    location?: string;
    description?: string;
    repeat?: EventRepeat;
    guests?: string[];
}

export type EventScope = 'one' | 'all';

// Which event, and which version of it, a change is about.
export interface EventTarget {
    calendar_uid: string;
    event_id: string;
    etag: string;
    original_start: string | null;
    from_start: string;
}

export interface GoogleContactsStatus {
    configured: boolean;
    linked: boolean;
    // Whether Google lets Tasks read the contacts.
    allowed: boolean;
}

export interface GoogleContact {
    id: string;
    name: string;
    birthday: string;
    selected: boolean;
}

export const NO_GOOGLE: GoogleOverview = {
    configured: false,
    account: null,
    calendars: [],
};

const send = async (
    method: string,
    path: string,
    body?: unknown,
    error = "Couldn't reach Google Calendar. Try again."
) => {
    const response = await fetch(getApiPath(`google-calendar${path}`), {
        method,
        credentials: 'include',
        headers:
            method === 'GET'
                ? getDefaultHeaders()
                : await getPostHeadersWithCsrf(),
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    await handleAuthResponse(response, error);
    return response.status === 204 ? null : response.json();
};

const eventPath = ({ calendar_uid, event_id }: EventTarget) =>
    `/calendars/${encodeURIComponent(calendar_uid)}/events/${encodeURIComponent(event_id)}`;

export const fetchGoogleOverview = (): Promise<GoogleOverview> =>
    send('GET', '');

export const startGoogleLink = async (
    options: { contacts?: boolean } = {}
): Promise<string> => (await send('POST', '/link', options)).url;

export const unlinkGoogle = (): Promise<void> => send('DELETE', '');

export const syncGoogle = (
    options: { list?: boolean } = {}
): Promise<GoogleOverview & { changed: boolean }> =>
    send('POST', '/sync', options);

export const updateGoogleCalendar = (
    uid: string,
    changes: Partial<
        Pick<
            GoogleCalendar,
            'selected' | 'counts_as_busy' | 'is_default' | 'show_on_calendar'
        >
    >
): Promise<GoogleOverview> =>
    send('PATCH', `/calendars/${encodeURIComponent(uid)}`, changes);

export const fetchEventDetails = (
    target: EventTarget
): Promise<GoogleEventDetails> => send('GET', eventPath(target));

export const createGoogleEvent = (
    event: EventInput & EventTimes & { calendar_uid: string },
    notifyGuests: boolean
): Promise<{ event_id: string }> =>
    send('POST', '/events', { ...event, notify_guests: notifyGuests });

export const updateGoogleEvent = (
    target: EventTarget,
    changes: EventInput,
    scope: EventScope,
    notifyGuests: boolean
): Promise<{ event_id: string }> =>
    send('PATCH', eventPath(target), {
        etag: target.etag,
        original_start: target.original_start,
        from_start: target.from_start,
        ...changes,
        scope,
        notify_guests: notifyGuests,
    });

export const deleteGoogleEvent = (
    target: EventTarget,
    scope: EventScope,
    notifyGuests: boolean
): Promise<void> =>
    send('DELETE', eventPath(target), {
        etag: target.etag,
        original_start: target.original_start,
        scope,
        notify_guests: notifyGuests,
    });

const CONTACTS_ERROR = 'Could not reach Google Contacts. Try again.';

export const fetchGoogleContactsStatus = (): Promise<GoogleContactsStatus> =>
    send('GET', '/contacts/status', undefined, CONTACTS_ERROR);

// Only the contacts that have a birthday.
export const fetchGoogleContacts = async (): Promise<GoogleContact[]> =>
    (await send('GET', '/contacts', undefined, CONTACTS_ERROR)).contacts;

export const chooseGoogleContacts = (contacts: string[]): Promise<void> =>
    send('PUT', '/contacts', { contacts }, CONTACTS_ERROR);

export const stopGoogleContacts = (): Promise<void> =>
    send('DELETE', '/contacts', undefined, CONTACTS_ERROR);
