import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import TodayPage from '../TodayPage';
import DurationChips from '../DurationChips';
import {
    fetchDailyPlan,
    fetchPlanCandidates,
    saveDailyPlanItems,
} from '../../../utils/dailyPlanService';
import {
    fetchCalendarEvents,
    fetchCalendarStatus,
} from '../../../utils/calendarFeedsService';

// A stable t, like i18next's: the page reloads when t changes.
jest.mock('react-i18next', () => {
    const t = (
        _key: string,
        fallback: string | Record<string, unknown>,
        values?: Record<string, unknown>
    ) => {
        const options = typeof fallback === 'object' ? fallback : values;
        const text =
            typeof fallback === 'string'
                ? fallback
                : String(fallback?.defaultValue ?? _key);
        return text.replace(/{{(\w+)}}/g, (_m, name) =>
            String(options?.[name] ?? '')
        );
    };
    const i18n = { language: 'en' };
    return { useTranslation: () => ({ t, i18n }) };
});

jest.mock('react-router-dom', () => ({
    Link: ({ children, to, ...rest }: any) => (
        <a href={to} {...rest}>
            {children}
        </a>
    ),
}));

jest.mock('../../Task/TaskRow', () => ({
    __esModule: true,
    default: ({ task, onTaskUpdate, onTaskCompletionToggle }: any) => (
        <div data-testid="task-row">
            {task.name}
            <button
                data-testid={`complete-${task.uid}`}
                onClick={() =>
                    onTaskCompletionToggle({
                        ...task,
                        status: 0,
                        due_date: '2026-10-01',
                    })
                }
            />
            <button
                data-testid={`move-${task.uid}`}
                onClick={() =>
                    onTaskUpdate({ ...task, due_date: '2026-10-01' })
                }
            />
        </div>
    ),
}));

let mockCalendarEnabled = true;
let mockHabits: any[] = [];
const mockLogCompletion = jest.fn();
const mockLoadHabits = jest.fn();
jest.mock('../../../store/useStore', () => ({
    useStore: (selector: any) =>
        selector({
            projectsStore: { projects: [] },
            habitsStore: {
                habits: mockHabits,
                loadHabits: mockLoadHabits,
                logCompletion: mockLogCompletion,
            },
            userSettingsStore: {
                aiAssistantEnabled: false,
                calendarEnabled: mockCalendarEnabled,
                habitsEnabled: true,
            },
        }),
}));

const mockShowUndoToast = jest.fn();
jest.mock('../../Shared/ToastContext', () => ({
    useToast: () => ({
        showErrorToast: jest.fn(),
        showSuccessToast: jest.fn(),
        showUndoToast: mockShowUndoToast,
    }),
}));

jest.mock('../../../utils/dateUtils', () => ({
    getUserTimezone: () => 'UTC',
}));

jest.mock('../../../utils/tasksService', () => ({
    deleteTask: jest.fn(),
    fetchTaskByUid: jest.fn(),
}));

jest.mock('../../../utils/dailyPlanService', () => ({
    ...jest.requireActual('../../../utils/dailyPlanService'),
    fetchDailyPlan: jest.fn(),
    fetchPlanCandidates: jest.fn(),
    saveDailyPlanItems: jest.fn(),
}));

jest.mock('../../../utils/calendarFeedsService', () => ({
    fetchCalendarStatus: jest.fn(),
    fetchCalendarEvents: jest.fn(),
}));

const candidates = {
    in_progress: [],
    overdue: [{ uid: 'o1', name: 'Renew insurance', status: 0 }],
    due_today: [],
    suggested: [],
    inbox: [],
    inbox_count: 4,
};

describe('TodayPage', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockCalendarEnabled = true;
        mockHabits = [];
        (fetchPlanCandidates as jest.Mock).mockResolvedValue(candidates);
        (fetchCalendarStatus as jest.Mock).mockResolvedValue({
            connected: false,
            shown: false,
        });
        (fetchCalendarEvents as jest.Mock).mockResolvedValue({
            events: [],
            errors: [],
        });
    });

    const planWith = (items: any[]) => ({
        date: '2026-09-24',
        plan: {
            uid: 'p',
            date: '2026-09-24',
            started_at: null,
            items: items.map((item, position) => ({
                position,
                start_minute: null,
                duration_minutes: 30,
                ...item,
            })),
        },
    });

    it('shows the figures and the lists without asking for a plan', async () => {
        (fetchDailyPlan as jest.Mock).mockResolvedValue({
            date: '2026-09-24',
            plan: null,
        });
        (fetchPlanCandidates as jest.Mock).mockResolvedValue({
            ...candidates,
            due_today: [{ uid: 'd1', name: 'Pay rent', status: 0 }],
            ranked: ['d1', 'o1'],
        });

        render(<TodayPage />);

        expect(await screen.findByTestId('today-overdue')).toHaveTextContent(
            'Renew insurance'
        );
        expect(screen.getByTestId('today-figures')).toHaveTextContent('4');
        // The lists follow the order set in Profile > Planning.
        expect(
            screen
                .getByTestId('today-due')
                .compareDocumentPosition(screen.getByTestId('today-overdue'))
        ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        expect(screen.queryByTestId('today-schedule')).not.toBeInTheDocument();
        expect(screen.queryByText(/plan/i)).not.toBeInTheDocument();
    });

    it('says so when nothing is due', async () => {
        (fetchDailyPlan as jest.Mock).mockResolvedValue({
            date: '2026-09-24',
            plan: null,
        });
        (fetchPlanCandidates as jest.Mock).mockResolvedValue({
            ...candidates,
            overdue: [],
        });

        render(<TodayPage />);

        expect(await screen.findByTestId('today-empty')).toBeInTheDocument();
    });

    it('offers to load again when loading fails', async () => {
        (fetchDailyPlan as jest.Mock)
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValue({ date: '2026-09-24', plan: null });

        render(<TodayPage />);

        fireEvent.click(await screen.findByText('Try Again'));
        expect(await screen.findByTestId('today-overdue')).toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('shows saved work time in the schedule and the rest under For Today', async () => {
        jest.useFakeTimers({ doNotFake: ['setTimeout', 'setInterval'] });
        jest.setSystemTime(new Date('2026-09-24T12:00:00Z'));
        (fetchDailyPlan as jest.Mock).mockResolvedValue(
            planWith([
                {
                    task_uid: 'later',
                    start_minute: 900,
                    task: { uid: 'later', name: 'Not yet', status: 0 },
                },
                {
                    task_uid: 'early',
                    start_minute: 480,
                    task: { uid: 'early', name: 'This morning', status: 0 },
                },
                {
                    task_uid: 'any',
                    task: { uid: 'any', name: 'Whenever', status: 0 },
                },
            ])
        );

        render(<TodayPage />);

        const order = Array.from(
            (await screen.findByTestId('agenda-list')).children
        ).map((el) => el.getAttribute('data-testid'));
        expect(order).toEqual([
            'agenda-task-early',
            'now-marker',
            'agenda-task-later',
        ]);
        expect(screen.getByTestId('today-picked')).toHaveTextContent(
            'Whenever'
        );
        jest.useRealTimers();
    });

    it('keeps saved work time visible when the Calendar feature is off', async () => {
        mockCalendarEnabled = false;
        (fetchDailyPlan as jest.Mock).mockResolvedValue(
            planWith([
                {
                    task_uid: 't1',
                    start_minute: 480,
                    task: { uid: 't1', name: 'Write spec', status: 0 },
                },
            ])
        );

        render(<TodayPage />);

        expect(await screen.findByTestId('today-picked')).toHaveTextContent(
            'Write spec'
        );
        expect(screen.queryByTestId('today-schedule')).not.toBeInTheDocument();
    });

    it('adds a suggested task to today without a time', async () => {
        const task = { uid: 's1', name: 'Sort photos', status: 0 };
        (fetchDailyPlan as jest.Mock).mockResolvedValue({
            date: '2026-09-24',
            plan: null,
        });
        (fetchPlanCandidates as jest.Mock).mockResolvedValue({
            ...candidates,
            suggested: [task],
        });
        (saveDailyPlanItems as jest.Mock).mockResolvedValue(
            planWith([{ task_uid: 's1', task }])
        );

        render(<TodayPage />);

        fireEvent.click(await screen.findByTestId('today-suggested-toggle'));
        fireEvent.click(screen.getByTestId('add-s1'));

        expect(await screen.findByTestId('picked-task-s1')).toBeInTheDocument();
        expect(saveDailyPlanItems).toHaveBeenCalledWith('2026-09-24', [
            { task_uid: 's1', start_minute: null, duration_minutes: 30 },
        ]);
    });

    it('removes a picked task and offers undo', async () => {
        (fetchDailyPlan as jest.Mock).mockResolvedValue(
            planWith([
                {
                    task_uid: 't1',
                    task: { uid: 't1', name: 'Write spec', status: 0 },
                },
            ])
        );
        (saveDailyPlanItems as jest.Mock).mockResolvedValue(planWith([]));

        render(<TodayPage />);

        fireEvent.click(
            await screen.findByLabelText('Remove Write spec from Today')
        );
        await waitFor(() =>
            expect(saveDailyPlanItems).toHaveBeenCalledWith('2026-09-24', [])
        );
        expect(mockShowUndoToast).toHaveBeenCalledWith(
            'Removed from Today',
            expect.any(Function)
        );
    });

    it('takes a repeating task out of Due Today once it moves on', async () => {
        (fetchDailyPlan as jest.Mock).mockResolvedValue({
            date: '2026-09-24',
            plan: null,
        });
        (fetchPlanCandidates as jest.Mock).mockResolvedValue({
            ...candidates,
            due_today: [
                {
                    uid: 'r1',
                    name: 'Water plants',
                    status: 0,
                    due_date: '2026-09-24',
                    recurrence_type: 'daily',
                },
            ],
        });

        render(<TodayPage />);

        fireEvent.click(await screen.findByTestId('complete-r1'));
        await waitFor(() =>
            expect(screen.queryByTestId('today-due')).not.toBeInTheDocument()
        );
    });

    it('shows a picked repeating task as done once it moves on', async () => {
        (fetchDailyPlan as jest.Mock).mockResolvedValue(
            planWith([
                {
                    task_uid: 'r1',
                    task: {
                        uid: 'r1',
                        name: 'Water plants',
                        status: 0,
                        recurrence_type: 'daily',
                        due_date: '2026-09-24',
                    },
                },
            ])
        );

        render(<TodayPage />);

        fireEvent.click(await screen.findByTestId('complete-r1'));
        expect(
            await screen.findByTestId('occurrence-done-r1')
        ).toHaveTextContent('Next on Oct 1');
        expect(saveDailyPlanItems).not.toHaveBeenCalled();
    });

    it('takes a picked task off today when its due date moves later', async () => {
        const plan = planWith([
            {
                task_uid: 't1',
                task: {
                    uid: 't1',
                    name: 'Write spec',
                    status: 0,
                    due_date: '2026-09-24',
                },
            },
            {
                task_uid: 't2',
                task: { uid: 't2', name: 'Pay invoice', status: 0 },
            },
        ]);
        (fetchDailyPlan as jest.Mock).mockResolvedValue(plan);
        (saveDailyPlanItems as jest.Mock).mockResolvedValue(
            planWith([plan.plan.items[1]])
        );

        render(<TodayPage />);

        fireEvent.click(await screen.findByTestId('move-t1'));
        await waitFor(() =>
            expect(saveDailyPlanItems).toHaveBeenCalledWith('2026-09-24', [
                { task_uid: 't2', start_minute: null, duration_minutes: 30 },
            ])
        );
    });

    it('leaves work time alone when the due date moves later', async () => {
        (fetchDailyPlan as jest.Mock).mockResolvedValue(
            planWith([
                {
                    task_uid: 't1',
                    start_minute: 600,
                    task: {
                        uid: 't1',
                        name: 'Write spec',
                        status: 0,
                        due_date: '2026-09-24',
                    },
                },
            ])
        );

        render(<TodayPage />);

        fireEvent.click(await screen.findByTestId('move-t1'));
        expect(screen.getByTestId('agenda-task-t1')).toBeInTheDocument();
        expect(saveDailyPlanItems).not.toHaveBeenCalled();
    });

    it("lists today's habits and checks one in with a tap", async () => {
        const progress = {
            met: false,
            skipped: false,
            scheduled_today: true,
            today_check_ins: 0,
        };
        mockHabits = [
            { uid: 'h1', name: 'Stretch', habit_progress: progress },
            {
                uid: 'h2',
                name: 'Weekend run',
                habit_progress: { ...progress, scheduled_today: false },
            },
            {
                uid: 'h3',
                name: 'No sugar',
                habit_polarity: 'quit',
                habit_progress: progress,
            },
        ];
        (fetchDailyPlan as jest.Mock).mockResolvedValue({
            date: '2026-09-24',
            plan: null,
        });

        render(<TodayPage />);

        expect(await screen.findByText('Stretch')).toBeInTheDocument();
        expect(screen.queryByText('Weekend run')).not.toBeInTheDocument();
        expect(screen.queryByText('No sugar')).not.toBeInTheDocument();
        fireEvent.click(screen.getByTitle('Complete habit'));
        await waitFor(() =>
            expect(mockLogCompletion).toHaveBeenCalledWith(
                'h1',
                undefined,
                undefined
            )
        );
    });

    it('offers to connect a calendar when the Calendar feature is on', async () => {
        (fetchDailyPlan as jest.Mock).mockResolvedValue({
            date: '2026-09-24',
            plan: null,
        });

        render(<TodayPage />);

        expect(
            await screen.findByText('Connect a Calendar')
        ).toBeInTheDocument();
    });

    it('leaves calendars out when the Calendar feature is off', async () => {
        mockCalendarEnabled = false;
        (fetchCalendarStatus as jest.Mock).mockResolvedValue({
            connected: true,
            shown: true,
        });
        (fetchDailyPlan as jest.Mock).mockResolvedValue({
            date: '2026-09-24',
            plan: null,
        });

        render(<TodayPage />);

        expect(await screen.findByText('4')).toBeInTheDocument();
        expect(fetchCalendarStatus).not.toHaveBeenCalled();
        expect(fetchCalendarEvents).not.toHaveBeenCalled();
        expect(
            screen.queryByText('Connect a Calendar')
        ).not.toBeInTheDocument();
        expect(
            screen.queryByText('From your calendar')
        ).not.toBeInTheDocument();
    });

    it('leaves out calendars switched off in Profile', async () => {
        (fetchCalendarStatus as jest.Mock).mockResolvedValue({
            connected: true,
            shown: false,
        });
        (fetchDailyPlan as jest.Mock).mockResolvedValue({
            date: '2026-09-24',
            plan: null,
        });

        render(<TodayPage />);

        await waitFor(() => expect(fetchCalendarStatus).toHaveBeenCalled());
        expect(await screen.findByText('4')).toBeInTheDocument();
        expect(fetchCalendarEvents).not.toHaveBeenCalled();
        expect(
            screen.queryByText('From your calendar')
        ).not.toBeInTheDocument();
        expect(
            screen.queryByText('Connect a Calendar')
        ).not.toBeInTheDocument();
    });
});

describe('DurationChips', () => {
    it('marks the selected length and reports clicks', () => {
        const onChange = jest.fn();
        render(<DurationChips value={30} onChange={onChange} />);

        expect(screen.getByRole('radio', { name: '30m' })).toHaveAttribute(
            'aria-checked',
            'true'
        );
        fireEvent.click(screen.getByRole('radio', { name: '2h' }));
        expect(onChange).toHaveBeenCalledWith(120);
    });
});
