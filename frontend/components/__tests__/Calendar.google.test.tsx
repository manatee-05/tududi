import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { addDays, format } from 'date-fns';
import { MemoryRouter } from 'react-router-dom';
import Calendar from '../Calendar';
import { dragTo } from './calendarDrag';
import { fetchCalendarEventsRange } from '../../utils/calendarFeedsService';
import {
    createGoogleEvent,
    deleteGoogleEvent,
    fetchEventDetails,
    fetchGoogleOverview,
    syncGoogle,
    updateGoogleEvent,
} from '../../utils/googleCalendarService';

jest.mock('react-i18next', () => {
    const value = {
        t: (key: string, fallback?: unknown) =>
            typeof fallback === 'string' ? fallback : key,
        i18n: { language: 'en' },
    };
    return { useTranslation: () => value };
});
jest.mock('../../i18n', () => ({ __esModule: true, default: {} }));
const mockToast = jest.fn();
jest.mock('../Shared/ToastContext', () => ({
    useToast: () => ({ showErrorToast: mockToast }),
}));
jest.mock('../../utils/tasksService', () => ({
    createTask: jest.fn(),
    updateTask: jest.fn(),
}));
jest.mock('../../utils/areasService', () => ({
    fetchAreas: jest.fn().mockResolvedValue([]),
}));
jest.mock('../../utils/calendarFeedsService', () => ({
    fetchCalendarFeeds: jest.fn().mockResolvedValue([]),
    fetchCalendarEventsRange: jest.fn(),
}));
jest.mock('../CalendarFeeds/CalendarFeedsManager', () => () => null);
jest.mock('../../utils/workTimeService', () => ({
    ...jest.requireActual('../../utils/workTimeService'),
    fetchWorkTime: jest.fn().mockResolvedValue({ blocks: [], busy: [] }),
    fetchUnscheduledTasks: jest.fn().mockResolvedValue([]),
}));
jest.mock('../../utils/googleCalendarService', () => ({
    ...jest.requireActual('../../utils/googleCalendarService'),
    fetchGoogleOverview: jest.fn(),
    syncGoogle: jest.fn(),
    fetchEventDetails: jest.fn(),
    createGoogleEvent: jest.fn(),
    updateGoogleEvent: jest.fn(),
    deleteGoogleEvent: jest.fn(),
}));

let view: any;
jest.mock('../Calendar/CalendarWeekView', () => (props: any) => {
    view = props;
    return null;
});

const today = format(new Date(), 'yyyy-MM-dd');
const tomorrow = format(addDays(new Date(), 1), 'yyyy-MM-dd');
const event = (fields = {}) => ({
    uid: 'dentist',
    title: 'Dentist',
    date: today,
    start: `${today}T14:00:00.000Z`,
    end: `${today}T15:00:00.000Z`,
    start_local: `${today}T14:00`,
    end_local: `${today}T15:00`,
    start_minute: 840,
    end_minute: 900,
    all_day: false,
    busy: true,
    source: 'google',
    can_edit: true,
    event_id: 'dentist',
    series_id: null,
    original_start: null,
    etag: '"1"',
    location: null,
    has_guests: false,
    feed_uid: 'main',
    feed_name: 'Personal',
    color: '#fbe983',
    ...fields,
});
const linked = {
    configured: true,
    account: { email: 'dana@example.com', needs_relink: false },
    calendars: [
        {
            uid: 'main',
            name: 'Personal',
            color: '#fbe983',
            can_edit: true,
            selected: true,
            is_default: true,
            show_on_calendar: true,
        },
    ],
};

const open = async (events: unknown[], overview: unknown = linked) => {
    jest.clearAllMocks();
    (fetchGoogleOverview as jest.Mock).mockResolvedValue(overview);
    (syncGoogle as jest.Mock).mockResolvedValue({
        ...(overview as object),
        changed: false,
    });
    (fetchCalendarEventsRange as jest.Mock).mockResolvedValue({
        events,
        errors: [],
    });
    (fetchEventDetails as jest.Mock).mockResolvedValue({
        etag: '"1"',
        title: 'Dentist',
        location: '',
        description: '',
        link: null,
        repeat: null,
        guests: [],
    });
    (createGoogleEvent as jest.Mock).mockResolvedValue({ event_id: 'new' });
    (updateGoogleEvent as jest.Mock).mockResolvedValue(null);
    (deleteGoogleEvent as jest.Mock).mockResolvedValue(null);
    global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => [],
    }) as unknown as typeof fetch;
    await act(async () => {
        render(
            <MemoryRouter>
                <Calendar />
            </MemoryRouter>
        );
    });
    fireEvent.click(screen.getByText('calendar.week'));
    (fetchCalendarEventsRange as jest.Mock).mockClear();
};

const block = () => view.events.find((e: any) => e.type === 'event');
const drop = (day: Date, at: string) =>
    dragTo((e) => view.onDragStart(e, block()), { day, at });
const press = (name: string) =>
    act(async () => {
        fireEvent.click(screen.getByRole('button', { name }));
    });

describe('Google events on the calendar', () => {
    it('moves an event and loads the events again', async () => {
        await open([event()]);
        await drop(addDays(new Date(), 1), '09:15');
        expect(updateGoogleEvent).toHaveBeenCalledWith(
            expect.objectContaining({ event_id: 'dentist', etag: '"1"' }),
            {
                all_day: false,
                start: `${tomorrow}T09:15`,
                end: `${tomorrow}T10:15`,
            },
            'one',
            false
        );
        expect(fetchCalendarEventsRange).toHaveBeenCalledTimes(1);
    });

    it('makes an event longer from its bottom edge', async () => {
        await open([event()]);
        await act(async () => view.onEventResize(block().id, 30));
        expect((updateGoogleEvent as jest.Mock).mock.calls[0][1].end).toBe(
            `${today}T15:30`
        );
    });

    it('keeps a quarter hour when an event is shrunk past its start', async () => {
        await open([event()]);
        await act(async () => view.onEventResize(block().id, -90));
        expect((updateGoogleEvent as jest.Mock).mock.calls[0][1].end).toBe(
            `${today}T14:15`
        );
    });

    it('stays where it was dropped while Google saves it', async () => {
        await open([event()]);
        let answer: (value: null) => void = () => undefined;
        (updateGoogleEvent as jest.Mock).mockReturnValue(
            new Promise((resolve) => (answer = resolve))
        );
        await drop(new Date(), '09:00');
        expect(format(block().start, 'HH:mm')).toBe('09:00');
        expect(format(block().end, 'HH:mm')).toBe('10:00');
        (fetchCalendarEventsRange as jest.Mock).mockResolvedValue({
            events: [event({ start_minute: 540, end_minute: 600 })],
            errors: [],
        });
        await act(async () => answer(null));
        expect(format(block().start, 'HH:mm')).toBe('09:00');
    });

    it('goes back when Google refuses the change', async () => {
        await open([event()]);
        (updateGoogleEvent as jest.Mock).mockRejectedValue(new Error('No'));
        await drop(new Date(), '09:00');
        expect(format(block().start, 'HH:mm')).toBe('14:00');
    });

    it('does not drop a timed event on the all-day row', async () => {
        await open([event()]);
        await drop(new Date(), 'all-day');
        expect(updateGoogleEvent).not.toHaveBeenCalled();
    });

    it('asks which events of a series move and whether to email guests', async () => {
        await open([event({ series_id: 'weekly', has_guests: true })]);
        await drop(new Date(), '16:00');
        expect(updateGoogleEvent).not.toHaveBeenCalled();
        fireEvent.click(screen.getByLabelText('Every event in the series'));
        fireEvent.click(
            screen.getByLabelText('Have Google email the guests about this')
        );
        await press('Save Changes');
        expect((updateGoogleEvent as jest.Mock).mock.calls[0].slice(2)).toEqual(
            ['all', true]
        );
    });

    it('sends only what changed in the form', async () => {
        await open([event()]);
        await act(async () => view.onEventClick(block()));
        expect(
            screen.getByRole('button', { name: 'Save Changes' })
        ).toBeDisabled();
        fireEvent.change(screen.getByLabelText('Location'), {
            target: { value: '12 Hill Road' },
        });
        await press('Save Changes');
        expect((updateGoogleEvent as jest.Mock).mock.calls[0][1]).toEqual({
            location: '12 Hill Road',
        });
    });

    it('asks before it deletes', async () => {
        await open([event()]);
        await act(async () => view.onEventClick(block()));
        await press('Delete Event');
        expect(deleteGoogleEvent).not.toHaveBeenCalled();
        await act(async () => {
            const buttons = screen.getAllByRole('button', {
                name: 'Delete Event',
            });
            fireEvent.click(buttons[buttons.length - 1]);
        });
        expect(deleteGoogleEvent).toHaveBeenCalledWith(
            expect.objectContaining({ event_id: 'dentist' }),
            'one',
            false
        );
    });

    it('shows the server message and the newer version after a conflict', async () => {
        await open([event()]);
        (updateGoogleEvent as jest.Mock).mockRejectedValue(
            new Error('Changed in Google')
        );
        await act(async () => view.onEventResize(block().id, 15));
        expect(mockToast).toHaveBeenCalledWith('Changed in Google');
        expect(fetchCalendarEventsRange).toHaveBeenCalledTimes(1);
    });

    it('only shows an event that cannot be edited', async () => {
        await open([event({ can_edit: false, location: 'Room 4' })]);
        await act(async () => view.onEventClick(block()));
        expect(screen.getByText('Room 4')).toBeInTheDocument();
        expect(
            screen.queryByRole('button', { name: 'Save Changes' })
        ).toBeNull();
        await drop(new Date(), '09:00');
        expect(updateGoogleEvent).not.toHaveBeenCalled();
    });

    it('adds an event from an empty slot', async () => {
        await open([]);
        act(() => view.onTimeSlotClick(new Date(), 13));
        fireEvent.click(screen.getByRole('tab', { name: 'Event' }));
        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'Lunch' },
        });
        fireEvent.change(screen.getByLabelText('Repeats'), {
            target: { value: 'daily' },
        });
        await press('Add to Calendar');
        expect(createGoogleEvent).toHaveBeenCalledWith(
            expect.objectContaining({
                calendar_uid: 'main',
                title: 'Lunch',
                start: `${today}T13:00`,
                end: `${today}T14:00`,
                repeat: expect.objectContaining({ frequency: 'daily' }),
            }),
            false
        );
    });

    it('offers the link when no account is linked, and nothing without a Google client', async () => {
        await open([], { configured: true, account: null, calendars: [] });
        act(() => view.onTimeSlotClick(new Date(), 13));
        fireEvent.click(screen.getByRole('tab', { name: 'Event' }));
        expect(
            screen.getByRole('link', { name: 'Open Calendar Settings' })
        ).toHaveAttribute('href', '/profile?section=calendars');
        expect(syncGoogle).not.toHaveBeenCalled();
    });

    it('hides the Event tab when the server has no Google client', async () => {
        await open([], { configured: false, account: null, calendars: [] });
        act(() => view.onTimeSlotClick(new Date(), 13));
        expect(screen.queryByRole('tab', { name: 'Event' })).toBeNull();
    });
});
