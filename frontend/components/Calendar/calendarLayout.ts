import { RefObject, useEffect } from 'react';
import { format } from 'date-fns';
import { fetchDayHours } from '../../utils/dailyPlanService';

export interface CalendarEvent {
    id: string;
    title: string;
    start: Date;
    end: Date;
    type: 'task' | 'event';
    color?: string;
    // No time of day: drawn in the "All day" row, not on the hour grid.
    allDay?: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DAY_START = 8 * 60;

export const isOnDay = (event: CalendarEvent, day: Date) =>
    format(event.start, 'yyyy-MM-dd') === format(day, 'yyyy-MM-dd');

export const isAllDay = (event: CalendarEvent) =>
    !!event.allDay || event.end.getTime() - event.start.getTime() >= DAY_MS;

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
