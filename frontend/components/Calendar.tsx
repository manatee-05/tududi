import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Task } from '../entities/Task';
import { Area } from '../entities/Area';
import { Project } from '../entities/Project';
import { createTask, updateTask } from '../utils/tasksService';
import { fetchAreas } from '../utils/areasService';
import { focusKey, focusScopeParams, useFocus } from '../utils/focus';
import {
    CalendarFeed,
    CalendarRangeEvent,
    fetchCalendarEventsRange,
    fetchCalendarFeeds,
    updateCalendarFeed,
} from '../utils/calendarFeedsService';
import {
    EventScope,
    EventTimes,
    GoogleOverview,
    NO_GOOGLE,
    createGoogleEvent,
    fetchGoogleOverview,
    syncGoogle,
    updateGoogleCalendar,
    updateGoogleEvent,
} from '../utils/googleCalendarService';
import GoogleCalendars from './CalendarFeeds/GoogleCalendars';
import CalendarFeedsManager from './CalendarFeeds/CalendarFeedsManager';
import { useToast } from './Shared/ToastContext';
import {
    ChevronLeftIcon,
    ChevronRightIcon,
    XMarkIcon,
    Cog6ToothIcon,
    ArrowTopRightOnSquareIcon,
    ArrowPathIcon,
    PauseCircleIcon,
    FolderIcon,
    TagIcon,
} from '@heroicons/react/24/outline';
import {
    format,
    addMonths,
    addWeeks,
    addDays,
    startOfMonth,
    endOfMonth,
    subDays,
} from 'date-fns';
import CalendarMonthView from './Calendar/CalendarMonthView';
import CalendarWeekView from './Calendar/CalendarWeekView';
import CalendarDayView from './Calendar/CalendarDayView';
import CalendarAgendaView, { AGENDA_DAYS } from './Calendar/CalendarAgendaView';
import AddToCalendarDialog, {
    NewCalendarTask,
} from './Calendar/AddToCalendarDialog';
import EventDetailsDialog from './Calendar/EventDetailsDialog';
import EventDialog from './Calendar/EventDialog';
import EventScopeDialog from './Calendar/EventScopeDialog';
import { movedTimes, resizedTimes, targetOf } from './Calendar/googleEvents';
import UnscheduledTasks, {
    UNSCHEDULED_PREFIX,
} from './Calendar/UnscheduledTasks';
import WorkTimeDialog from './Calendar/WorkTimeDialog';
import { useWorkTime, withUnscheduled } from './Calendar/useWorkTime';
import { useRepeats } from './Calendar/useRepeats';
import { useCompleteTask } from './Task/useCompleteTask';
import { CalendarKey, KindIcon } from './Calendar/CalendarItemLabel';
import {
    CalendarEvent,
    DEFERRED_COLOR,
    DUE_COLOR,
    isAllDay,
    isDraggable,
    minuteToTime,
} from './Calendar/calendarLayout';
import {
    DragItem,
    DropSpot,
    useCalendarDrag,
} from './Calendar/useCalendarDrag';
import { DEFAULT_DURATION } from './DailyPlan/planUtils';
import { OfflineQueuedError } from '../utils/authUtils';
import { getApiPath } from '../config/paths';
import { Link, useNavigate } from 'react-router-dom';
import { parseDateString, formatDate } from '../utils/dateUtils';
import { getStatusString, TaskStatusString } from '../constants/taskStatus';
import {
    TASK_PANEL_DELETED_EVENT,
    TASK_PANEL_SAVED_EVENT,
    openTaskPanel,
} from '../store/taskPanelStore';
import { WorkBlock } from '../utils/workTimeService';
import { FORM } from '../constants/formClasses';
import { formatClock } from '../utils/timeFormat';

const HOUR_MS = 60 * 60 * 1000;
// A due time is a moment, so it is drawn short: one line on the hour grid.
const DUE_MS = HOUR_MS / 2;

const isMidnight = (date: Date) =>
    date.getHours() === 0 && date.getMinutes() === 0;

// A task due at a set time sits at that time on the grid; one due any time
// that day is an all-day item.
const dueSpan = (dueDate: string, dueTime?: string | null) => {
    const day = parseDateString(dueDate);
    if (!day) return null;
    if (!dueTime) {
        return { start: day, end: addDays(day, 1), allDay: true };
    }
    const [hours, minutes] = dueTime.split(':').map(Number);
    const start = new Date(day);
    start.setHours(hours, minutes, 0, 0);
    return {
        start,
        end: new Date(start.getTime() + DUE_MS),
        allDay: false,
    };
};

const taskName = (task: any): string =>
    task.original_name || task.name || task.title || `Task ${task.id}`;

const isRepeating = (task: any) =>
    !!task.recurrence_type && task.recurrence_type !== 'none';

const repeatId = (task: any, day: string) => `repeat-${task.id}-${day}`;

const deferSpan = (start: Date) => {
    const allDay = isMidnight(start);
    return {
        start,
        end: allDay ? addDays(start, 1) : new Date(start.getTime() + HOUR_MS),
        allDay,
    };
};

const localDate = (day: string, minute = 0) => {
    const [year, month, date] = day.split('-').map(Number);
    return new Date(year, month - 1, date, 0, minute);
};

type Span = Pick<CalendarEvent, 'start' | 'end' | 'allDay'>;

const MIN_DURATION = 15;
const MINUTES_PER_DAY = 24 * 60;

const feedEventId = (event: CalendarRangeEvent) =>
    `feed-${event.feed_uid}-${event.uid}-${event.date}-${event.start_minute ?? 'all-day'}`;

const feedEventToCalendarEvent = (event: CalendarRangeEvent): CalendarEvent => {
    const start = localDate(event.date, event.start_minute ?? 0);
    const end = event.all_day
        ? localDate(event.date, 24 * 60)
        : localDate(event.date, event.end_minute ?? event.start_minute ?? 0);
    return {
        id: feedEventId(event),
        title: event.title || event.feed_name,
        start,
        end,
        type: 'event',
        color: event.color || '#525a69',
        allDay: event.all_day,
        canEdit: event.can_edit,
    };
};

const workBlockId = (block: WorkBlock) =>
    `work-${block.date}-${block.task_uid}`;

const workBlockToCalendarEvent = (block: WorkBlock): CalendarEvent => ({
    id: workBlockId(block),
    title: block.task.name,
    start: localDate(block.date, block.start_minute),
    end: localDate(block.date, block.start_minute + block.duration_minutes),
    type: 'work',
    allDay: false,
    done: block.done,
    dueDate: block.task.due_date,
    taskUid: block.task_uid,
});

// Google is asked for news when the page opens and this often after.
const GOOGLE_SYNC_MS = 5 * 60 * 1000;

const VIEWS = ['month', 'week', 'day', 'agenda'] as const;
type CalendarViewType = (typeof VIEWS)[number];

const SHOW_UNSCHEDULED_KEY = 'calendar.showUnscheduled';
const SHOW_BIRTHDAYS_KEY = 'calendar.showBirthdays';

const CalendarChip: React.FC<{
    name: string;
    color: string | null;
    shown: boolean;
    onToggle: () => void;
}> = ({ name, color, shown, onToggle }) => {
    const { t } = useTranslation();
    return (
        <button
            type="button"
            role="switch"
            aria-checked={shown}
            onClick={onToggle}
            title={
                shown
                    ? t('calendar.hideCalendar', 'Hide {{name}}', { name })
                    : t('calendar.showCalendar', 'Show {{name}}', { name })
            }
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm transition-colors ${
                shown
                    ? 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-100'
                    : 'bg-transparent text-gray-400 line-through hover:bg-gray-100 dark:text-gray-500 dark:hover:bg-gray-800'
            }`}
        >
            <span
                className="h-2.5 w-2.5 rounded-full"
                style={{
                    backgroundColor: shown ? color || '#525a69' : 'transparent',
                    boxShadow: `inset 0 0 0 2px ${color || '#525a69'}`,
                }}
            />
            {name}
        </button>
    );
};

const Calendar: React.FC = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { showErrorToast } = useToast();
    const [currentDate, setCurrentDate] = useState(new Date());
    const [view, setView] = useState<CalendarViewType>('month');
    const [events, setEvents] = useState<CalendarEvent[]>([]);
    const [isLoadingTasks, setIsLoadingTasks] = useState(false);
    const [selectedTask, setSelectedTask] = useState<Task | null>(null);
    // The day of the later repeat that was opened, if it was one.
    const [selectedRepeat, setSelectedRepeat] = useState<string | null>(null);
    const [allTasks, setAllTasks] = useState<any[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [isEventDetailModalOpen, setIsEventDetailModalOpen] = useState(false);
    const [feeds, setFeeds] = useState<CalendarFeed[]>([]);
    const [feedsLoading, setFeedsLoading] = useState(true);
    const [feedEvents, setFeedEvents] = useState<CalendarRangeEvent[]>([]);
    const [feedErrors, setFeedErrors] = useState<string[]>([]);
    const [isManagerOpen, setIsManagerOpen] = useState(false);

    const [areas, setAreas] = useState<Area[]>([]);
    const [areaUid, setAreaUid] = useState('');
    const [showUnscheduled, setShowUnscheduled] = useState(
        () => localStorage.getItem(SHOW_UNSCHEDULED_KEY) !== 'false'
    );
    const [showBirthdays, setShowBirthdays] = useState(
        () => localStorage.getItem(SHOW_BIRTHDAYS_KEY) !== 'false'
    );
    const [slot, setSlot] = useState<{
        day: Date;
        minute: number | null;
    } | null>(null);
    const [completing, setCompleting] = useState<string[]>([]);
    const [openBlock, setOpenBlock] = useState<WorkBlock | null>(null);

    const [google, setGoogle] = useState<GoogleOverview>(NO_GOOGLE);
    // Counts up when the events of a range have to be loaded again.
    const [eventsVersion, setEventsVersion] = useState(0);
    const reloadEvents = () => setEventsVersion((version) => version + 1);
    const [openEvent, setOpenEvent] = useState<CalendarRangeEvent | null>(null);
    const [pendingMove, setPendingMove] = useState<{
        event: CalendarRangeEvent;
        times: EventTimes;
    } | null>(null);
    // Moved Google events stay where they were put while Google saves them.
    const [heldEvents, setHeldEvents] = useState<Record<string, Span>>({});
    const savedEvents = useRef(new Set<string>());
    const releaseEvents = (ids: string[]) =>
        setHeldEvents((held) =>
            Object.fromEntries(
                Object.entries(held).filter(([id]) => !ids.includes(id))
            )
        );
    const [stretch, setStretch] = useState({ id: '', minutes: 0 });

    // A Focus already narrows the whole app, so the area menu steps aside.
    const focus = useFocus();
    const scope = focus
        ? focusScopeParams(focus)
        : areaUid
          ? { area_uid: areaUid }
          : {};
    const scopeKey = focus ? focusKey(focus) : areaUid;

    const monthStart = startOfMonth(currentDate);
    // The agenda can start on the last day of the month.
    const rangeEnd = addDays(endOfMonth(monthStart), AGENDA_DAYS);
    const {
        blocks,
        busy,
        unscheduled,
        freeStart,
        place,
        remove,
        reload: reloadWorkTime,
    } = useWorkTime(
        format(subDays(monthStart, 7), 'yyyy-MM-dd'),
        format(rangeEnd, 'yyyy-MM-dd'),
        scope,
        scopeKey
    );

    const { repeats, reload: reloadRepeats } = useRepeats(
        format(subDays(monthStart, 7), 'yyyy-MM-dd'),
        format(rangeEnd, 'yyyy-MM-dd'),
        scope,
        scopeKey
    );

    useEffect(() => {
        loadProjects();
        fetchAreas()
            .then((data) => setAreas(Array.isArray(data) ? data : []))
            .catch(() => setAreas([]));
    }, []);

    useEffect(() => {
        loadTasks();
    }, [scopeKey]);

    // The task panel opens over the calendar, so pick up what it changed.
    useEffect(() => {
        const refresh = () => {
            void loadTasks();
            void reloadWorkTime();
            void reloadRepeats();
        };
        window.addEventListener(TASK_PANEL_SAVED_EVENT, refresh);
        window.addEventListener(TASK_PANEL_DELETED_EVENT, refresh);
        return () => {
            window.removeEventListener(TASK_PANEL_SAVED_EVENT, refresh);
            window.removeEventListener(TASK_PANEL_DELETED_EVENT, refresh);
        };
    }, [scopeKey, reloadWorkTime, reloadRepeats]);

    const toggleUnscheduled = () => {
        localStorage.setItem(SHOW_UNSCHEDULED_KEY, String(!showUnscheduled));
        setShowUnscheduled(!showUnscheduled);
    };

    const toggleBirthdays = () => {
        localStorage.setItem(SHOW_BIRTHDAYS_KEY, String(!showBirthdays));
        setShowBirthdays(!showBirthdays);
    };

    useEffect(() => {
        fetchCalendarFeeds()
            .then(setFeeds)
            .catch(() =>
                showErrorToast(
                    t(
                        'profile.calendars.loadError',
                        "Couldn't load calendars. Try again."
                    )
                )
            )
            .finally(() => setFeedsLoading(false));
    }, []);

    useEffect(() => {
        let cancelled = false;
        const sync = async () => {
            const { changed, ...overview } = await syncGoogle();
            if (cancelled) return;
            setGoogle(overview);
            if (changed) reloadEvents();
        };
        let timer: ReturnType<typeof setInterval> | undefined;
        fetchGoogleOverview()
            .then(async (overview) => {
                if (cancelled || !overview?.configured) return;
                setGoogle(overview);
                if (!overview.account) return;
                timer = setInterval(
                    () => void sync().catch(() => undefined),
                    GOOGLE_SYNC_MS
                );
                await sync();
            })
            // The copy already here still shows.
            .catch(() => undefined);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, []);

    const googleCalendars = google.calendars.filter(
        (calendar) => calendar.selected
    );

    // Every view draws from one month-sized window, padded each side, so paging within a month never refetches.
    const visibleMonth = format(currentDate, 'yyyy-MM');
    const feedUidsKey = [...feeds, ...googleCalendars]
        .map((feed) => feed.uid)
        .join(',');

    useEffect(() => {
        if (feedsLoading) return;
        let cancelled = false;
        const savedBefore = [...savedEvents.current];
        fetchCalendarEventsRange(
            format(subDays(monthStart, 7), 'yyyy-MM-dd'),
            format(rangeEnd, 'yyyy-MM-dd')
        )
            .then((data) => {
                if (cancelled) return;
                setFeedEvents(data.events);
                savedBefore.forEach((id) => savedEvents.current.delete(id));
                releaseEvents(savedBefore);
                setFeedErrors(data.errors.map((error) => error.feed_uid));
            })
            .catch(() => {
                if (cancelled) return;
                setFeedEvents([]);
                setHeldEvents({});
                setFeedErrors(feedUidsKey.split(',').filter(Boolean));
            });
        return () => {
            cancelled = true;
        };
    }, [visibleMonth, feedUidsKey, eventsVersion, feedsLoading]);

    const connectedCalendars = [...feeds, ...googleCalendars];
    const shownFeedUids = new Set(
        connectedCalendars
            .filter((feed) => feed.show_on_calendar)
            .map((feed) => feed.uid)
    );
    // The views with an hour grid to drop tasks on.
    const onGrid = view === 'week' || view === 'day';
    const repeatEvents = repeats.flatMap(({ task_uid, dates }) => {
        const task = allTasks.find((t) => t.uid === task_uid);
        if (!task) return [];
        return dates.flatMap((day): CalendarEvent[] => {
            const span = dueSpan(day, task.due_time);
            // The task itself already stands on the day it is due.
            if (!span || day === task.due_date) return [];
            return [
                {
                    id: repeatId(task, day),
                    title: taskName(task),
                    ...span,
                    type: 'task',
                    color: DUE_COLOR,
                    repeats: true,
                    repeat: true,
                    canToggle: false,
                },
            ];
        });
    });

    // Ticking a block completes the turn the task is due on now. Work time
    // after that belongs to a later turn, unless the task is late and the
    // next one has not come yet.
    const canToggleBlock = (block: WorkBlock): boolean | undefined => {
        const task = allTasks.find((t) => t.uid === block.task_uid);
        if (task?.habit_mode) return undefined;
        if (!task || !isRepeating(task)) return true;
        if (block.done) return false;
        const today = format(new Date(), 'yyyy-MM-dd');
        if (block.date <= today || !task.due_date) return true;
        if (block.date <= task.due_date) return true;
        if (task.due_date >= today) return false;
        const next = repeats.find((r) => r.task_uid === task.uid)?.dates[0];
        return !next || block.date < next;
    };
    const allEvents: CalendarEvent[] = [
        ...events,
        ...repeatEvents,
        ...blocks.map((block) => ({
            ...workBlockToCalendarEvent(block),
            canToggle: canToggleBlock(block),
        })),
        ...feedEvents
            .filter((event) =>
                event.source === 'birthday'
                    ? showBirthdays
                    : shownFeedUids.has(event.feed_uid)
            )
            .map(feedEventToCalendarEvent)
            .map((event) =>
                heldEvents[event.id]
                    ? { ...event, ...heldEvents[event.id], canEdit: false }
                    : event
            ),
    ];
    // Shown as done at once, on every item of the task, while it saves.
    const calendarEvents = allEvents.map((event) =>
        event.canToggle && event.taskUid && completing.includes(event.taskUid)
            ? { ...event, done: !event.done }
            : event
    );
    const birthday = feedEvents.find((event) => event.source === 'birthday');
    const failedFeedNames = connectedCalendars
        .filter(
            (feed) => feed.show_on_calendar && feedErrors.includes(feed.uid)
        )
        .map((feed) => feed.name);

    const toggleFeed = async (feed: CalendarFeed) => {
        const apply = (value: boolean) =>
            setFeeds((current) =>
                current.map((f) =>
                    f.uid === feed.uid ? { ...f, show_on_calendar: value } : f
                )
            );
        const next = !feed.show_on_calendar;
        apply(next);
        try {
            await updateCalendarFeed(feed.uid, { show_on_calendar: next });
        } catch {
            apply(!next);
            showErrorToast(
                t(
                    'profile.calendars.toggleError',
                    "Couldn't update that calendar. Try again."
                )
            );
        }
    };

    const toggleGoogleCalendar = async (uid: string, shown: boolean) => {
        const apply = (value: boolean) =>
            setGoogle((current) => ({
                ...current,
                calendars: current.calendars.map((calendar) =>
                    calendar.uid === uid
                        ? { ...calendar, show_on_calendar: value }
                        : calendar
                ),
            }));
        apply(shown);
        try {
            await updateGoogleCalendar(uid, { show_on_calendar: shown });
        } catch {
            apply(!shown);
            showErrorToast(
                t(
                    'profile.calendars.toggleError',
                    "Couldn't update that calendar. Try again."
                )
            );
        }
    };

    const showEventError = (error: unknown) => {
        showErrorToast(
            error instanceof Error
                ? error.message
                : t(
                      'google.error',
                      "Couldn't reach Google Calendar. Try again."
                  )
        );
        reloadEvents();
    };

    const saveEventTimes = async (
        event: CalendarRangeEvent,
        times: EventTimes,
        scope: EventScope,
        notifyGuests: boolean
    ) => {
        try {
            await updateGoogleEvent(
                targetOf(event),
                times,
                scope,
                notifyGuests
            );
            savedEvents.current.add(feedEventId(event));
            reloadEvents();
        } catch (error) {
            releaseEvents([feedEventId(event)]);
            showEventError(error);
        }
    };

    const createEvent = async (
        event: Parameters<typeof createGoogleEvent>[0],
        notifyGuests: boolean
    ): Promise<boolean> => {
        try {
            await createGoogleEvent(event, notifyGuests);
            reloadEvents();
            return true;
        } catch (error) {
            showEventError(error);
            return false;
        }
    };

    const changeEventTimes = async (
        event: CalendarRangeEvent,
        times: EventTimes | null,
        span: Span
    ) => {
        if (!times) return;
        setHeldEvents((held) => ({ ...held, [feedEventId(event)]: span }));
        if (event.series_id || event.has_guests) {
            setPendingMove({ event, times });
        } else {
            await saveEventTimes(event, times, 'one', false);
        }
    };

    const loadTasks = async () => {
        setIsLoadingTasks(true);
        try {
            const response = await fetch(
                getApiPath(
                    `tasks?${new URLSearchParams({
                        type: 'calendar',
                        status: 'active',
                        ...scope,
                    })}`
                ),
                {
                    credentials: 'include',
                }
            );
            if (response.ok) {
                const data = await response.json();
                let tasks;
                if (Array.isArray(data)) {
                    tasks = data;
                } else if (data && Array.isArray(data.tasks)) {
                    tasks = data.tasks;
                } else if (data && data.data && Array.isArray(data.data)) {
                    tasks = data.data;
                } else {
                    tasks = [];
                }
                setAllTasks(tasks);
                setEvents(convertTasksToEvents(tasks));
            }
        } catch (error) {
            console.error('Error loading tasks:', error);
        } finally {
            setIsLoadingTasks(false);
        }
    };

    const convertTasksToEvents = (tasks: any[]): CalendarEvent[] => {
        const taskEvents: CalendarEvent[] = [];
        if (!Array.isArray(tasks)) return [];

        tasks.forEach((task) => {
            const name = taskName(task);

            if (task.defer_until) {
                taskEvents.push({
                    id: `task-defer-${task.id}`,
                    title: name,
                    ...deferSpan(new Date(task.defer_until)),
                    type: 'task',
                    taskUid: task.uid,
                    canToggle: task.habit_mode ? undefined : true,
                    deferred: true,
                    color: task.completed_at ? '#15803d' : DEFERRED_COLOR,
                });
            }

            if (task.due_date) {
                const span = dueSpan(task.due_date, task.due_time);
                if (span) {
                    taskEvents.push({
                        id: `task-${task.id}`,
                        title: name,
                        ...span,
                        type: 'task',
                        taskUid: task.uid,
                        canToggle: task.habit_mode ? undefined : true,
                        repeats: isRepeating(task),
                        color: task.completed_at ? '#15803d' : DUE_COLOR,
                    });
                }
            }
        });

        return taskEvents;
    };

    const loadProjects = async () => {
        try {
            const response = await fetch(getApiPath('projects'), {
                credentials: 'include',
            });
            if (response.ok) {
                const projectsData = await response.json();
                setProjects(
                    Array.isArray(projectsData)
                        ? projectsData
                        : (projectsData?.projects ?? [])
                );
            }
        } catch (error) {
            console.error('Error loading projects:', error);
        }
    };

    const navigateView = (direction: 'prev' | 'next') => {
        setCurrentDate((prev) => {
            if (view === 'month') {
                // addMonths stops at the month's last day; setMonth would
                // carry January 31 over into March.
                return addMonths(prev, direction === 'prev' ? -1 : 1);
            } else if (view === 'week') {
                return direction === 'prev'
                    ? addWeeks(prev, -1)
                    : addWeeks(prev, 1);
            } else if (view === 'agenda') {
                return addDays(
                    prev,
                    direction === 'prev' ? -AGENDA_DAYS : AGENDA_DAYS
                );
            } else {
                return direction === 'prev'
                    ? addDays(prev, -1)
                    : addDays(prev, 1);
            }
        });
    };

    const goToToday = () => setCurrentDate(new Date());

    const handleDateClick = (day: Date) => setSlot({ day, minute: null });

    const handleEventClick = (event: CalendarEvent) => {
        if (event.type === 'work') {
            setOpenBlock(
                blocks.find((block) => workBlockId(block) === event.id) ?? null
            );
            return;
        }
        if (event.type === 'event') {
            if (heldEvents[event.id]) return;
            const clicked =
                feedEvents.find((e) => feedEventId(e) === event.id) ?? null;
            if (clicked?.source === 'birthday') {
                navigate(`/person/${clicked.person_uid}`);
            } else {
                setOpenEvent(clicked);
            }
            return;
        }
        if (event.type === 'task') {
            const taskId = event.id.replace(
                /^task(-defer|-created|-fallback)?-/,
                ''
            );
            const repeat = event.repeat
                ? format(event.start, 'yyyy-MM-dd')
                : null;
            const task = allTasks.find((t) =>
                repeat
                    ? repeatId(t, repeat) === event.id
                    : t.id.toString() === taskId
            );
            if (task) {
                setSelectedRepeat(repeat);
                const taskEntity: Task = {
                    ...task,
                    name: taskName(task),
                    priority: task.priority || 'low',
                    status: task.status || 'not_started',
                    tags: task.tags || [],
                    note: task.note || task.description || '',
                    due_date: task.due_date,
                    created_at: task.created_at,
                    completed_at: task.completed_at,
                    project_id: task.project_id,
                };
                setSelectedTask(taskEntity);
                setIsEventDetailModalOpen(true);
            }
        }
    };

    const handleTimeSlotClick = (day: Date, hour: number) =>
        setSlot({ day, minute: hour * 60 });

    const handleCreateTask = async ({
        name,
        projectUid,
        minute,
        duration,
    }: NewCalendarTask): Promise<boolean> => {
        if (!slot) return false;
        const date = format(slot.day, 'yyyy-MM-dd');
        const project = projects.find((p) => p.uid === projectUid);
        try {
            const created = await createTask({
                name,
                status: 'not_started',
                project_id: project?.id,
                // Without a project the task would fall outside the area
                // being shown and vanish as soon as it was added.
                ...(!project && scope.area_uid
                    ? { area_uid: scope.area_uid }
                    : {}),
                ...(duration === null
                    ? {
                          due_date: date,
                          due_time:
                              minute === null ? null : minuteToTime(minute),
                      }
                    : { estimated_minutes: duration }),
            } as Task);
            if (duration !== null && minute !== null && created.uid) {
                await place({ taskUid: created.uid, date, minute, duration });
            } else {
                await loadTasks();
            }
            return true;
        } catch {
            showErrorToast(
                t('calendar.createError', "Couldn't add the task. Try again.")
            );
            return false;
        }
    };

    const saveCompletion = useCompleteTask(async () => {
        await Promise.all([loadTasks(), reloadWorkTime(), reloadRepeats()]);
    });

    const completeTask = async (uid: string) => {
        if (completing.includes(uid)) return;
        setCompleting((current) => [...current, uid]);
        await saveCompletion(
            uid,
            allTasks.find((task) => task.uid === uid)
        );
        setCompleting((current) => current.filter((other) => other !== uid));
    };

    const completeEvent = (event: CalendarEvent) => {
        if (event.canToggle && event.taskUid) void completeTask(event.taskUid);
    };

    const handleEditTask = () => {
        if (selectedTask?.uid) {
            setIsEventDetailModalOpen(false);
            const targetUid = selectedTask.uid;
            setSelectedTask(null);
            openTaskPanel(targetUid);
        }
    };

    const workBlock = (id: string) =>
        blocks.find((block) => workBlockId(block) === id);

    const taskOfDate = (id: string) => {
        const taskId = id.replace(/^task(-defer|-created|-fallback)?-/, '');
        return allTasks.find((task) => String(task.id) === taskId);
    };

    // What a due or deferred task changes to in a spot. An hour sets the
    // time, the "All day" row clears it, and a day of the month view keeps it.
    const movedTask = (
        id: string,
        spot: DropSpot
    ): { changes: Partial<Task>; span: Span } | null => {
        const task = taskOfDate(id);
        if (!task?.uid || spot.zone === 'list') return null;
        if (id.startsWith('task-defer-')) {
            const current = new Date(task.defer_until);
            const minute =
                spot.zone === 'time'
                    ? spot.minute
                    : spot.zone === 'day'
                      ? current.getHours() * 60 + current.getMinutes()
                      : 0;
            const start = localDate(spot.date, minute);
            return {
                changes: { defer_until: start.toISOString() },
                span: deferSpan(start),
            };
        }
        const dueTime: string | null =
            spot.zone === 'time'
                ? minuteToTime(spot.minute)
                : spot.zone === 'day'
                  ? (task.due_time ?? null)
                  : null;
        const span = dueSpan(spot.date, dueTime);
        return (
            span && {
                // The server drops the time unless it is sent with the date.
                changes: { due_date: spot.date, due_time: dueTime },
                span,
            }
        );
    };

    const movedEvent = (
        event: CalendarRangeEvent,
        spot: DropSpot
    ): { times: EventTimes; span: Span } | null => {
        if (spot.zone === 'list') return null;
        const minute =
            spot.zone === 'time'
                ? spot.minute
                : spot.zone === 'all-day'
                  ? null
                  : undefined;
        const times = movedTimes(event, localDate(spot.date), minute);
        if (!times) return null;
        if (event.all_day) {
            return {
                times,
                span: {
                    start: localDate(spot.date),
                    end: localDate(spot.date, MINUTES_PER_DAY),
                    allDay: true,
                },
            };
        }
        const from = event.start_minute ?? 0;
        const start = minute ?? from;
        return {
            times,
            span: {
                start: localDate(spot.date, start),
                end: localDate(
                    spot.date,
                    start + (event.end_minute ?? from) - from
                ),
                allDay: false,
            },
        };
    };

    // The work time a spot stands for: the length that was planned or
    // estimated, and a start that keeps it inside the day.
    const movedWork = (id: string, spot: DropSpot) => {
        if (spot.zone !== 'time' && spot.zone !== 'day') return null;
        const block = workBlock(id);
        const taskUid =
            block?.task_uid ??
            (id.startsWith(UNSCHEDULED_PREFIX)
                ? id.slice(UNSCHEDULED_PREFIX.length)
                : null);
        if (!taskUid) return null;
        const duration =
            block?.duration_minutes ??
            (unscheduled.find((task) => task.uid === taskUid)
                ?.estimated_minutes ||
                DEFAULT_DURATION);
        const wanted = spot.zone === 'time' ? spot.minute : block?.start_minute;
        if (wanted === undefined) return null;
        return {
            taskUid,
            date: spot.date,
            minute: Math.max(0, Math.min(wanted, MINUTES_PER_DAY - duration)),
            duration,
            fromDate: block?.date,
        };
    };

    // Where an item would be if it were let go here, or null when it can't.
    const landing = (id: string, spot: DropSpot): Span | null => {
        if (id.startsWith('feed-')) {
            const event = feedEvents.find((e) => feedEventId(e) === id);
            return (event && movedEvent(event, spot)?.span) ?? null;
        }
        if (id.startsWith('task-')) return movedTask(id, spot)?.span ?? null;
        const work = movedWork(id, spot);
        if (!work) return null;
        const start = freeStart(
            work.taskUid,
            work.date,
            work.minute,
            work.duration
        );
        return start === null
            ? null
            : {
                  start: localDate(work.date, start),
                  end: localDate(work.date, start + work.duration),
                  allDay: false,
              };
    };

    const saveMovedTask = async (
        id: string,
        { changes, span }: { changes: Partial<Task>; span: Span }
    ) => {
        const before = taskOfDate(id);
        const shownBefore = events.find((event) => event.id === id);
        const show = (task: any, event?: Partial<CalendarEvent>) => {
            setAllTasks((all) =>
                all.map((item) => (item.id === before.id ? task(item) : item))
            );
            setEvents((all) =>
                all.map((item) =>
                    item.id === id ? { ...item, ...event } : item
                )
            );
        };
        show((task: any) => ({ ...task, ...changes }), span);
        try {
            await updateTask(before.uid, changes);
            // Later repeats count from the due date that just moved.
            if (isRepeating(before)) void reloadRepeats();
        } catch (error) {
            // Offline, the change is kept on this device and sent later.
            if (!(error instanceof OfflineQueuedError)) {
                show(() => before, shownBefore);
                void loadTasks();
            }
            showErrorToast(
                t(
                    'errors.changeNotSaved',
                    "Couldn't save your change. Try again."
                ),
                error
            );
        }
    };

    const handleDrop = ({ id }: DragItem, spot: DropSpot) => {
        const block = workBlock(id);
        if (spot.zone === 'list') {
            if (block && !block.done) void remove(block.date, block.task_uid);
            return;
        }
        // Let go where it already was.
        const shown = calendarEvents.find((event) => event.id === id);
        const span = landing(id, spot);
        if (
            shown &&
            span &&
            isAllDay(shown) === !!span.allDay &&
            shown.start.getTime() === span.start.getTime()
        ) {
            return;
        }
        if (id.startsWith('feed-')) {
            const event = feedEvents.find((e) => feedEventId(e) === id);
            const moved = event && movedEvent(event, spot);
            if (moved) void changeEventTimes(event, moved.times, moved.span);
            return;
        }
        if (id.startsWith('task-')) {
            const moved = movedTask(id, spot);
            if (moved) void saveMovedTask(id, moved);
            return;
        }
        const work = movedWork(id, spot);
        if (work) void place(work);
    };

    const { drag, startDrag, placeChip } = useCalendarDrag(handleDrop);

    const handleDragStart = (e: React.PointerEvent, event: CalendarEvent) => {
        if (!isDraggable(event)) return;
        startDrag(
            e,
            { id: event.id, title: event.title },
            isAllDay(event)
                ? 0
                : e.clientY - e.currentTarget.getBoundingClientRect().top
        );
    };

    // Where a resized block or event ends: never shorter than a quarter hour,
    // and work time stops at the next block.
    const resizedEnd = (event: CalendarEvent, minutes: number): Date => {
        const block = workBlock(event.id);
        const length = (event.end.getTime() - event.start.getTime()) / 60000;
        let wanted = Math.max(MIN_DURATION, length + minutes);
        if (block) {
            const next = Math.min(
                MINUTES_PER_DAY,
                ...busy
                    .filter(
                        (taken) =>
                            taken.date === block.date &&
                            taken.start_minute > block.start_minute
                    )
                    .map((taken) => taken.start_minute)
            );
            wanted = Math.min(wanted, next - block.start_minute);
        }
        return new Date(event.start.getTime() + wanted * 60000);
    };

    const handleEventResize = (eventId: string, minutes: number) => {
        const shown = calendarEvents.find((event) => event.id === eventId);
        if (!shown) return;
        const end = resizedEnd(shown, minutes);
        const change = (end.getTime() - shown.end.getTime()) / 60000;
        if (change === 0) return;
        const block = workBlock(eventId);
        if (block) {
            void place({
                taskUid: block.task_uid,
                date: block.date,
                minute: block.start_minute,
                duration: block.duration_minutes + change,
                fromDate: block.date,
            });
            return;
        }
        const event = feedEvents.find((e) => feedEventId(e) === eventId);
        if (event) {
            void changeEventTimes(event, resizedTimes(event, change), {
                start: shown.start,
                end,
                allDay: false,
            });
        }
    };

    const draggingId = drag?.item.id ?? null;
    const preview = drag?.spot ? landing(drag.item.id, drag.spot) : null;
    // A planned task held over the list shows where it would go in it.
    const heldBlock =
        drag?.spot?.zone === 'list' ? workBlock(drag.item.id) : undefined;
    const incoming = heldBlock && !heldBlock.done ? heldBlock.task : null;
    const draggedFromList = !!draggingId?.startsWith(UNSCHEDULED_PREFIX);

    // What the views draw: everything where it is, except that what is being
    // dragged or resized is already where it would end up.
    const shownEvents = calendarEvents.map((event) => {
        if (event.id === draggingId)
            return { ...event, ...(preview ?? { faded: true }) };
        if (stretch.minutes !== 0 && event.id === stretch.id) {
            return { ...event, end: resizedEnd(event, stretch.minutes) };
        }
        return event;
    });
    if (drag && preview && draggedFromList) {
        shownEvents.push({ ...drag.item, ...preview, type: 'work' });
    }
    const dragProps = {
        draggingId,
        onDragStart: handleDragStart,
    };
    const resizeProps = {
        onEventResize: handleEventResize,
        onEventResizePreview: (id: string, minutes: number) =>
            setStretch((current) =>
                current.id === id && current.minutes === minutes
                    ? current
                    : { id, minutes }
            ),
    };

    return (
        <div className="h-full flex flex-col px-4 sm:px-6 lg:px-8 pt-4">
            <div className="w-full max-w-7xl mx-auto flex-1 flex flex-col min-h-0">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
                    <div>
                        <h2 className="text-2xl font-normal dark:text-white">
                            {t('sidebar.calendar')}
                        </h2>
                        <span className="text-sm text-gray-400 dark:text-gray-500">
                            {formatDate(currentDate, 'monthYear')}
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {/* View selector */}
                        <div className="flex rounded-lg bg-gray-100 dark:bg-gray-800 p-0.5 border border-gray-200 dark:border-gray-600">
                            {VIEWS.map((viewType) => (
                                <button
                                    key={viewType}
                                    onClick={() => setView(viewType)}
                                    className={`px-3 py-1.5 text-sm font-medium capitalize rounded-md transition-all duration-150 ${
                                        view === viewType
                                            ? 'bg-white dark:bg-gray-600 text-gray-900 dark:text-gray-100 shadow-sm'
                                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                                    }`}
                                >
                                    {viewType === 'agenda'
                                        ? t('calendar.agenda', 'Agenda')
                                        : t(`calendar.${viewType}`)}
                                </button>
                            ))}
                        </div>

                        {/* Navigation */}
                        <button
                            onClick={() => navigateView('prev')}
                            className="p-2 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 hover:shadow-sm transition-all"
                        >
                            <ChevronLeftIcon className="h-4 w-4 text-gray-600 dark:text-gray-300" />
                        </button>

                        <button
                            onClick={goToToday}
                            className="px-3 py-1.5 text-sm font-medium bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                        >
                            {t('calendar.today')}
                        </button>

                        <button
                            onClick={() => navigateView('next')}
                            className="p-2 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 hover:shadow-sm transition-all"
                        >
                            <ChevronRightIcon className="h-4 w-4 text-gray-600 dark:text-gray-300" />
                        </button>
                    </div>
                </div>

                {/* Area, and which connected calendars show */}
                <div className="flex flex-wrap items-center gap-2 mb-4">
                    {!focus && areas.length > 0 && (
                        <select
                            value={areaUid}
                            onChange={(e) => setAreaUid(e.target.value)}
                            aria-label={t('calendar.areaFilter', 'Area')}
                            className={FORM.select}
                        >
                            <option value="">
                                {t('calendar.allAreas', 'All areas')}
                            </option>
                            {areas.map((area) => (
                                <option key={area.uid} value={area.uid}>
                                    {area.name}
                                </option>
                            ))}
                        </select>
                    )}
                    {connectedCalendars.map((feed) => (
                        <CalendarChip
                            key={feed.uid}
                            name={feed.name}
                            color={feed.color}
                            shown={feed.show_on_calendar}
                            onToggle={() =>
                                void ('selected' in feed
                                    ? toggleGoogleCalendar(
                                          feed.uid,
                                          !feed.show_on_calendar
                                      )
                                    : toggleFeed(feed))
                            }
                        />
                    ))}
                    {birthday && (
                        <CalendarChip
                            name={t('calendar.birthdays', 'Birthdays')}
                            color={birthday.color}
                            shown={showBirthdays}
                            onToggle={toggleBirthdays}
                        />
                    )}
                    <button
                        type="button"
                        onClick={() => setIsManagerOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200 transition-colors"
                    >
                        <Cog6ToothIcon className="h-4 w-4" />
                        {t('calendar.manageCalendars', 'Calendars')}
                    </button>
                    {view !== 'agenda' && (
                        <CalendarKey events={calendarEvents} />
                    )}
                    {onGrid && (
                        <button
                            type="button"
                            aria-pressed={showUnscheduled}
                            onClick={toggleUnscheduled}
                            className="ml-auto hidden rounded-full px-3 py-1 text-sm text-gray-600 transition-colors hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800 lg:block"
                        >
                            {showUnscheduled
                                ? t(
                                      'calendar.hideUnscheduled',
                                      'Hide Task List'
                                  )
                                : t(
                                      'calendar.showUnscheduled',
                                      'Show Task List'
                                  )}
                        </button>
                    )}
                    {google.account?.needs_relink && (
                        <span className="text-xs text-amber-700 dark:text-amber-400">
                            {t(
                                'google.relinkNotice',
                                'Google stopped accepting the link.'
                            )}{' '}
                            <button
                                type="button"
                                onClick={() => setIsManagerOpen(true)}
                                className="font-medium underline"
                            >
                                {t('google.relink', 'Link Again')}
                            </button>
                        </span>
                    )}
                    {failedFeedNames.length > 0 && (
                        <span className="text-xs text-amber-600 dark:text-amber-400">
                            {t(
                                'calendar.feedError',
                                "Couldn't load {{names}}. Check the calendar's address.",
                                { names: failedFeedNames.join(', ') }
                            )}
                        </span>
                    )}
                </div>

                {/* Loading indicator */}
                {isLoadingTasks && (
                    <span role="status" className="sr-only">
                        {t('calendar.loadingTasks', 'Loading tasks…')}
                    </span>
                )}

                {/* Calendar view */}
                <div
                    className={`flex flex-1 gap-4 overflow-hidden min-h-0 transition-opacity ${isLoadingTasks ? 'opacity-60' : ''}`}
                >
                    <div className="h-full min-w-0 flex-1">
                        {view === 'month' && (
                            <CalendarMonthView
                                currentDate={currentDate}
                                events={shownEvents}
                                onDateClick={handleDateClick}
                                onEventClick={handleEventClick}
                                onComplete={completeEvent}
                                onShowDay={(day) => {
                                    setCurrentDate(day);
                                    setView('day');
                                }}
                                {...dragProps}
                            />
                        )}
                        {view === 'week' && (
                            <CalendarWeekView
                                currentDate={currentDate}
                                events={shownEvents}
                                onDateClick={handleDateClick}
                                onEventClick={handleEventClick}
                                onComplete={completeEvent}
                                onTimeSlotClick={handleTimeSlotClick}
                                {...dragProps}
                                {...resizeProps}
                            />
                        )}
                        {view === 'day' && (
                            <CalendarDayView
                                currentDate={currentDate}
                                events={shownEvents}
                                onEventClick={handleEventClick}
                                onComplete={completeEvent}
                                onTimeSlotClick={handleTimeSlotClick}
                                {...dragProps}
                                {...resizeProps}
                            />
                        )}
                        {view === 'agenda' && (
                            <CalendarAgendaView
                                currentDate={currentDate}
                                events={shownEvents}
                                onEventClick={handleEventClick}
                                onDateClick={handleDateClick}
                                onComplete={completeEvent}
                            />
                        )}
                    </div>
                    {onGrid && showUnscheduled && (
                        <UnscheduledTasks
                            tasks={
                                incoming
                                    ? withUnscheduled(unscheduled, incoming)
                                    : unscheduled
                            }
                            draggingUid={
                                draggedFromList && draggingId
                                    ? draggingId.slice(
                                          UNSCHEDULED_PREFIX.length
                                      )
                                    : null
                            }
                            incomingUid={incoming?.uid ?? null}
                            onDragStart={(e, task) =>
                                startDrag(e, {
                                    id: `${UNSCHEDULED_PREFIX}${task.uid}`,
                                    title: task.name,
                                })
                            }
                            onOpen={openTaskPanel}
                            onComplete={(uid) => void completeTask(uid)}
                        />
                    )}
                </div>

                {/* Away from any slot, the name follows the pointer. */}
                {drag && !preview && (
                    <div
                        ref={placeChip}
                        aria-hidden="true"
                        className="pointer-events-none fixed left-0 top-0 z-50 max-w-[14rem] truncate rounded-lg border border-blue-300 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-900 shadow-lg dark:border-blue-500/60 dark:bg-blue-950 dark:text-blue-100"
                    >
                        {drag.item.title}
                    </div>
                )}

                {slot && (
                    <AddToCalendarDialog
                        day={slot.day}
                        minute={slot.minute}
                        projects={projects}
                        unscheduled={unscheduled}
                        onCreate={handleCreateTask}
                        onSchedule={(taskUid, minute, duration) =>
                            place({
                                taskUid,
                                date: format(slot.day, 'yyyy-MM-dd'),
                                minute,
                                duration,
                            })
                        }
                        google={google}
                        onCreateEvent={createEvent}
                        onClose={() => setSlot(null)}
                    />
                )}

                {openEvent &&
                    (openEvent.can_edit ? (
                        <EventDialog
                            event={openEvent}
                            onSaved={reloadEvents}
                            onError={showEventError}
                            onClose={() => setOpenEvent(null)}
                        />
                    ) : (
                        <EventDetailsDialog
                            event={openEvent}
                            onClose={() => setOpenEvent(null)}
                        />
                    ))}

                {pendingMove && (
                    <EventScopeDialog
                        action="save"
                        title={pendingMove.event.title}
                        repeats={!!pendingMove.event.series_id}
                        hasGuests={!!pendingMove.event.has_guests}
                        onConfirm={async (scope, notify) => {
                            await saveEventTimes(
                                pendingMove.event,
                                pendingMove.times,
                                scope,
                                notify
                            );
                            setPendingMove(null);
                        }}
                        onClose={() => {
                            releaseEvents([feedEventId(pendingMove.event)]);
                            setPendingMove(null);
                        }}
                    />
                )}

                {openBlock && (
                    <WorkTimeDialog
                        block={openBlock}
                        onSave={(minute, duration) =>
                            place({
                                taskUid: openBlock.task_uid,
                                date: openBlock.date,
                                minute,
                                duration,
                                fromDate: openBlock.date,
                            })
                        }
                        onRemove={() =>
                            remove(openBlock.date, openBlock.task_uid)
                        }
                        onOpenTask={() => {
                            setOpenBlock(null);
                            openTaskPanel(openBlock.task_uid);
                        }}
                        onClose={() => setOpenBlock(null)}
                    />
                )}

                {isManagerOpen && (
                    <CalendarsModal
                        feeds={feeds}
                        loading={feedsLoading}
                        onFeedsChange={(update) => setFeeds(update)}
                        google={google}
                        onGoogleChange={setGoogle}
                        onClose={() => setIsManagerOpen(false)}
                    />
                )}

                {selectedTask && (
                    <TaskEventModal
                        isOpen={isEventDetailModalOpen}
                        onClose={() => {
                            setIsEventDetailModalOpen(false);
                            setSelectedTask(null);
                        }}
                        task={selectedTask}
                        repeatDay={selectedRepeat}
                        workTime={blocks.filter(
                            (block) =>
                                block.task_uid === selectedTask.uid &&
                                !block.done
                        )}
                        onEditTask={handleEditTask}
                    />
                )}
            </div>
        </div>
    );
};

interface CalendarsModalProps {
    feeds: CalendarFeed[];
    loading: boolean;
    onFeedsChange: (update: (feeds: CalendarFeed[]) => CalendarFeed[]) => void;
    google: GoogleOverview;
    onGoogleChange: (overview: GoogleOverview) => void;
    onClose: () => void;
}

const CalendarsModal: React.FC<CalendarsModalProps> = ({
    feeds,
    loading,
    onFeedsChange,
    google,
    onGoogleChange,
    onClose,
}) => {
    const { t } = useTranslation();

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    return (
        <div
            className="fixed inset-0 bg-black/40 flex items-center justify-center z-40 p-4"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={t('calendar.manageCalendars', 'Calendars')}
                className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-start justify-between p-5 pb-2">
                    <div className="pr-3">
                        <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                            {t('calendar.manageCalendars', 'Calendars')}
                        </h3>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                            {t(
                                'calendar.manageDescription',
                                'Choose which calendars appear here.'
                            )}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t('calendar.close', 'Close')}
                        className="shrink-0 p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    >
                        <XMarkIcon className="w-4 h-4" />
                    </button>
                </div>
                <div className="p-5 pt-3">
                    <GoogleCalendars
                        overview={google}
                        onChange={onGoogleChange}
                        onFeedRemoved={(uid) =>
                            onFeedsChange((current) =>
                                current.filter((feed) => feed.uid !== uid)
                            )
                        }
                    />
                    <CalendarFeedsManager
                        feeds={feeds}
                        loading={loading}
                        onFeedsChange={onFeedsChange}
                    />
                </div>
            </div>
        </div>
    );
};

interface TaskEventModalProps {
    isOpen: boolean;
    task: Task;
    // Set when a later repeat was clicked, not the task itself.
    repeatDay: string | null;
    // The work time set aside for the task around the dates in view.
    workTime: WorkBlock[];
    onClose: () => void;
    onEditTask: () => void;
}

const TaskEventModal: React.FC<TaskEventModalProps> = ({
    isOpen,
    task,
    repeatDay,
    workTime,
    onClose,
    onEditTask,
}) => {
    const { t } = useTranslation();
    const dueDay = repeatDay ?? task.due_date;

    if (!isOpen) return null;

    const priorityConfig = {
        high: {
            label: t('calendar.high', 'high'),
            className:
                'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
        },
        medium: {
            label: t('calendar.medium', 'medium'),
            className:
                'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300',
        },
        low: {
            label: t('calendar.low', 'low'),
            className:
                'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400',
        },
    };

    const blueBadge =
        'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300';
    const grayBadge =
        'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400';
    const statusBadges: Record<
        TaskStatusString,
        { label: string; className: string }
    > = {
        not_started: {
            label: t('task.status.notStarted', 'Not Started'),
            className: blueBadge,
        },
        planned: {
            label: t('task.status.planned', 'Planned'),
            className: blueBadge,
        },
        in_progress: {
            label: t('task.status.inProgress', 'In Progress'),
            className: blueBadge,
        },
        waiting: {
            label: t('task.status.waiting', 'Waiting'),
            className:
                'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300',
        },
        done: {
            label: t('task.status.done', 'Done'),
            className:
                'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
        },
        cancelled: {
            label: t('task.status.cancelled', 'Cancelled'),
            className:
                'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
        },
        archived: {
            label: t('task.status.archived', 'Archived'),
            className: grayBadge,
        },
    };
    const statusBadge =
        statusBadges[getStatusString(task.status)] || statusBadges.not_started;

    return (
        <div
            className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                className="bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 w-full max-w-sm max-h-[90vh] flex flex-col"
                onClick={(event) => event.stopPropagation()}
            >
                {/* Header */}
                <div className="shrink-0 flex items-start justify-between p-5 pb-4">
                    <div className="flex-1 min-w-0 pr-3">
                        <p className="text-xs font-semibold text-gray-400 dark:text-gray-500 mb-1.5">
                            {t('calendar.task', 'Task')}
                        </p>
                        <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 leading-snug break-words line-clamp-4">
                            {task.name || `Task ${task.id}`}
                        </h3>
                    </div>
                    <button
                        onClick={onClose}
                        className="shrink-0 p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    >
                        <XMarkIcon className="w-4 h-4" />
                    </button>
                </div>

                <div className="min-h-0 overflow-y-auto">
                    {/* Pills row */}
                    <div className="flex items-center gap-2 px-5 pb-4 flex-wrap">
                        <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${statusBadge.className}`}
                        >
                            {statusBadge.label}
                        </span>
                        {task.priority && task.priority in priorityConfig && (
                            <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${priorityConfig[task.priority as keyof typeof priorityConfig].className}`}
                            >
                                {
                                    priorityConfig[
                                        task.priority as keyof typeof priorityConfig
                                    ].label
                                }
                            </span>
                        )}
                    </div>

                    {/* Metadata */}
                    <div className="px-5 pb-4 space-y-3">
                        {dueDay && parseDateString(dueDay) && (
                            <div className="flex items-center gap-2.5 text-sm text-gray-600 dark:text-gray-300">
                                <KindIcon
                                    kind="due"
                                    className="w-4 h-4 text-gray-400 dark:text-gray-500"
                                />
                                <span>
                                    {t('calendar.dueOn', 'Due {{date}}', {
                                        date: formatDate(
                                            parseDateString(dueDay) as Date,
                                            'medium'
                                        ),
                                    })}
                                    {task.due_time &&
                                        `, ${formatClock(task.due_time)}`}
                                </span>
                            </div>
                        )}
                        {workTime.map((block) => (
                            <div
                                key={block.date}
                                className="flex items-center gap-2.5 text-sm text-gray-600 dark:text-gray-300"
                            >
                                <KindIcon
                                    kind="work"
                                    className="w-4 h-4 text-gray-400 dark:text-gray-500"
                                />
                                <span>
                                    {t(
                                        'calendar.workTimeOn',
                                        'Work time on {{date}}',
                                        {
                                            date: formatDate(
                                                localDate(block.date),
                                                'medium'
                                            ),
                                        }
                                    )}
                                    {`, ${formatClock(minuteToTime(block.start_minute))}`}
                                </span>
                            </div>
                        ))}
                        {repeatDay && (
                            <div className="flex items-start gap-2.5 text-sm text-gray-600 dark:text-gray-300">
                                <ArrowPathIcon className="w-4 h-4 mt-0.5 text-gray-400 dark:text-gray-500 shrink-0" />
                                <span>
                                    {t(
                                        'calendar.repeatNote',
                                        'This is a later repeat. The task moves on to its next date each time you complete it, and changes to it apply to every repeat.'
                                    )}
                                </span>
                            </div>
                        )}
                        {task.defer_until && (
                            <div className="flex items-center gap-2.5 text-sm text-gray-600 dark:text-gray-300">
                                <PauseCircleIcon className="w-4 h-4 text-gray-400 dark:text-gray-500 shrink-0" />
                                <span>
                                    {t('calendar.deferred', 'Deferred until')}{' '}
                                    {formatDate(
                                        new Date(task.defer_until),
                                        'medium'
                                    )}
                                </span>
                            </div>
                        )}
                        {task.Project?.name && (
                            <div className="flex items-center gap-2.5 text-sm text-gray-600 dark:text-gray-300">
                                <FolderIcon className="w-4 h-4 text-gray-400 dark:text-gray-500 shrink-0" />
                                <span>{task.Project.name}</span>
                            </div>
                        )}
                        {task.tags && task.tags.length > 0 && (
                            <div className="flex items-start gap-2.5 text-sm text-gray-600 dark:text-gray-300">
                                <TagIcon className="w-4 h-4 text-gray-400 dark:text-gray-500 shrink-0 mt-0.5" />
                                <span className="flex flex-wrap gap-1">
                                    {task.tags.map((tag: any) => (
                                        <span
                                            key={tag.id || tag.name}
                                            className="text-xs bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 px-1.5 py-0.5 rounded"
                                        >
                                            {tag.name}
                                        </span>
                                    ))}
                                </span>
                            </div>
                        )}
                        {task.note && (
                            <p className="text-sm text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-700/50 rounded-lg p-3 leading-relaxed whitespace-pre-wrap break-words">
                                {task.note}
                            </p>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="shrink-0 flex items-center justify-between px-5 py-4 border-t border-gray-100 dark:border-gray-700">
                    <Link
                        to="/tasks"
                        className="inline-flex items-center gap-1.5 text-xs text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                    >
                        <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5" />
                        {t('calendar.goToTasks', 'Go to Tasks')}
                    </Link>
                    <button
                        onClick={onEditTask}
                        className="px-4 py-1.5 text-sm font-medium bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                    >
                        {t('calendar.editTask', 'Open Task')}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default Calendar;
