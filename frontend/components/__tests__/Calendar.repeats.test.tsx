import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { addDays, format, startOfMonth } from 'date-fns';
import { MemoryRouter } from 'react-router-dom';
import Calendar from '../Calendar';
import CalendarMonthView from '../Calendar/CalendarMonthView';
import { CalendarEvent, isDraggable } from '../Calendar/calendarLayout';
import {
    fetchTaskRepeats,
    toggleTaskCompletion,
    updateTask,
} from '../../utils/tasksService';
import {
    fetchUnscheduledTasks,
    fetchWorkTime,
} from '../../utils/workTimeService';

jest.mock('react-i18next', () => {
    const value = {
        t: (key: string, fallback?: string, values?: Record<string, string>) =>
            (fallback ?? key).replace(
                /{{(\w+)}}/g,
                (_match, name) => values?.[name] ?? ''
            ),
        i18n: { language: 'en' },
    };
    return { useTranslation: () => value };
});
jest.mock('../../i18n', () => ({ __esModule: true, default: {} }));
const mockUndo = jest.fn();
jest.mock('../Shared/ToastContext', () => ({
    useToast: () => ({ showErrorToast: jest.fn(), showUndoToast: mockUndo }),
}));
jest.mock('../../utils/tasksService', () => ({
    fetchTaskRepeats: jest.fn(),
    toggleTaskCompletion: jest.fn().mockResolvedValue({}),
    updateTask: jest.fn().mockResolvedValue({}),
}));
jest.mock('../../utils/areasService', () => ({
    fetchAreas: jest.fn().mockResolvedValue([]),
}));
jest.mock('../../utils/calendarFeedsService', () => ({
    fetchCalendarFeeds: jest.fn().mockResolvedValue([]),
    fetchCalendarEventsRange: jest
        .fn()
        .mockResolvedValue({ events: [], errors: [] }),
}));
jest.mock('../../utils/workTimeService', () => ({
    ...jest.requireActual('../../utils/workTimeService'),
    fetchWorkTime: jest.fn(),
    fetchUnscheduledTasks: jest.fn(),
}));
jest.mock('../../utils/profileService', () => ({
    getFirstDayOfWeek: jest.fn().mockResolvedValue(1),
    getLocaleFirstDayOfWeek: jest.fn().mockReturnValue(1),
}));
jest.mock('../CalendarFeeds/CalendarFeedsManager', () => () => null);

const first = startOfMonth(new Date());
const day = (offset: number) => format(addDays(first, offset), 'yyyy-MM-dd');

const task = {
    id: 5,
    uid: 'plants',
    name: 'Water plants',
    status: 'not_started',
    due_date: day(1),
    due_time: null,
    recurrence_type: 'weekly',
};

describe('Repeats and work time on the calendar', () => {
    beforeEach(async () => {
        jest.clearAllMocks();
        (fetchTaskRepeats as jest.Mock).mockResolvedValue([
            { task_uid: 'plants', dates: [day(8), day(15), day(22)] },
        ]);
        (fetchWorkTime as jest.Mock).mockResolvedValue({
            blocks: [
                {
                    date: day(3),
                    task_uid: 'plants',
                    start_minute: 600,
                    duration_minutes: 60,
                    done: false,
                    task: { ...task, project: null },
                },
            ],
            busy: [],
        });
        (fetchUnscheduledTasks as jest.Mock).mockResolvedValue([]);
        global.fetch = jest.fn().mockImplementation(async (url: string) => ({
            ok: true,
            json: async () => (url.includes('tasks?') ? { tasks: [task] } : []),
        })) as unknown as typeof fetch;
        await act(async () => {
            render(
                <MemoryRouter>
                    <Calendar />
                </MemoryRouter>
            );
        });
    });

    it('shows the task, every repeat and its work time in the month', () => {
        expect(screen.getAllByTitle(/Water plants, Due, Repeats/)).toHaveLength(
            4
        );
        expect(screen.getAllByTitle(/Water plants, .*Work time/)).toHaveLength(
            1
        );
        expect(screen.getAllByText('Due:')).toHaveLength(4);
        expect(screen.getAllByText('Work time:')).toHaveLength(1);
    });

    it('opens a later repeat with its own day and says what it is', () => {
        const note = /This is a later repeat/;
        const items = screen.getAllByTitle(/Water plants, Due/);

        fireEvent.click(items[0]);
        expect(screen.queryByText(note)).not.toBeInTheDocument();
        expect(screen.getByText(/^Work time on/)).toBeInTheDocument();

        fireEvent.click(items[2]);
        expect(screen.getByText(note)).toBeInTheDocument();
        expect(
            screen.getByText(
                new RegExp(`^Due .*\\b${addDays(first, 15).getDate()}\\b`)
            )
        ).toBeInTheDocument();
    });

    it('completes only the task itself in the agenda, then asks again', async () => {
        jest.useFakeTimers().setSystemTime(first);
        fireEvent.click(screen.getByText('calendar.today'));
        fireEvent.click(screen.getByText('Agenda'));
        jest.useRealTimers();

        // Two turns and the work time after the first one.
        expect(screen.getAllByText('Due, Repeats')).toHaveLength(2);
        const boxes = screen.getAllByRole('checkbox', {
            name: 'Complete Water plants',
        });
        expect(boxes).toHaveLength(3);
        // Only the turn the task is due on now can be ticked.
        const box = boxes[0];
        expect(boxes[1]).toHaveAttribute('aria-disabled', 'true');
        expect(boxes[2]).toHaveAttribute('aria-disabled', 'true');
        fireEvent.click(boxes[2]);
        expect(toggleTaskCompletion).not.toHaveBeenCalled();
        const asked = (fetchTaskRepeats as jest.Mock).mock.calls.length;
        await act(async () => {
            fireEvent.click(box);
        });
        expect(toggleTaskCompletion).toHaveBeenCalledTimes(1);
        expect(mockUndo).toHaveBeenCalledWith(
            'Completed "Water plants"',
            expect.any(Function)
        );
        // Undo puts the repeating task back on the date it was due.
        await act(async () => mockUndo.mock.calls[0][1]());
        expect(updateTask).toHaveBeenCalledWith('plants', {
            status: 'not_started',
            completed_at: null,
            due_date: day(1),
            due_time: null,
        });
        expect((fetchTaskRepeats as jest.Mock).mock.calls.length).toBe(
            asked + 2
        );
    });
});

describe('Checkboxes on calendar items', () => {
    const item: CalendarEvent = {
        id: 'task-5',
        title: 'Hand in essay',
        start: new Date(2030, 0, 8),
        end: new Date(2030, 0, 9),
        allDay: true,
        type: 'task',
        canToggle: true,
    };

    it('completes without opening or grabbing the item, and skips events', () => {
        const onComplete = jest.fn();
        const onEventClick = jest.fn();
        const grabbed = jest.fn();
        render(
            <div onPointerDown={grabbed} onMouseDown={grabbed}>
                <CalendarMonthView
                    currentDate={item.start}
                    events={[
                        item,
                        {
                            ...item,
                            id: 'feed-1',
                            title: 'Holiday',
                            type: 'event',
                            canToggle: undefined,
                        },
                    ]}
                    onEventClick={onEventClick}
                    onComplete={onComplete}
                />
            </div>
        );
        const box = screen.getByRole('checkbox');
        fireEvent.pointerDown(box);
        fireEvent.mouseDown(box);
        fireEvent.click(box);
        expect(onComplete).toHaveBeenCalledWith(item);
        expect(onEventClick).not.toHaveBeenCalled();
        expect(grabbed).not.toHaveBeenCalled();
    });
});

describe('CalendarMonthView with a full day', () => {
    const at = (hour: number) => new Date(2030, 0, 8, hour);
    const item = (
        id: string,
        type: CalendarEvent['type'],
        hour: number,
        extra = {}
    ): CalendarEvent => ({
        id,
        title: id,
        start: at(hour),
        end: at(hour + 1),
        type,
        ...extra,
    });

    it('keeps due dates in sight and opens the day for the rest', () => {
        const onShowDay = jest.fn();
        render(
            <CalendarMonthView
                currentDate={at(0)}
                events={[
                    item('Lecture', 'event', 8),
                    item('Read', 'work', 9),
                    item('Write', 'work', 10),
                    item('Hand in', 'task', 17),
                ]}
                onShowDay={onShowDay}
            />
        );
        expect(screen.getByText('Hand in')).toBeInTheDocument();
        expect(screen.queryByText('Write')).not.toBeInTheDocument();
        fireEvent.click(screen.getByText('+1'));
        expect(format(onShowDay.mock.calls[0][0], 'yyyy-MM-dd')).toBe(
            '2030-01-08'
        );
    });
});

it('does not let a later repeat be dragged', () => {
    const due = {
        id: 'task-5',
        title: 'Water plants',
        start: first,
        end: first,
        type: 'task' as const,
    };
    expect(isDraggable(due)).toBe(true);
    expect(isDraggable({ ...due, repeat: true })).toBe(false);
});
