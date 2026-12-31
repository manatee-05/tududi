import { Task } from '../entities/Task';
import type { FocusScopeParams } from './focus';
import {
    handleAuthResponse,
    getDefaultHeaders,
    getPostHeadersWithCsrf,
} from './authUtils';
import { getApiPath } from '../config/paths';

export interface DailyPlanItem {
    task_uid: string;
    position: number;
    start_minute: number | null;
    duration_minutes: number;
    task: Task;
    // A recurring task whose occurrence for this day is done; the task
    // itself has moved on to its next due date.
    occurrence_done?: boolean;
    // Only sent when the plan was asked for with a Focus scope: false for
    // an item outside it (the item stays, the page dims it).
    in_focus?: boolean;
}

export interface DailyPlan {
    uid: string;
    date: string;
    started_at: string | null;
    items: DailyPlanItem[];
}

// Minutes after local midnight, in the user's timezone
export interface DayHours {
    start: number;
    end: number;
}

export interface DailyPlanResponse {
    date: string;
    day_hours?: DayHours;
    plan: DailyPlan | null;
}

export interface InboxCandidate {
    uid: string;
    title: string | null;
    content: string;
    created_at: string;
}

export interface PlanCandidates {
    in_progress: Task[];
    overdue: Task[];
    due_today: Task[];
    suggested: Task[];
    inbox: InboxCandidate[];
    inbox_count: number;
    // Task uids in the user's ranking order (Profile > Planning).
    ranked?: string[];
    // How many tasks qualify as suggested in all; `suggested` holds the
    // first ones up to the Planning setting or the limit asked for.
    suggested_total?: number;
}

export type RankingGroup =
    'overdue' | 'due_today' | 'in_progress' | 'suggested';
export type RankingBucket = `${RankingGroup}:${'project' | 'none'}`;

export interface PlanRanking {
    order: RankingBucket[];
    default_order: RankingBucket[];
}

export type ProjectStatusKey =
    | 'not_started'
    | 'planned'
    | 'in_progress'
    | 'waiting'
    | 'done'
    | 'cancelled';
export type SuggestionTieBreak = 'recently_touched' | 'newest' | 'oldest';

// Which tasks count as "Everything else" (Profile > Planning).
export interface SuggestionSettings {
    projectStatuses: ProjectStatusKey[];
    includeNoProject: boolean;
    excludedProjectIds: number[];
    tieBreak: SuggestionTieBreak;
    staleAfterDays: number | null;
    horizonDays: number;
    maxSuggestions: number;
}

export interface SuggestionSettingsResponse {
    settings: SuggestionSettings;
    defaults: SuggestionSettings;
    options: {
        projectStatuses: ProjectStatusKey[];
        tieBreak: SuggestionTieBreak[];
        staleAfterDays: (number | null)[];
        horizonDays: number[];
        maxSuggestions: number[];
    };
}

export interface PlanItemInput {
    task_uid: string;
    start_minute: number | null;
    duration_minutes: number;
}

const withQuery = (
    path: string,
    params: Record<string, string | undefined>
) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value) search.set(key, value);
    });
    const query = search.toString();
    return query ? `${path}?${query}` : path;
};

// `scope` is the Focus scope (see utils/focus.ts); the plan keeps all its
// items and marks the ones outside it.
export const fetchDailyPlan = async (
    date?: string,
    scope: FocusScopeParams = {}
): Promise<DailyPlanResponse> => {
    const response = await fetch(
        getApiPath(withQuery('daily-plan', { date, ...scope })),
        {
            credentials: 'include',
            headers: getDefaultHeaders(),
            cache: 'no-store',
        }
    );
    await handleAuthResponse(
        response,
        "Couldn't load the day plan. Try again."
    );
    return response.json();
};

// `suggestedLimit` asks for more suggestions than the Planning setting
// sends at first; the planner raises it page by page from "Show more".
export const fetchPlanCandidates = async (
    suggestedLimit?: number | null,
    scope: FocusScopeParams = {}
): Promise<PlanCandidates> => {
    const response = await fetch(
        getApiPath(
            withQuery('daily-plan/candidates', {
                suggested_limit: suggestedLimit
                    ? String(suggestedLimit)
                    : undefined,
                ...scope,
            })
        ),
        {
            credentials: 'include',
            headers: getDefaultHeaders(),
            cache: 'no-store',
        }
    );
    await handleAuthResponse(
        response,
        "Couldn't load tasks to plan. Try again."
    );
    return response.json();
};

export const fetchPlanRanking = async (): Promise<PlanRanking> => {
    const response = await fetch(getApiPath('daily-plan/ranking'), {
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(
        response,
        "Couldn't load the planning order. Try again."
    );
    return response.json();
};

export const savePlanRanking = async (
    order: RankingBucket[]
): Promise<PlanRanking> => {
    const response = await fetch(getApiPath('daily-plan/ranking'), {
        method: 'PUT',
        credentials: 'include',
        headers: await getPostHeadersWithCsrf(),
        body: JSON.stringify({ order }),
    });
    await handleAuthResponse(
        response,
        "Couldn't save the planning order. Try again."
    );
    return response.json();
};

export const fetchSuggestionSettings =
    async (): Promise<SuggestionSettingsResponse> => {
        const response = await fetch(getApiPath('daily-plan/suggestions'), {
            credentials: 'include',
            headers: getDefaultHeaders(),
        });
        await handleAuthResponse(
            response,
            "Couldn't load your suggestion settings. Try again."
        );
        return response.json();
    };

export const saveSuggestionSettings = async (
    settings: Partial<SuggestionSettings>
): Promise<SuggestionSettingsResponse> => {
    const response = await fetch(getApiPath('daily-plan/suggestions'), {
        method: 'PUT',
        credentials: 'include',
        headers: await getPostHeadersWithCsrf(),
        body: JSON.stringify(settings),
    });
    await handleAuthResponse(
        response,
        "Couldn't save your suggestion settings. Try again."
    );
    return response.json();
};

export const fetchDayHours = async (): Promise<DayHours> => {
    const response = await fetch(getApiPath('daily-plan/hours'), {
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(
        response,
        "Couldn't load your day hours. Try again."
    );
    return response.json();
};

export const saveDayHours = async (hours: DayHours): Promise<DayHours> => {
    const response = await fetch(getApiPath('daily-plan/hours'), {
        method: 'PUT',
        credentials: 'include',
        headers: await getPostHeadersWithCsrf(),
        body: JSON.stringify(hours),
    });
    await handleAuthResponse(
        response,
        "Couldn't save your day hours. Try again."
    );
    return response.json();
};

export const saveDailyPlanItems = async (
    date: string,
    items: PlanItemInput[]
): Promise<DailyPlanResponse> => {
    const response = await fetch(
        getApiPath(`daily-plan/${encodeURIComponent(date)}`),
        {
            method: 'PUT',
            credentials: 'include',
            headers: await getPostHeadersWithCsrf(),
            body: JSON.stringify({ items }),
        }
    );
    await handleAuthResponse(
        response,
        "Couldn't save the day plan. Try again."
    );
    return response.json();
};

export const toPlanItemInputs = (items: DailyPlanItem[]): PlanItemInput[] =>
    items.map((item) => ({
        task_uid: item.task_uid,
        start_minute: item.start_minute,
        duration_minutes: item.duration_minutes,
    }));
