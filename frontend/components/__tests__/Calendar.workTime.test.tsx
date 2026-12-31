import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { format } from 'date-fns';
import { MemoryRouter } from 'react-router-dom';
import Calendar from '../Calendar';
import { createTask } from '../../utils/tasksService';
import {
    fetchUnscheduledTasks,
    fetchWorkTime,
    firstFreeStart,
    removeWorkTime,
    saveWorkTime,
} from '../../utils/workTimeService';
import { fetchAreas } from '../../utils/areasService';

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
jest.mock('../../utils/areasService', () => ({ fetchAreas: jest.fn() }));
jest.mock('../../utils/calendarFeedsService', () => ({
    fetchCalendarFeeds: jest.fn().mockResolvedValue([]),
    fetchCalendarEventsRange: jest
        .fn()
        .mockResolvedValue({ events: [], errors: [] }),
}));
jest.mock('../CalendarFeeds/CalendarFeedsManager', () => () => null);
jest.mock('../../utils/workTimeService', () => ({
    ...jest.requireActual('../../utils/workTimeService'),
    fetchWorkTime: jest.fn(),
    fetchUnscheduledTasks: jest.fn(),
    saveWorkTime: jest.fn(),
    removeWorkTime: jest.fn(),
}));

let view: any;
jest.mock('../Calendar/CalendarWeekView', () => (props: any) => {
    view = props;
    return null;
});

const today = format(new Date(), 'yyyy-MM-dd');
const task = (uid: string, name: string, minutes: number | null = null) => ({
    uid,
    name,
    status: 0,
    priority: null,
    due_date: null,
    estimated_minutes: minutes,
    project: null,
});
const block = {
    date: today,
    task_uid: 'essay',
    start_minute: 600,
    duration_minutes: 60,
    done: false,
    task: task('essay', 'Write essay'),
};

describe('Work time on the calendar', () => {
    beforeEach(async () => {
        jest.clearAllMocks();
        (fetchWorkTime as jest.Mock).mockResolvedValue({
            blocks: [block],
            busy: [block],
        });
        (fetchUnscheduledTasks as jest.Mock).mockResolvedValue([
            task('read', 'Read chapter', 45),
        ]);
        (fetchAreas as jest.Mock).mockResolvedValue([
            { uid: 'school', name: 'School' },
        ]);
        (saveWorkTime as jest.Mock).mockResolvedValue({});
        (removeWorkTime as jest.Mock).mockResolvedValue(undefined);
        (createTask as jest.Mock).mockResolvedValue({ uid: 'new' });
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
    });

    const drop = (id: string, hour: number | null, minute?: number) =>
        act(async () => view.onEventDrop(id, new Date(), hour, minute));

    it('shows blocks in the week and lists the tasks without any', () => {
        const event = view.events.find((e: any) => e.type === 'work');
        expect(event.title).toBe('Write essay');
        expect(format(event.start, 'HH:mm')).toBe('10:00');
        expect(screen.getByText('Read chapter')).toBeInTheDocument();
    });

    it('gives a dropped task work time, with its estimate as the length', async () => {
        await drop('unscheduled-read', 14, 15);
        expect(saveWorkTime).toHaveBeenCalledWith(
            {
                date: today,
                task_uid: 'read',
                start_minute: 855,
                duration_minutes: 45,
            },
            undefined
        );
    });

    it('starts after a block that is in the way', async () => {
        await drop('unscheduled-read', 10, 30);
        expect((saveWorkTime as jest.Mock).mock.calls[0][0].start_minute).toBe(
            660
        );
    });

    it('moves a block and ignores the all-day row', async () => {
        await drop(`work-${today}-essay`, null);
        expect(saveWorkTime).not.toHaveBeenCalled();
        await drop(`work-${today}-essay`, 16);
        expect(saveWorkTime).toHaveBeenCalledWith(
            expect.objectContaining({
                start_minute: 960,
                duration_minutes: 60,
            }),
            today
        );
    });

    it('adds a new task with work time and no due date from an empty slot', async () => {
        act(() => view.onTimeSlotClick(new Date(), 13));
        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'Lab report' },
        });
        await act(async () => {
            fireEvent.click(
                screen.getByRole('button', { name: 'Add to Calendar' })
            );
        });
        const sent = (createTask as jest.Mock).mock.calls[0][0];
        expect(sent.name).toBe('Lab report');
        expect(sent.due_date).toBeUndefined();
        expect((saveWorkTime as jest.Mock).mock.calls[0][0]).toMatchObject({
            task_uid: 'new',
            start_minute: 780,
        });
    });

    it('adds a task due at that time instead', async () => {
        act(() => view.onTimeSlotClick(new Date(), 13));
        fireEvent.change(screen.getByLabelText('Name'), {
            target: { value: 'Hand in' },
        });
        fireEvent.click(screen.getByLabelText('It is due'));
        await act(async () => {
            fireEvent.click(
                screen.getByRole('button', { name: 'Add to Calendar' })
            );
        });
        expect(createTask).toHaveBeenCalledWith(
            expect.objectContaining({ due_date: today, due_time: '13:00' })
        );
        expect(saveWorkTime).not.toHaveBeenCalled();
    });

    it('removes a block', async () => {
        act(() =>
            view.onEventClick(view.events.find((e: any) => e.type === 'work'))
        );
        await act(async () => {
            fireEvent.click(
                screen.getByRole('button', { name: 'Remove Work Time' })
            );
        });
        expect(removeWorkTime).toHaveBeenCalledWith(today, 'essay');
    });

    it('asks for one area everywhere when it is picked', async () => {
        await act(async () => {
            fireEvent.change(screen.getByLabelText('Area'), {
                target: { value: 'school' },
            });
        });
        expect(fetchWorkTime).toHaveBeenLastCalledWith(
            expect.any(String),
            expect.any(String),
            { area_uid: 'school' }
        );
        expect(fetchUnscheduledTasks).toHaveBeenLastCalledWith({
            area_uid: 'school',
        });
        const urls = (global.fetch as jest.Mock).mock.calls.map(([url]) => url);
        expect(
            urls.some(
                (url: string) =>
                    url.includes('tasks?') && url.includes('area_uid=school')
            )
        ).toBe(true);
    });
});

describe('firstFreeStart', () => {
    const slot = (start_minute: number, duration_minutes: number) => ({
        start_minute,
        duration_minutes,
    });

    it('keeps a free time and skips over taken ones in a row', () => {
        const taken = [slot(660, 30), slot(600, 60)];
        expect(firstFreeStart(taken, 540, 60)).toBe(540);
        expect(firstFreeStart(taken, 570, 60)).toBe(690);
    });

    it('gives up when the block would run past midnight', () => {
        expect(firstFreeStart([slot(1380, 45)], 1380, 30)).toBeNull();
    });
});
