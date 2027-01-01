import type { TFunction } from 'i18next';
import { Task } from '../entities/Task';
import { formatDayAndTime } from './dateUtils';
import { formatTokenName } from './inboxTokens';
import { datePhrases } from './inboxDates';
import {
    analyzeInboxText,
    InboxAnalysis,
    InboxRecurrence,
} from './inboxService';

export interface TokenResolved {
    name: string;
    tags: string[];
    projectId: number | null;
    areaId: number | null;
    dueDate: string | null;
    dueTime: string | null;
    recurrence: InboxRecurrence | null;
    assigneeUid: string | null;
    // A +project or ~area that does not exist, which stays in the name
    unknown: string;
    // The words that were read as the date, time or repeat
    datePhrases: string[];
}

interface DateOptions {
    // The name before this edit. A date already in it was left there on
    // purpose ("Plan Sunday dinner"), so it is not read again.
    previousName?: string;
    ignorePhrases?: string[];
    // False for tasks that cannot repeat: "every monday" stays in the name
    allowRecurrence?: boolean;
    parseDates?: boolean;
}

interface NamedRef {
    id?: number;
    uid?: string;
    name?: string;
}

// Subtasks and the single occurrences of a repeating task have no repeat of
// their own.
export const canRepeat = (task: Partial<Task>): boolean =>
    !task.parent_task_id && !task.recurring_parent_id;

const MAX_IGNORED = 10;

const analyzeTaskText = async (
    text: string,
    {
        previousName = '',
        ignorePhrases = [],
        allowRecurrence = true,
        parseDates = true,
    }: DateOptions
): Promise<InboxAnalysis | null> => {
    const ignored = [...ignorePhrases];
    const before = previousName.toLowerCase();
    for (;;) {
        const analysis = await analyzeInboxText(text, {
            parseDates,
            ignoreDatePhrases: ignored,
        });
        const unwanted = datePhrases(analysis).filter(
            (phrase) =>
                before.includes(phrase.toLowerCase()) ||
                (!allowRecurrence && !!analysis?.parsed_recurrence)
        );
        if (unwanted.length === 0 || ignored.length >= MAX_IGNORED) {
            return analysis;
        }
        ignored.push(...unwanted);
    }
};

const joinName = (name: string | undefined, unknown: string): string =>
    [name?.trim(), unknown].filter(Boolean).join(' ');

// Reads the #tags, +project, ~area and date typed into a task name the way
// quick capture does. Returns null when the text cannot be analyzed, so the
// caller keeps the name as typed.
export const resolveTaskTokens = async (
    text: string,
    projects: NamedRef[],
    areas: NamedRef[],
    currentTags: string[] = [],
    dateOptions: DateOptions = {}
): Promise<TokenResolved | null> => {
    let analysis;
    try {
        analysis = await analyzeTaskText(text, dateOptions);
    } catch {
        return null;
    }
    if (!analysis) return null;

    const known = new Set(currentTags.map((name) => name.toLowerCase()));
    const tags = [
        ...currentTags,
        ...(analysis.parsed_tags ?? []).filter((name) => {
            const key = name.toLowerCase();
            if (known.has(key)) return false;
            known.add(key);
            return true;
        }),
    ];
    const projectName = analysis.parsed_projects?.[0]?.toLowerCase();
    const project = projectName
        ? projects.find((p) => p.name?.toLowerCase() === projectName)
        : undefined;
    const areaUid = analysis.parsed_area?.uid;
    const area = areaUid ? areas.find((a) => a.uid === areaUid) : undefined;

    const unknown = [
        projectName && !project
            ? `+${formatTokenName(analysis.parsed_projects[0])}`
            : '',
        analysis.parsed_area && !area
            ? `~${formatTokenName(analysis.parsed_area.name)}`
            : '',
    ]
        .filter(Boolean)
        .join(' ');

    return {
        name: joinName(analysis.cleaned_content, unknown) || text,
        unknown,
        assigneeUid: analysis.parsed_assignee?.uid ?? null,
        tags,
        projectId: project?.id ?? null,
        areaId: area?.id ?? null,
        dueDate: analysis.parsed_due_date
            ? String(analysis.parsed_due_date).split('T')[0]
            : null,
        dueTime: analysis.parsed_due_time ?? null,
        recurrence: analysis.parsed_recurrence ?? null,
        datePhrases: datePhrases(analysis),
    };
};

type DetectedDates = Pick<
    TokenResolved,
    'dueDate' | 'dueTime' | 'recurrence' | 'datePhrases'
>;

// Every pattern field is sent, so nothing is left over from an older repeat.
const recurrenceFields = (recurrence: InboxRecurrence) => ({
    recurrence_interval: 1,
    recurrence_weekday: null,
    recurrence_weekdays: null,
    recurrence_month_day: null,
    recurrence_week_of_month: null,
    ...recurrence,
});

const dateChanges = (dates: DetectedDates): Record<string, unknown> =>
    dates.dueDate
        ? {
              due_date: dates.dueDate,
              due_time: dates.dueTime,
              ...(dates.recurrence ? recurrenceFields(dates.recurrence) : {}),
          }
        : {};

// Puts the due date and repeat back to what `task` had.
const dateReset = (
    dates: DetectedDates,
    task: Partial<Task> = {}
): Partial<Task> =>
    ({
        due_date: task.due_date ? String(task.due_date).split('T')[0] : null,
        due_time: task.due_has_time ? (task.due_time ?? null) : null,
        ...(dates.recurrence
            ? {
                  recurrence_type: task.recurrence_type || 'none',
                  recurrence_interval: task.recurrence_interval || 1,
                  recurrence_weekday: task.recurrence_weekday ?? null,
                  recurrence_weekdays: task.recurrence_weekdays ?? null,
                  recurrence_month_day: task.recurrence_month_day ?? null,
                  recurrence_week_of_month:
                      task.recurrence_week_of_month ?? null,
              }
            : {}),
    }) as unknown as Partial<Task>;

// The name with its date words but without the #tags and other tokens, which
// stay where they went.
export const nameWithDates = async (
    text: string,
    { unknown }: Pick<TokenResolved, 'unknown'>
): Promise<string> => {
    try {
        const plain = await analyzeInboxText(text, { parseDates: false });
        return joinName(plain?.cleaned_content, unknown) || text;
    } catch {
        return text;
    }
};

export const undoDates = async (
    text: string,
    resolved: TokenResolved,
    task: Partial<Task>
): Promise<Partial<Task>> => ({
    name: await nameWithDates(text, resolved),
    ...dateReset(resolved, task),
});

// What the toast says after words in a name became a due date.
export const detectedDatesMessage = (
    dates: DetectedDates,
    t: TFunction
): string => {
    const when = formatDayAndTime(dates.dueDate ?? '', dates.dueTime);
    return dates.recurrence
        ? t('task.repeatSetFromName', 'Repeats from {{when}}', { when })
        : t('task.dueSetFromName', 'Due {{when}}', { when });
};

// The PATCH body for a name that held tokens: the cleaned name plus whatever
// the tokens set. Tags are sent only when the tokens added some.
export const tokenChanges = (
    title: string,
    resolved: TokenResolved | null,
    currentTags: string[]
): { changes: Record<string, unknown>; newTags: string[] } => {
    const changes: Record<string, unknown> = {
        name: resolved?.name ?? title,
    };
    let newTags: string[] = [];
    if (resolved) {
        if (resolved.tags.length !== currentTags.length) {
            changes.tags = resolved.tags.map((name) => ({ name }));
            newTags = resolved.tags.filter(
                (name) => !currentTags.includes(name)
            );
        }
        if (resolved.projectId !== null)
            changes.project_id = resolved.projectId;
        if (resolved.areaId !== null) changes.area_id = resolved.areaId;
        if (resolved.assigneeUid) changes.assigned_to = resolved.assigneeUid;
        Object.assign(changes, dateChanges(resolved));
    }
    return { changes, newTags };
};
