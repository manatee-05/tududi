import {
    getDefaultHeaders,
    getPostHeadersWithCsrf,
    handleAuthResponse,
} from './authUtils';
import type { FocusScopeParams } from './focus';
import { getApiPath } from '../config/paths';

// Work time is a day plan item with a start time, so a block shown on the
// calendar is the same one the Today planner shows.
export interface WorkSlot {
    date: string;
    task_uid: string;
    start_minute: number;
    duration_minutes: number;
}

export interface CalendarTask {
    uid: string;
    name: string;
    status: number | string;
    priority: number | string | null;
    due_date: string | null;
    estimated_minutes: number | null;
    project: { uid: string; name: string } | null;
}

export interface WorkBlock extends WorkSlot {
    done: boolean;
    task: CalendarTask;
}

export interface WorkTime {
    blocks: WorkBlock[];
    // Every slot taken, including those a scope leaves out of `blocks`.
    busy: WorkSlot[];
}

const get = async (path: string, params: Record<string, string>) => {
    const search = new URLSearchParams(params).toString();
    const response = await fetch(
        getApiPath(`daily-plan/${path}${search ? `?${search}` : ''}`),
        { credentials: 'include', headers: getDefaultHeaders() }
    );
    await handleAuthResponse(response, "Couldn't load work time. Try again.");
    return response.json();
};

const blockPath = (date: string, taskUid: string) =>
    getApiPath(
        `daily-plan/${encodeURIComponent(date)}/work-time/${encodeURIComponent(taskUid)}`
    );

export const fetchWorkTime = async (
    from: string,
    to: string,
    scope: FocusScopeParams = {}
): Promise<WorkTime> => {
    const data = await get('work-time', { from, to, ...scope });
    return { blocks: data.blocks ?? [], busy: data.busy ?? [] };
};

export const fetchUnscheduledTasks = async (
    scope: FocusScopeParams = {}
): Promise<CalendarTask[]> => {
    const data = await get('unscheduled', { ...scope });
    return data.tasks ?? [];
};

export const saveWorkTime = async (
    { date, task_uid, start_minute, duration_minutes }: WorkSlot,
    fromDate?: string
): Promise<WorkSlot> => {
    const response = await fetch(blockPath(date, task_uid), {
        method: 'PUT',
        credentials: 'include',
        headers: await getPostHeadersWithCsrf(),
        body: JSON.stringify({
            start_minute,
            duration_minutes,
            from_date: fromDate,
        }),
    });
    await handleAuthResponse(
        response,
        "Couldn't save the work time. Try again."
    );
    return response.json();
};

export const removeWorkTime = async (
    date: string,
    taskUid: string
): Promise<void> => {
    const response = await fetch(blockPath(date, taskUid), {
        method: 'DELETE',
        credentials: 'include',
        headers: await getPostHeadersWithCsrf(),
    });
    await handleAuthResponse(
        response,
        "Couldn't remove the work time. Try again."
    );
};

const MINUTES_PER_DAY = 24 * 60;

// The first start at or after `start` where the block fits between the ones
// already there, or null when the rest of the day is too full.
export const firstFreeStart = (
    taken: Pick<WorkSlot, 'start_minute' | 'duration_minutes'>[],
    start: number,
    duration: number
): number | null => {
    let candidate = start;
    [...taken]
        .sort((a, b) => a.start_minute - b.start_minute)
        .forEach((slot) => {
            const end = slot.start_minute + slot.duration_minutes;
            if (slot.start_minute < candidate + duration && end > candidate) {
                candidate = end;
            }
        });
    return candidate + duration <= MINUTES_PER_DAY ? candidate : null;
};
