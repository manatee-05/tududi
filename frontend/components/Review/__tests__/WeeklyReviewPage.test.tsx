import React from 'react';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import WeeklyReviewPage from '../WeeklyReviewPage';
import {
    TASK_PANEL_SAVED_EVENT,
    useTaskPanel,
} from '../../../store/taskPanelStore';
import { createTask } from '../../../utils/tasksService';
import {
    fetchWeeklyReview,
    finishWeeklyReview,
} from '../../../utils/weeklyReviewService';

jest.mock('../../../i18n', () => ({
    __esModule: true,
    default: { language: 'en' },
}));
jest.mock('react-i18next', () => {
    const value = {
        t: (key: string, fallback?: string, options?: any) =>
            (typeof fallback === 'string' ? fallback : key).replace(
                /\{\{(\w+)\}\}/g,
                (_m: string, name: string) => String(options?.[name])
            ),
    };
    return { useTranslation: () => value };
});
const mockError = jest.fn();
jest.mock('../../Shared/ToastContext', () => ({
    useToast: () => ({
        showSuccessToast: jest.fn(),
        showErrorToast: mockError,
    }),
}));
jest.mock('../../../utils/tasksService', () => ({ createTask: jest.fn() }));
jest.mock('../../../utils/weeklyReviewService', () => ({
    fetchWeeklyReview: jest.fn(),
    finishWeeklyReview: jest.fn(),
}));

const review = {
    last_reviewed_at: null,
    done_count: 4,
    inbox: { count: 12, items: [{ uid: 'i1', title: 'Call the bank' }] },
    stalled: [
        {
            id: 7,
            uid: 'p1',
            name: 'Garden',
            area: null,
            open_tasks: 0,
            days_quiet: 3,
        },
        {
            id: 8,
            uid: 'p2',
            name: 'Attic',
            area: null,
            open_tasks: 2,
            days_quiet: 20,
        },
    ],
    waiting: {
        tasks: [{ uid: 't1', name: 'Quote', project: null, days: 1 }],
        projects: [],
    },
    balance: [
        { uid: 'a1', name: 'Home', color: null, done: 3, open: 2 },
        { uid: 'a2', name: 'Work', color: null, done: 0, open: 9 },
    ],
    week: {
        overdue: [
            { uid: 't2', name: 'Tax', project: null, date: '2030-01-01' },
        ],
        days: [
            {
                date: '2030-01-02',
                tasks: [],
                events: [
                    {
                        uid: 'e1',
                        title: 'Dentist',
                        color: null,
                        all_day: false,
                        start_minute: 600,
                    },
                ],
            },
            { date: '2030-01-03', tasks: [], events: [] },
        ],
    },
    goals: [
        {
            uid: 'g1',
            title: 'Run a race',
            area: null,
            target_date: null,
            is_late: false,
            open: 0,
            done: 0,
        },
    ],
};

const open = async (step = '') => {
    render(
        <MemoryRouter initialEntries={[`/insights/weekly-review?step=${step}`]}>
            <Routes>
                <Route
                    path="/insights/weekly-review"
                    element={<WeeklyReviewPage />}
                />
                <Route path="/today" element={<p>Today page</p>} />
            </Routes>
        </MemoryRouter>
    );
    await screen.findByText(/Tasks finished in the last seven days: 4/);
};

describe('Weekly review page', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        (fetchWeeklyReview as jest.Mock).mockResolvedValue(review);
        (finishWeeklyReview as jest.Mock).mockResolvedValue(undefined);
        (createTask as jest.Mock).mockResolvedValue({});
    });

    it('walks through every step and finishes', async () => {
        await open();
        expect(screen.getByText('Call the bank')).toBeInTheDocument();
        expect(screen.getByText('11 more')).toBeInTheDocument();
        for (const [next, shown] of [
            ['Stalled Projects', 'Garden'],
            ['Waiting', 'Changed yesterday'],
            ['Areas', '3 done, 2 open'],
            ['Week Ahead', 'Dentist'],
            ['Goals', 'Run a race'],
        ]) {
            fireEvent.click(screen.getByText(`Next: ${next}`));
            expect(screen.getByText(shown)).toBeInTheDocument();
            expect(screen.getByRole('heading', { name: next })).toHaveFocus();
        }
        fireEvent.click(screen.getByText('Finish Review'));
        expect(await screen.findByText('Today page')).toBeInTheDocument();
        expect(finishWeeklyReview).toHaveBeenCalledTimes(1);
    });

    it('opens on the step in the address', async () => {
        await open('week');
        expect(screen.getByText('Tax')).toBeInTheDocument();
        expect(screen.getByText('Free')).toBeInTheDocument();
    });

    it('gives a project without open tasks its next one', async () => {
        await open('stalled');
        expect(screen.getByText('No change for 20 days')).toBeInTheDocument();
        const field = screen.getByLabelText('Next Task for Garden');
        expect(
            screen.queryByLabelText('Next Task for Attic')
        ).not.toBeInTheDocument();
        fireEvent.change(field, { target: { value: ' Buy seeds ' } });
        fireEvent.click(screen.getByText('Add Task'));

        await waitFor(() => expect(fetchWeeklyReview).toHaveBeenCalledTimes(2));
        expect(createTask).toHaveBeenCalledWith({
            name: 'Buy seeds',
            project_id: 7,
            status: 'not_started',
            completed_at: null,
        });
    });

    it('keeps what was typed when the task could not be saved', async () => {
        (createTask as jest.Mock).mockRejectedValue(new Error('no'));
        await open('stalled');
        const field = screen.getByLabelText('Next Task for Garden');
        fireEvent.change(field, { target: { value: 'Buy seeds' } });
        fireEvent.click(screen.getByText('Add Task'));

        await waitFor(() => expect(mockError).toHaveBeenCalled());
        expect(field).toHaveValue('Buy seeds');
    });

    it('opens a task over the page and loads again after it is saved', async () => {
        await open('waiting');
        fireEvent.click(screen.getByText('Quote'));
        expect(useTaskPanel.getState().uid).toBe('t1');
        await act(async () => {
            window.dispatchEvent(new CustomEvent(TASK_PANEL_SAVED_EVENT));
        });
        expect(fetchWeeklyReview).toHaveBeenCalledTimes(2);
    });

    it('can be loaded again after a failure', async () => {
        (fetchWeeklyReview as jest.Mock).mockRejectedValueOnce(new Error('x'));
        render(
            <MemoryRouter>
                <WeeklyReviewPage />
            </MemoryRouter>
        );
        fireEvent.click(await screen.findByText('Try Again'));
        expect(await screen.findByText('Call the bank')).toBeInTheDocument();
    });
});
