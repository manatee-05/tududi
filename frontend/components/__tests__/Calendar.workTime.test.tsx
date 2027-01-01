import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { format } from 'date-fns';
import { MemoryRouter } from 'react-router-dom';
import Calendar from '../Calendar';
import { dragTo, hold, letGo, pick, pointer } from './calendarDrag';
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
const mockUndo = jest.fn();
jest.mock('../Shared/ToastContext', () => ({
    useToast: () => ({
        showErrorToast: mockToast,
        showUndoToast: mockUndo,
    }),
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

    const work = () => view.events.filter((e: any) => e.type === 'work');
    const times = () =>
        work().map(
            (e: any) =>
                `${e.title} ${format(e.start, 'HH:mm')}-${format(e.end, 'HH:mm')}`
        );
    const at = (time: string) => ({ day: new Date(), at: time });
    const fromGrid = (e: any) => view.onDragStart(e, work()[0]);
    const fromList = () => {
        const row = screen.getByRole('button', { name: /Read chapter/ });
        return act(async () => {
            fireEvent(
                row,
                new MouseEvent('pointerdown', { bubbles: true, clientX: 500 })
            );
        });
    };
    const letGoAt = async (time: string) => {
        await hold(at(time));
        await letGo(at(time));
    };
    const list = () =>
        screen
            .getByRole('complementary', { name: 'No Work Time' })
            .textContent?.replace(/^.*remove it\./, '');

    it('shows blocks in the week and lists the tasks without any', () => {
        const event = view.events.find((e: any) => e.type === 'work');
        expect(event.title).toBe('Write essay');
        expect(format(event.start, 'HH:mm')).toBe('10:00');
        expect(screen.getByText('Read chapter')).toBeInTheDocument();
    });

    it('gives a dropped task work time, with its estimate as the length', async () => {
        await fromList();
        await letGoAt('14:15');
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
        await fromList();
        await letGoAt('10:30');
        expect((saveWorkTime as jest.Mock).mock.calls[0][0].start_minute).toBe(
            660
        );
    });

    it('moves a block and ignores the all-day row', async () => {
        await dragTo(fromGrid, at('all-day'));
        expect(saveWorkTime).not.toHaveBeenCalled();
        await dragTo(fromGrid, at('16:00'));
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

    it('shows a task in each slot it is dragged over, before the drop', async () => {
        await fromList();
        await hold(at('14:15'));
        expect(times()).toContain('Read chapter 14:15-15:00');
        await hold(at('15:30'));
        expect(times()).toContain('Read chapter 15:30-16:15');
        // Another block is in the way, so it shows where it would really go.
        await hold(at('10:30'));
        expect(times()).toContain('Read chapter 11:00-11:45');
        expect(saveWorkTime).not.toHaveBeenCalled();
        await hold('list');
        await letGo('list');
        expect(times()).toEqual(['Write essay 10:00-11:00']);
        expect(saveWorkTime).not.toHaveBeenCalled();
    });

    it('moves a planned block along with the pointer, and back on Escape', async () => {
        await pick(fromGrid);
        await hold(at('13:00'));
        expect(times()).toEqual(['Write essay 13:00-14:00']);
        await act(async () => {
            fireEvent.keyDown(window, { key: 'Escape' });
        });
        await letGo(at('13:00'));
        expect(times()).toEqual(['Write essay 10:00-11:00']);
        expect(saveWorkTime).not.toHaveBeenCalled();
    });

    it('treats a press without moving as a click', async () => {
        await pick(fromGrid);
        await act(async () => {
            fireEvent(
                window,
                new MouseEvent('pointerup', { clientX: 500, clientY: 0 })
            );
        });
        fireEvent(window, pointer('pointermove', 200));
        expect(view.draggingId).toBeNull();
    });

    it('keeps the drop in place while it saves, and undoes it when that fails', async () => {
        let fail: (error: Error) => void = () => undefined;
        (saveWorkTime as jest.Mock).mockReturnValue(
            new Promise((_, reject) => (fail = reject))
        );
        await fromList();
        await letGoAt('14:00');
        expect(times()).toContain('Read chapter 14:00-14:45');
        expect(list()).not.toContain('Read chapter');
        await act(async () => fail(new Error('down')));
        expect(times()).toEqual(['Write essay 10:00-11:00']);
        expect(list()).toContain('Read chapter');
        expect(mockToast).toHaveBeenCalledWith(
            "Couldn't save the work time. Try again.",
            expect.any(Error)
        );
    });

    it('saves one change at a time', async () => {
        let finish: (value: unknown) => void = () => undefined;
        (saveWorkTime as jest.Mock).mockReturnValueOnce(
            new Promise((resolve) => (finish = resolve))
        );
        await dragTo(fromGrid, at('13:00'));
        await dragTo(fromGrid, at('15:00'));
        expect(times()).toEqual(['Write essay 15:00-16:00']);
        expect(saveWorkTime).toHaveBeenCalledTimes(1);
        await act(async () => finish({}));
        expect(saveWorkTime).toHaveBeenCalledTimes(2);
    });

    it('takes work time off when a block is dragged to the list, with Undo', async () => {
        await pick(fromGrid);
        await hold('list');
        expect(list()).toContain('Write essay');
        (fetchWorkTime as jest.Mock).mockResolvedValue({
            blocks: [],
            busy: [],
        });
        (fetchUnscheduledTasks as jest.Mock).mockResolvedValue([block.task]);
        await letGo('list');
        expect(removeWorkTime).toHaveBeenCalledWith(today, 'essay');
        expect(times()).toEqual([]);
        expect(list()).toContain('Write essay');

        await act(async () => mockUndo.mock.calls[0][1]());
        expect(saveWorkTime).toHaveBeenCalledWith(
            {
                date: today,
                task_uid: 'essay',
                start_minute: 600,
                duration_minutes: 60,
            },
            undefined
        );
    });

    it('stops a longer block at the next one', async () => {
        const next = {
            ...block,
            task_uid: 'lab',
            start_minute: 690,
            task: task('lab', 'Lab'),
        };
        (fetchWorkTime as jest.Mock).mockResolvedValue({
            blocks: [block, next],
            busy: [block, next],
        });
        await dragTo(fromGrid, at('10:15'));
        (saveWorkTime as jest.Mock).mockClear();
        await act(async () => view.onEventResizePreview(work()[0].id, 120));
        expect(times()[0]).toBe('Write essay 10:00-11:30');
        await act(async () => view.onEventResize(work()[0].id, 120));
        expect((saveWorkTime as jest.Mock).mock.calls[0][0]).toMatchObject({
            start_minute: 600,
            duration_minutes: 90,
        });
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
