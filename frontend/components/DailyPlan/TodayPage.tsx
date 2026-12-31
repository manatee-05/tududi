import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { Task } from '../../entities/Task';
import {
    DailyPlanItem,
    DailyPlanResponse,
    PlanCandidates,
    fetchDailyPlan,
    fetchPlanCandidates,
    saveDailyPlanItems,
    toPlanItemInputs,
} from '../../utils/dailyPlanService';
import { focusKey, focusScopeParams, useFocus } from '../../utils/focus';
import {
    CalendarEvent,
    fetchCalendarEvents,
    fetchCalendarStatus,
} from '../../utils/calendarFeedsService';
import { onCaptureSaved, openCapture } from '../../utils/captureUi';
import { deleteTask, fetchTaskByUid } from '../../utils/tasksService';
import { getUserTimezone } from '../../utils/dateUtils';
import { isTaskDone } from '../../constants/taskStatus';
import { SURFACE } from '../../constants/colorPalette';
import { isHabitDoneForNow } from '../../utils/habitUtils';
import { useToast } from '../Shared/ToastContext';
import Button from '../Shared/Button';
import { ListSkeleton } from '../Shared/Skeleton';
import { useStore } from '../../store/useStore';
import PlannedTask from './PlannedTask';
import TodayHabits from './TodayHabits';
import TodaySchedule from './TodaySchedule';
import TodaySection from './TodaySection';
import TodayTaskList from './TodayTaskList';
import {
    DEFAULT_DURATION,
    intlLocale,
    isItemDone,
    minuteOfDay,
} from './planUtils';

const isRecurring = (task: Task): boolean =>
    !task.habit_mode &&
    !!task.recurrence_type &&
    task.recurrence_type !== 'none';

const isLater = (date: string | null | undefined, day: string): boolean =>
    !!date && date.slice(0, 10) > day;

const newItem = (task: Task, position: number): DailyPlanItem => ({
    task_uid: task.uid as string,
    position,
    start_minute: null,
    duration_minutes: task.estimated_minutes ?? DEFAULT_DURATION,
    task,
});

// A quiet figure: color only marks something that needs a look.
const Figure: React.FC<{
    value: number | undefined;
    label: string;
    alert?: boolean;
}> = ({ value, label, alert = false }) => (
    <span className="flex flex-col gap-0.5">
        <span
            className={`text-2xl font-semibold tabular-nums tracking-tight ${
                alert && value
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-gray-900 dark:text-gray-100'
            }`}
        >
            {value ?? '\u00a0'}
        </span>
        <span className="text-sm text-gray-500 dark:text-gray-400">
            {label}
        </span>
    </span>
);

// What is on today: the calendar, the tasks that need a look, and the ones
// picked for today. Work time is set on the Calendar page, not here.
const TodayPage: React.FC = () => {
    const { t, i18n } = useTranslation();
    const focus = useFocus();
    const focusId = focusKey(focus);
    const { showErrorToast, showUndoToast } = useToast();
    const projects = useStore((state) => state.projectsStore.projects);
    const calendarEnabled = useStore(
        (state) => state.userSettingsStore.calendarEnabled
    );
    const habitsEnabled = useStore(
        (state) => state.userSettingsStore.habitsEnabled
    );

    const [planResponse, setPlanResponse] = useState<DailyPlanResponse | null>(
        null
    );
    const [events, setEvents] = useState<CalendarEvent[]>([]);
    const [canConnect, setCanConnect] = useState(false);
    const [candidates, setCandidates] = useState<PlanCandidates | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [now, setNow] = useState(() =>
        minuteOfDay(new Date(), getUserTimezone())
    );

    useEffect(() => {
        const timer = setInterval(
            () => setNow(minuteOfDay(new Date(), getUserTimezone())),
            60 * 1000
        );
        return () => clearInterval(timer);
    }, []);

    const latestLoad = useRef(0);
    const load = useCallback(async () => {
        const request = ++latestLoad.current;
        const scope = focusScopeParams(focus);
        setError(null);
        try {
            const [plan, lists] = await Promise.all([
                fetchDailyPlan(undefined, scope),
                fetchPlanCandidates(undefined, scope),
            ]);
            if (request !== latestLoad.current) return;
            setPlanResponse(plan);
            setCandidates(lists);
        } catch {
            if (request !== latestLoad.current) return;
            setError(
                t(
                    'dailyPlan.loadError',
                    'Today did not load. Check your connection and try again.'
                )
            );
        }
    }, [t, focusId]);

    useEffect(() => {
        void load();
        return () => {
            latestLoad.current++;
        };
    }, [load]);

    // Calendar feeds belong to the Calendar feature; with it off Today shows
    // no events and no prompt to connect a calendar.
    const planDate = planResponse?.date;
    useEffect(() => {
        setCanConnect(false);
        setEvents([]);
        if (!planDate || !calendarEnabled) return;
        let cancelled = false;
        (async () => {
            const { connected, shown } = await fetchCalendarStatus();
            if (cancelled) return;
            // Calendars switched off in Profile -> Calendars stay out of Today.
            setCanConnect(!connected);
            if (!shown) return;
            const day = await fetchCalendarEvents(planDate).catch(() => null);
            if (!cancelled && day) setEvents(day.events);
        })();
        return () => {
            cancelled = true;
        };
    }, [planDate, calendarEnabled]);

    const items = useMemo(
        () => planResponse?.plan?.items ?? [],
        [planResponse]
    );
    // A row can report an edit from an older render (a delayed refetch), so
    // edits are checked against the latest items.
    const itemsRef = useRef(items);
    itemsRef.current = items;

    const replaceItems = useCallback(
        async (next: DailyPlanItem[]) => {
            if (!planResponse) return;
            const previous = planResponse;
            setPlanResponse({
                ...planResponse,
                plan: {
                    uid: '',
                    date: planResponse.date,
                    started_at: null,
                    ...planResponse.plan,
                    items: next,
                },
            });
            try {
                setPlanResponse(
                    await saveDailyPlanItems(
                        planResponse.date,
                        toPlanItemInputs(next)
                    )
                );
            } catch {
                setPlanResponse(previous);
                showErrorToast(
                    t(
                        'dailyPlan.saveError',
                        'Your change to Today was not saved. Try again.'
                    )
                );
            }
        },
        [planResponse, showErrorToast, t]
    );

    const mergePickedTask = useCallback(
        (updated: Task, extra?: Partial<DailyPlanItem>) =>
            setPlanResponse((current) =>
                current?.plan
                    ? {
                          ...current,
                          plan: {
                              ...current.plan,
                              items: current.plan.items.map((item) =>
                                  item.task_uid === updated.uid
                                      ? {
                                            ...item,
                                            ...extra,
                                            task: { ...item.task, ...updated },
                                        }
                                      : item
                              ),
                          },
                      }
                    : current
            ),
        []
    );

    // Keeps the lists in step with an edited task. One that is no longer late
    // or due (a new date, or a repeating task that moved on) leaves its list.
    const syncListedTask = useCallback(
        async (updated: Task) => {
            const apply = (tasks: Task[]) =>
                tasks.map((task) =>
                    task.uid === updated.uid ? { ...task, ...updated } : task
                );
            const applyDue = (tasks: Task[]) =>
                apply(tasks).filter(
                    (task) =>
                        task.uid !== updated.uid ||
                        isTaskDone(task.status) ||
                        !planDate ||
                        (!!task.due_date && !isLater(task.due_date, planDate))
                );
            setCandidates(
                (current) =>
                    current && {
                        ...current,
                        overdue: applyDue(current.overdue),
                        due_today: applyDue(current.due_today),
                        in_progress: apply(current.in_progress),
                        suggested: apply(current.suggested),
                    }
            );
        },
        [planDate]
    );

    // Completing a recurring task reopens the same task for its next due
    // date, and a habit stays open after a check-in, so today's list records
    // the day's occurrence as done itself.
    const syncCompletedTask = useCallback(
        (updated: Task) => {
            mergePickedTask(updated, {
                occurrence_done: updated.habit_mode
                    ? isHabitDoneForNow(updated)
                    : !!planDate &&
                      isRecurring(updated) &&
                      !isTaskDone(updated.status) &&
                      isLater(updated.due_date, planDate),
            });
        },
        [mergePickedTask, planDate]
    );

    // The rows save their own edits; this keeps the page's copy of a picked
    // task in step.
    const syncPickedTask = useCallback(
        async (updated: Task) => {
            const current = itemsRef.current;
            const item = current.find((i) => i.task_uid === updated.uid);
            // A task picked for today and then given a later due date leaves
            // today, with an undo to keep it. Work time on the calendar stays:
            // it does not depend on the due date.
            if (
                planDate &&
                item &&
                item.start_minute === null &&
                !isItemDone(item) &&
                !isTaskDone(updated.status) &&
                !isLater(item.task.due_date, planDate) &&
                isLater(updated.due_date, planDate)
            ) {
                void replaceItems(current.filter((i) => i !== item));
                showUndoToast(
                    t('dailyPlan.removedFromToday', 'Removed from Today'),
                    () => void replaceItems(current)
                );
                return;
            }
            mergePickedTask(updated);
        },
        [mergePickedTask, planDate, replaceItems, showUndoToast, t]
    );

    const handleDeleteTask = useCallback(
        async (taskUid: string) => {
            await deleteTask(taskUid);
            // The server drops the item from today along with the task.
            await load();
        },
        [load]
    );

    const handleRemove = (item: DailyPlanItem) => {
        void replaceItems(items.filter((i) => i.task_uid !== item.task_uid));
        showUndoToast(
            t('dailyPlan.removedFromToday', 'Removed from Today'),
            () => void replaceItems(items)
        );
    };

    // Tasks added from here go on today's list. Anything else captured can
    // still be due today, so the lists load again.
    const captureHandler = useRef<
        (uids: string[], undone: boolean, forToday: boolean) => Promise<void>
    >(async () => undefined);
    captureHandler.current = async (uids, undone, forToday) => {
        if (forToday && undone) {
            await replaceItems(
                items.filter((item) => !uids.includes(item.task_uid))
            );
        } else if (forToday) {
            const tasks = await Promise.all(uids.map(fetchTaskByUid));
            await replaceItems([
                ...itemsRef.current,
                ...tasks.map((task, index) =>
                    newItem(task, itemsRef.current.length + index)
                ),
            ]);
        } else {
            await load();
        }
    };
    useEffect(
        () =>
            onCaptureSaved(({ scope, items: captured, undone }) => {
                const uids = captured
                    .filter((item) => item.target === 'task' && item.uid)
                    .map((item) => item.uid as string);
                if (uids.length === 0) return;
                captureHandler
                    .current(uids, undone, scope === 'today')
                    .catch(() =>
                        showErrorToast(
                            t(
                                'dailyPlan.saveError',
                                'Your change to Today was not saved. Try again.'
                            )
                        )
                    );
            }),
        [showErrorToast, t]
    );

    const scheduled = calendarEnabled
        ? items.filter((item) => item.start_minute !== null)
        : [];
    const picked = calendarEnabled
        ? items.filter((item) => item.start_minute === null)
        : items;
    const onToday = new Set(items.map((item) => item.task_uid));
    const notOnToday = (tasks: Task[] = []) =>
        tasks.filter((task) => task.uid && !onToday.has(task.uid));
    const openCount = (tasks: Task[] | undefined) =>
        tasks?.filter((task) => !isTaskDone(task.status)).length;

    // Lists and tasks follow the order set in Profile > Planning.
    const rank = useMemo(
        () => new Map(candidates?.ranked?.map((uid, index) => [uid, index])),
        [candidates?.ranked]
    );
    const rankOf = (task: Task) => rank.get(task.uid as string) ?? Infinity;
    const inOrder = (tasks: Task[] | undefined) =>
        notOnToday(tasks).sort((a, b) => rankOf(a) - rankOf(b) || 0);
    const lists = [
        {
            testId: 'today-overdue',
            title: t('dailyPlan.overdue', 'Overdue'),
            tasks: inOrder(candidates?.overdue),
            alert: true,
        },
        {
            testId: 'today-due',
            title: t('dailyPlan.dueTodayTitle', 'Due Today'),
            tasks: inOrder(candidates?.due_today),
        },
        {
            testId: 'today-in-progress',
            title: t('dailyPlan.inProgressTitle', 'In Progress'),
            tasks: inOrder(candidates?.in_progress),
        },
    ]
        .filter((list) => list.tasks.length > 0)
        .sort((a, b) => rankOf(a.tasks[0]) - rankOf(b.tasks[0]) || 0);
    const suggested = inOrder(candidates?.suggested);
    const nothingOn = items.length === 0 && lists.length === 0;

    const dateLabel = planDate
        ? new Intl.DateTimeFormat(intlLocale(i18n.language), {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
          }).format(new Date(`${planDate}T12:00:00`))
        : '';
    const rowProps = {
        projects,
        onTaskUpdate: syncPickedTask,
        onTaskComplete: syncCompletedTask,
        onTaskDelete: handleDeleteTask,
    };
    const listProps = {
        projects,
        onTaskUpdate: syncListedTask,
        onTaskDelete: handleDeleteTask,
    };
    const addTask = () => openCapture('task', 'today');

    return (
        <div className="w-full px-4 pb-10 pt-4 sm:px-6 lg:px-8">
            <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
                <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
                        <h1 className="text-2xl font-medium">
                            {t('tasks.today', 'Today')}
                        </h1>
                        <span className="text-base text-gray-500 dark:text-gray-400">
                            {dateLabel}
                        </span>
                    </div>
                    <Button
                        onClick={addTask}
                        className="shrink-0 max-sm:hidden"
                        data-testid="today-add-task"
                    >
                        <PlusIcon className="h-4 w-4" />
                        {t('dailyPlan.addTask', 'Add Task')}
                    </Button>
                </div>

                {error && (
                    <div
                        role="alert"
                        className="flex items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-300"
                    >
                        <span>{error}</span>
                        <Button variant="ghost" onClick={() => void load()}>
                            {t('common.tryAgain', 'Try Again')}
                        </Button>
                    </div>
                )}

                {!planResponse && !error && <ListSkeleton rows={6} />}

                {planResponse && (
                    <>
                        <div
                            className={`grid grid-cols-2 gap-x-6 gap-y-5 rounded-xl px-6 py-5 sm:grid-cols-4 ${SURFACE.card}`}
                            data-testid="today-figures"
                        >
                            <Figure
                                value={openCount(candidates?.overdue)}
                                label={t('dailyPlan.overdue', 'Overdue')}
                                alert
                            />
                            <Figure
                                value={openCount(candidates?.due_today)}
                                label={t('dailyPlan.dueToday', 'Due today')}
                            />
                            <Figure
                                value={openCount(candidates?.in_progress)}
                                label={t('dailyPlan.inProgress', 'In progress')}
                            />
                            <Link
                                to="/inbox"
                                className="-m-2 rounded-lg p-2 transition-colors hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-gray-700/50"
                            >
                                <Figure
                                    value={candidates?.inbox_count}
                                    label={t('dailyPlan.inInbox', 'In inbox')}
                                />
                            </Link>
                        </div>

                        {habitsEnabled && (
                            <TodayHabits
                                pickedUids={items.map((item) => item.task_uid)}
                            />
                        )}

                        <TodaySchedule
                            items={scheduled}
                            events={events}
                            now={now}
                            {...rowProps}
                        />

                        {picked.length > 0 && (
                            <TodaySection
                                title={t('dailyPlan.forToday', 'For Today')}
                                count={
                                    picked.filter((item) => !isItemDone(item))
                                        .length
                                }
                                testId="today-picked"
                            >
                                <ul className="flex flex-col gap-2">
                                    {picked.map((item) => (
                                        <li
                                            key={item.task_uid}
                                            className={`flex items-center gap-2${
                                                item.in_focus === false
                                                    ? ' opacity-50'
                                                    : ''
                                            }`}
                                            data-testid={`picked-task-${item.task_uid}`}
                                        >
                                            <div className="min-w-0 flex-1">
                                                <PlannedTask
                                                    item={item}
                                                    {...rowProps}
                                                />
                                            </div>
                                            {!isItemDone(item) && (
                                                <Button
                                                    variant="ghost"
                                                    className="min-h-[44px] min-w-[44px] shrink-0"
                                                    onClick={() =>
                                                        handleRemove(item)
                                                    }
                                                    aria-label={t(
                                                        'dailyPlan.removeNamed',
                                                        'Remove {{name}} from Today',
                                                        { name: item.task.name }
                                                    )}
                                                >
                                                    <XMarkIcon className="h-5 w-5 sm:hidden" />
                                                    <span className="hidden sm:inline">
                                                        {t(
                                                            'dailyPlan.remove',
                                                            'Remove from Today'
                                                        )}
                                                    </span>
                                                </Button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </TodaySection>
                        )}

                        {!candidates ? (
                            <ListSkeleton />
                        ) : (
                            <>
                                {lists.map((list) => (
                                    <TodayTaskList
                                        key={list.testId}
                                        {...list}
                                        {...listProps}
                                    />
                                ))}
                                {nothingOn && (
                                    <div
                                        className="flex flex-col items-start gap-4 py-4"
                                        data-testid="today-empty"
                                    >
                                        <p className="max-w-prose text-base text-gray-600 dark:text-gray-300">
                                            {t(
                                                'dailyPlan.empty',
                                                'Nothing is due today. Tasks that are overdue, due today or in progress show here.'
                                            )}
                                        </p>
                                        <Button
                                            variant="secondary"
                                            onClick={addTask}
                                        >
                                            {t('dailyPlan.addTask', 'Add Task')}
                                        </Button>
                                    </div>
                                )}
                                <TodayTaskList
                                    title={t(
                                        'dailyPlan.suggested',
                                        'Suggested'
                                    )}
                                    tasks={suggested}
                                    firstRows={0}
                                    onAdd={(task) =>
                                        void replaceItems([
                                            ...items,
                                            newItem(task, items.length),
                                        ])
                                    }
                                    testId="today-suggested"
                                    {...listProps}
                                />
                            </>
                        )}

                        {canConnect && (
                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                {t(
                                    'dailyPlan.connectCalendarHint',
                                    'Show your calendar here.'
                                )}{' '}
                                <Link
                                    to="/profile?section=calendars"
                                    className="text-blue-600 underline-offset-2 hover:underline"
                                >
                                    {t(
                                        'dailyPlan.connectCalendar',
                                        'Connect a Calendar'
                                    )}
                                </Link>
                            </p>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

export default TodayPage;
