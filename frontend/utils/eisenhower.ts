import { Task } from '../entities/Task';
import { convertToUserTimezone, toLocalDateString } from './dateUtils';

export const QUADRANT_KEYS = [
    'do_now',
    'schedule',
    'delegate',
    'eliminate',
] as const;
export type QuadrantKey = (typeof QUADRANT_KEYS)[number];

// Saved per user in ui_settings.eisenhower. A category without a name shows
// the translated default.
export interface EisenhowerSettings {
    quadrants: Partial<Record<QuadrantKey, { name?: string; color?: string }>>;
    urgent: { tags: string[]; due_within_days: number | null };
    important: { tags: string[]; min_priority: number | null };
}

export const DEFAULT_EISENHOWER: EisenhowerSettings = {
    quadrants: {},
    urgent: { tags: ['urgent'], due_within_days: null },
    important: { tags: [], min_priority: 1 },
};

export const DEFAULT_QUADRANT_COLORS: Record<QuadrantKey, string> = {
    do_now: '#b91c1c',
    schedule: '#1d4ed8',
    delegate: '#ca8a04',
    eliminate: '#374151',
};

const AXES: Record<QuadrantKey, { important: boolean; urgent: boolean }> = {
    do_now: { important: true, urgent: true },
    schedule: { important: true, urgent: false },
    delegate: { important: false, urgent: true },
    eliminate: { important: false, urgent: false },
};

type MatrixTask = Pick<Task, 'priority' | 'tags' | 'due_date'>;

const PRIORITIES = ['low', 'medium', 'high'];

const priorityOf = (task: MatrixTask): number | null => {
    if (typeof task.priority === 'number') return task.priority;
    const index = PRIORITIES.indexOf(task.priority ?? '');
    return index === -1 ? null : index;
};

const lower = (name: string) => name.trim().toLowerCase();

const hasAnyTag = (task: MatrixTask, names: string[]): boolean => {
    const wanted = names.map(lower);
    return (task.tags ?? []).some((tag) => wanted.includes(lower(tag.name)));
};

const todayInUserTimezone = () =>
    toLocalDateString(convertToUserTimezone(new Date()));

const addDays = (day: string, days: number): string => {
    const [y, m, d] = day.split('-').map(Number);
    return toLocalDateString(new Date(y, m - 1, d + days));
};

const isDueSoon = (
    task: MatrixTask,
    settings: EisenhowerSettings,
    today: string
): boolean => {
    const days = settings.urgent.due_within_days;
    if (days === null || !task.due_date) return false;
    return task.due_date.split('T')[0] <= addDays(today, days);
};

const hasPriority = (task: MatrixTask, settings: EisenhowerSettings) => {
    const min = settings.important.min_priority;
    const priority = priorityOf(task);
    return min !== null && priority !== null && priority >= min;
};

export const quadrantOf = (
    task: MatrixTask,
    settings: EisenhowerSettings,
    today = todayInUserTimezone()
): QuadrantKey => {
    const urgent =
        hasAnyTag(task, settings.urgent.tags) ||
        isDueSoon(task, settings, today);
    const important =
        hasAnyTag(task, settings.important.tags) || hasPriority(task, settings);
    if (important) return urgent ? 'do_now' : 'schedule';
    return urgent ? 'delegate' : 'eliminate';
};

export type PlacementResult =
    | { changes: Partial<Task>; blockedBy?: undefined }
    // Only a different due date would put the task there, and dates are left
    // for the person to change.
    | { changes?: undefined; blockedBy: 'due_soon' | 'due_later' };

// The smallest edit that makes a task belong in a category.
export const changesForQuadrant = (
    task: MatrixTask,
    target: QuadrantKey,
    settings: EisenhowerSettings,
    today = todayInUserTimezone()
): PlacementResult => {
    const want = AXES[target];
    const now = AXES[quadrantOf(task, settings, today)];
    const changes: Partial<Task> = {};
    let tags = task.tags ?? [];
    const drop = (names: string[]) => {
        const unwanted = names.map(lower);
        tags = tags.filter((tag) => !unwanted.includes(lower(tag.name)));
    };

    if (want.urgent && !now.urgent) {
        if (settings.urgent.tags.length > 0) {
            tags = [...tags, { name: settings.urgent.tags[0] }];
        } else if (task.due_date) {
            return { blockedBy: 'due_later' };
        } else {
            changes.due_date = addDays(
                today,
                settings.urgent.due_within_days ?? 0
            );
        }
    } else if (!want.urgent && now.urgent) {
        if (isDueSoon(task, settings, today)) return { blockedBy: 'due_soon' };
        drop(settings.urgent.tags);
    }

    const min = settings.important.min_priority;
    if (want.important && !now.important) {
        if (min !== null) changes.priority = min;
        else tags = [...tags, { name: settings.important.tags[0] }];
    } else if (!want.important && now.important) {
        drop(settings.important.tags);
        if (hasPriority(task, settings)) {
            changes.priority = min ? min - 1 : null;
        }
    }

    if (tags !== task.tags && (tags.length > 0 || task.tags?.length)) {
        changes.tags = tags;
    }
    return { changes };
};
