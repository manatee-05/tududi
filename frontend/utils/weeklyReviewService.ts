import { getApiPath } from '../config/paths';
import {
    getDefaultHeaders,
    getPostHeadersWithCsrf,
    handleAuthResponse,
} from './authUtils';

export interface ReviewTask {
    uid: string;
    name: string;
    project: { uid: string; name: string } | null;
}

export interface ReviewProject {
    id: number;
    uid: string;
    name: string;
    area: string | null;
}

export interface WeeklyReview {
    last_reviewed_at: string | null;
    // Finished in the last seven days.
    done_count: number;
    inbox: { count: number; items: { uid: string; title: string }[] };
    stalled: (ReviewProject & { open_tasks: number; days_quiet: number })[];
    waiting: {
        tasks: (ReviewTask & { days: number })[];
        projects: (ReviewProject & { days: number })[];
    };
    balance: {
        uid: string;
        name: string;
        color: string | null;
        done: number;
        open: number;
    }[];
    week: {
        overdue: (ReviewTask & { date: string })[];
        days: {
            date: string;
            tasks: ReviewTask[];
            events: {
                uid: string;
                title: string;
                color: string | null;
                all_day: boolean;
                start_minute: number | null;
            }[];
        }[];
    };
    goals: {
        uid: string;
        title: string;
        area: string | null;
        target_date: string | null;
        is_late: boolean;
        open: number;
        done: number;
    }[];
}

export const fetchWeeklyReview = async (): Promise<WeeklyReview> => {
    const response = await fetch(getApiPath('reports/weekly-review'), {
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(
        response,
        "Couldn't load the weekly review. Try again."
    );
    return response.json();
};

export const finishWeeklyReview = async (): Promise<void> => {
    const response = await fetch(getApiPath('reports/weekly-review/finish'), {
        method: 'POST',
        credentials: 'include',
        headers: await getPostHeadersWithCsrf(),
    });
    await handleAuthResponse(
        response,
        "Couldn't save the weekly review. Try again."
    );
};
