import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { format } from 'date-fns';
import { MemoryRouter } from 'react-router-dom';
import Calendar from '../Calendar';
import { updateTask } from '../../utils/tasksService';
import { dragTo } from './calendarDrag';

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
    updateTask: jest.fn().mockResolvedValue({}),
}));
jest.mock('../../utils/calendarFeedsService', () => ({
    fetchCalendarFeeds: jest.fn().mockResolvedValue([]),
    fetchCalendarEventsRange: jest
        .fn()
        .mockResolvedValue({ events: [], errors: [] }),
}));
jest.mock('../CalendarFeeds/CalendarFeedsManager', () => () => null);

let view: any;
const capture = (props: any) => {
    view = props;
    return null;
};
jest.mock(
    '../Calendar/CalendarMonthView',
    () => (props: any) => capture(props)
);
jest.mock('../Calendar/CalendarWeekView', () => (props: any) => capture(props));

const tasks = [
    {
        id: 1,
        uid: 'timed',
        name: 'Call',
        due_date: '2026-09-24',
        due_time: '19:00',
    },
    {
        id: 2,
        uid: 'untimed',
        name: 'Book',
        due_date: '2026-09-24',
        due_time: null,
    },
    {
        id: 3,
        uid: 'deferred',
        name: 'Later',
        due_date: null,
        defer_until: new Date(2026, 8, 24, 14, 30).toISOString(),
    },
];
const find = (id: string) => view.events.find((e: any) => e.id === id);
const stamp = (date: Date) => format(date, 'yyyy-MM-dd HH:mm');
const drop = (id: string, at?: string) =>
    dragTo((e) => view.onDragStart(e, find(id)), {
        day: new Date(2026, 8, 26),
        at,
    });

describe('Calendar task times', () => {
    beforeEach(async () => {
        jest.clearAllMocks();
        global.fetch = jest.fn().mockImplementation(async (url: string) => ({
            ok: true,
            json: async () => (url.includes('tasks') ? { tasks } : []),
        })) as unknown as typeof fetch;
        await act(async () => {
            render(
                <MemoryRouter>
                    <Calendar />
                </MemoryRouter>
            );
        });
    });

    it('shows a task at its due time, and one without a time as all day', () => {
        expect(stamp(find('task-1').start)).toBe('2026-09-24 19:00');
        expect(find('task-1').allDay).toBe(false);
        expect(find('task-2').allDay).toBe(true);
    });

    it('sends the hour a task was dropped on', async () => {
        await drop('task-2', '15:00');

        expect(updateTask).toHaveBeenCalledWith('untimed', {
            due_date: '2026-09-26',
            due_time: '15:00',
        });
        expect(stamp(find('task-2').start)).toBe('2026-09-26 15:00');
        expect(find('task-2').allDay).toBe(false);
    });

    it('keeps the time when a task moves to another day in the month view', async () => {
        await drop('task-1');

        expect(updateTask).toHaveBeenCalledWith('timed', {
            due_date: '2026-09-26',
            due_time: '19:00',
        });
    });

    it('clears the time when a task is dropped on the all-day row', async () => {
        await drop('task-1', 'all-day');

        expect(updateTask).toHaveBeenCalledWith('timed', {
            due_date: '2026-09-26',
            due_time: null,
        });
        expect(find('task-1').allDay).toBe(true);
    });

    it('puts a task back at once when the change is not saved', async () => {
        (updateTask as jest.Mock).mockRejectedValueOnce(new Error('down'));
        await drop('task-1', '09:00');

        expect(stamp(find('task-1').start)).toBe('2026-09-24 19:00');
        expect(mockToast).toHaveBeenCalledWith(
            "Couldn't save your change. Try again.",
            expect.any(Error)
        );
    });

    it('keeps the time of a deferred task moved to another day', async () => {
        await drop('task-defer-3');

        expect(updateTask).toHaveBeenCalledWith('deferred', {
            defer_until: new Date(2026, 8, 26, 14, 30).toISOString(),
        });
    });
});

describe('Calendar paging', () => {
    afterEach(() => jest.useRealTimers());

    it('goes from January 31 to February', async () => {
        jest.useFakeTimers().setSystemTime(new Date(2027, 0, 31, 12));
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

        const today = screen.getByText('calendar.today');
        fireEvent.click(today.nextElementSibling as HTMLElement);

        expect(screen.getByText('February 2027')).toBeInTheDocument();
    });
});
