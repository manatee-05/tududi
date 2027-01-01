import { RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { format } from 'date-fns';
import type { TFunction } from 'i18next';
import { fetchDayHours } from '../../utils/dailyPlanService';
import { parseDateString } from '../../utils/dateUtils';
import { intlLocale } from '../DailyPlan/planUtils';
import type { CalendarTask } from '../../utils/workTimeService';

export interface CalendarEvent {
    id: string;
    title: string;
    start: Date;
    end: Date;
    // 'work' is time set aside for a task; 'task' is when one is due or
    // deferred to.
    type: 'task' | 'event' | 'work';
    color?: string;
    // No time of day: drawn in the "All day" row, not on the hour grid.
    allDay?: boolean;
    done?: boolean;
    // An event of a linked calendar that may be changed from here.
    canEdit?: boolean;
    // A task's defer date, not its due date.
    deferred?: boolean;
    // The task comes back after this one.
    repeats?: boolean;
    // A later turn of a repeating task. It is not a task of its own until
    // the turns before it are done, so it can be opened but not moved or
    // completed.
    repeat?: boolean;
    taskUid?: string;
    // Whether ticking it acts on the right turn of the task. False for turns
    // that come later and for finished turns of a repeating task. Left out
    // for what isn't a task.
    canToggle?: boolean;
    // When the task that has this work time is due.
    dueDate?: string | null;
    // Being dragged, and held where it can't land.
    faded?: boolean;
}

export const DUE_COLOR = '#1f58e6';
export const DEFERRED_COLOR = '#b45309';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DAY_START = 8 * 60;

export const isOnDay = (event: CalendarEvent, day: Date) =>
    format(event.start, 'yyyy-MM-dd') === format(day, 'yyyy-MM-dd');

export const isAllDay = (event: CalendarEvent) =>
    !!event.allDay || event.end.getTime() - event.start.getTime() >= DAY_MS;

export const isDraggable = (event: CalendarEvent) =>
    event.type === 'event' ? !!event.canEdit : !event.repeat;

export type ItemKind = 'work' | 'due' | 'deferred' | 'event';

export const itemKind = (event: CalendarEvent): ItemKind => {
    if (event.type !== 'task') return event.type;
    return event.deferred ? 'deferred' : 'due';
};

// A due date is a moment, so only work time and events have a length to
// change.
export const isResizable = (event: CalendarEvent) =>
    event.type === 'work' || (event.type === 'event' && !!event.canEdit);

// Google's calendar colors run from navy to pale yellow, and white text
// disappears on half of them.
const textOn = (color: string): string => {
    const match = /^#([0-9a-f]{6})$/i.exec(color);
    if (!match) return 'text-white';
    const [r, g, b] = [0, 2, 4].map((at) => {
        const channel = parseInt(match[1].slice(at, at + 2), 16) / 255;
        return channel <= 0.03928
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // Where black and white text have the same contrast.
    return luminance > 0.179 ? 'text-black' : 'text-white';
};

const doneLook = (event: CalendarEvent) =>
    event.done ? 'line-through opacity-60' : '';

// Work time is tinted and due dates are solid. CalendarItemLabel adds an icon,
// so the two never differ by color alone.
export const eventLook = (
    event: CalendarEvent
): { className: string; color?: string } =>
    event.type === 'work'
        ? {
              className: `border border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-500/60 dark:bg-blue-950 dark:text-blue-100 ${doneLook(event)}`,
          }
        : {
              className: `${textOn(event.color || DUE_COLOR)} ${doneLook(event)}`,
              color: event.color || DUE_COLOR,
          };

export const minuteToTime = (minute: number): string =>
    `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

export const timeToMinute = (time: string): number | null => {
    if (!time) return null;
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
};

// A dragged item stands out in the slot it would land in, and fades in its old
// place while it is held where it can't land.
export const dragLook = (event: CalendarEvent, draggingId: string | null) => {
    if (event.id !== draggingId) return '';
    return event.faded
        ? 'opacity-40'
        : 'z-20 shadow-lg ring-2 ring-blue-500 dark:ring-blue-400';
};

// Dragging an item out of the "All day" row must not fold the row away and
// shift the grid under the pointer, so its size holds until the drop.
export const useSteadyAllDayRow = (shown: boolean, dragging: boolean) => {
    const ref = useRef<HTMLDivElement>(null);
    const before = useRef({ shown, height: 0 });
    useLayoutEffect(() => {
        if (dragging) return;
        before.current = { shown, height: ref.current?.offsetHeight ?? 0 };
    });
    return {
        ref,
        shown: shown || (dragging && before.current.shown),
        style: dragging ? { minHeight: before.current.height } : undefined,
    };
};

const shortDate = (day: Date, language?: string) =>
    new Intl.DateTimeFormat(intlLocale(language), {
        month: 'short',
        day: 'numeric',
    }).format(day);

// "Due Jan 8", or nothing for a task without a due date.
export const dueLabel = (
    dueDate: string | null | undefined,
    t: TFunction,
    language?: string
): string => {
    const due = dueDate ? parseDateString(dueDate) : null;
    return due
        ? t('calendar.dueOn', 'Due {{date}}', {
              date: shortDate(due, language),
          })
        : '';
};

// The project and due date of a task, for the line under its name.
export const taskDetails = (
    task: CalendarTask,
    t: TFunction,
    language?: string
): string[] =>
    [task.project?.name ?? '', dueLabel(task.due_date, t, language)].filter(
        Boolean
    );

// Places overlapping events side by side. Every event in a run of overlaps
// gets the same column count, so no two of them can cover each other.
export const overlapColumns = (
    events: CalendarEvent[]
): Map<string, { index: number; count: number }> => {
    const columns = new Map<string, { index: number; count: number }>();
    let run: { id: string; index: number }[] = [];
    let columnEnds: number[] = [];
    let runEnd = -Infinity;

    const closeRun = () => {
        run.forEach(({ id, index }) =>
            columns.set(id, { index, count: columnEnds.length })
        );
        run = [];
        columnEnds = [];
    };

    [...events]
        .sort((a, b) => a.start.getTime() - b.start.getTime())
        .forEach((event) => {
            const start = event.start.getTime();
            const end = event.end.getTime();
            if (start >= runEnd) {
                closeRun();
                runEnd = -Infinity;
            }
            const free = columnEnds.findIndex(
                (columnEnd) => columnEnd <= start
            );
            const index = free === -1 ? columnEnds.length : free;
            columnEnds[index] = end;
            run.push({ id: event.id, index });
            runEnd = Math.max(runEnd, end);
        });
    closeRun();

    return columns;
};

// Opens the hour grid at the start of the user's day (Profile > Planning)
// instead of midnight.
export const useScrollToDayStart = (
    gridRef: RefObject<HTMLElement>,
    hourHeight: number
) => {
    useEffect(() => {
        let cancelled = false;
        const scrollTo = (minute: number) => {
            if (!cancelled && gridRef.current) {
                gridRef.current.scrollTop = (minute / 60) * hourHeight;
            }
        };
        fetchDayHours()
            .then((hours) => scrollTo(hours.start))
            .catch(() => scrollTo(DEFAULT_DAY_START));
        return () => {
            cancelled = true;
        };
    }, [gridRef, hourHeight]);
};
