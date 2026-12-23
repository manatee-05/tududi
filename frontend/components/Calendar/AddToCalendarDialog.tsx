import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import { Project } from '../../entities/Project';
import { CalendarTask } from '../../utils/workTimeService';
import { FORM } from '../../constants/formClasses';
import DurationChips from '../DailyPlan/DurationChips';
import { DEFAULT_DURATION } from '../DailyPlan/planUtils';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';
import TimeInput from '../Shared/TimeInput';
import { minuteToTime, taskDetails, timeToMinute } from './calendarLayout';

type Locale = NonNullable<Parameters<typeof format>[2]>['locale'];

export interface NewCalendarTask {
    name: string;
    projectUid: string | null;
    minute: number | null;
    // The length of the work time, or null when the time is the due time.
    duration: number | null;
}

interface AddToCalendarDialogProps {
    day: Date;
    // Null when a whole day was clicked, in the month view.
    minute: number | null;
    locale: Locale;
    projects: Project[];
    unscheduled: CalendarTask[];
    onCreate: (task: NewCalendarTask) => Promise<boolean>;
    onSchedule: (
        taskUid: string,
        minute: number,
        duration: number
    ) => Promise<boolean>;
    onClose: () => void;
}

const MAX_MATCHES = 50;

// Opens on a click in an empty part of the calendar: a new task there, or
// work time for a task that already exists.
const AddToCalendarDialog: React.FC<AddToCalendarDialogProps> = ({
    day,
    minute,
    locale,
    projects,
    unscheduled,
    onCreate,
    onSchedule,
    onClose,
}) => {
    const { t, i18n } = useTranslation();
    const [tab, setTab] = useState<'new' | 'existing'>('new');
    const [name, setName] = useState('');
    const [projectUid, setProjectUid] = useState('');
    const [meaning, setMeaning] = useState<'work' | 'due'>(
        minute === null ? 'due' : 'work'
    );
    const [time, setTime] = useState(
        minute === null ? '' : minuteToTime(minute)
    );
    const [duration, setDuration] = useState(DEFAULT_DURATION);
    const [search, setSearch] = useState('');
    const [chosen, setChosen] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const isWork = tab === 'existing' || meaning === 'work';
    const start = timeToMinute(time);
    const ready =
        (tab === 'new' ? !!name.trim() : !!chosen) &&
        (!isWork || start !== null);

    const matches = unscheduled
        .filter((task) =>
            `${task.name} ${task.project?.name ?? ''}`
                .toLowerCase()
                .includes(search.trim().toLowerCase())
        )
        .slice(0, MAX_MATCHES);

    const submit = async () => {
        if (!ready || busy) return;
        setBusy(true);
        const saved =
            tab === 'existing'
                ? await onSchedule(chosen as string, start as number, duration)
                : await onCreate({
                      name: name.trim(),
                      projectUid: projectUid || null,
                      minute: start,
                      duration: isWork ? duration : null,
                  });
        setBusy(false);
        if (saved) onClose();
    };

    const choice = (selected: boolean) =>
        `flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
            selected
                ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-600 dark:text-gray-100'
                : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-gray-100'
        }`;

    return (
        <Dialog
            title={format(day, 'PPPP', { locale })}
            onClose={onClose}
            size="sm"
            showClose
            locked={busy}
            testId="add-to-calendar"
            onSubmit={(event) => {
                event.preventDefault();
                void submit();
            }}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        {t('common.cancel', 'Cancel')}
                    </Button>
                    <Button type="submit" disabled={!ready || busy}>
                        {t('calendar.add', 'Add')}
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                <div
                    role="tablist"
                    className="flex rounded-lg bg-gray-100 p-0.5 dark:bg-gray-800"
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'new'}
                        onClick={() => setTab('new')}
                        className={choice(tab === 'new')}
                    >
                        {t('calendar.newTask', 'New task')}
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'existing'}
                        onClick={() => setTab('existing')}
                        className={choice(tab === 'existing')}
                    >
                        {t('calendar.existingTask', 'Existing task')}
                    </button>
                </div>

                {tab === 'new' ? (
                    <>
                        <div>
                            <label
                                htmlFor="calendar-task-name"
                                className={`${FORM.label} mb-1.5`}
                            >
                                {t('calendar.taskName', 'Name')}
                            </label>
                            <input
                                id="calendar-task-name"
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                autoComplete="off"
                                autoFocus
                                className={`${FORM.input} w-full`}
                            />
                        </div>
                        <div>
                            <label
                                htmlFor="calendar-task-project"
                                className={`${FORM.label} mb-1.5`}
                            >
                                {t('calendar.project', 'Project')}
                            </label>
                            <select
                                id="calendar-task-project"
                                value={projectUid}
                                onChange={(e) => setProjectUid(e.target.value)}
                                className={`${FORM.select} w-full`}
                            >
                                <option value="">
                                    {t('calendar.noProject', 'No project')}
                                </option>
                                {projects.map((project) => (
                                    <option
                                        key={project.uid}
                                        value={project.uid}
                                    >
                                        {project.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <fieldset>
                            <legend className={`${FORM.label} mb-1.5`}>
                                {t('calendar.timeMeans', 'This time is when')}
                            </legend>
                            <div className="space-y-1.5">
                                {(
                                    [
                                        [
                                            'work',
                                            t(
                                                'calendar.timeIsWork',
                                                'I work on it'
                                            ),
                                        ],
                                        [
                                            'due',
                                            t(
                                                'calendar.timeIsDue',
                                                'It is due'
                                            ),
                                        ],
                                    ] as const
                                ).map(([value, label]) => (
                                    <label
                                        key={value}
                                        className="flex cursor-pointer items-center gap-2"
                                    >
                                        <input
                                            type="radio"
                                            name="calendar-time-means"
                                            checked={meaning === value}
                                            onChange={() => setMeaning(value)}
                                            className="h-4 w-4 accent-blue-600"
                                        />
                                        {label}
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                    </>
                ) : (
                    <div>
                        <label
                            htmlFor="calendar-task-search"
                            className={`${FORM.label} mb-1.5`}
                        >
                            {t(
                                'calendar.searchTasks',
                                'Search tasks without work time'
                            )}
                        </label>
                        <input
                            id="calendar-task-search"
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            autoComplete="off"
                            autoFocus
                            className={`${FORM.input} w-full`}
                        />
                        <div className="mt-2 max-h-48 overflow-y-auto">
                            {matches.map((task) => {
                                const details = taskDetails(
                                    task,
                                    t,
                                    i18n?.language
                                );
                                return (
                                    <label
                                        key={task.uid}
                                        className={`flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 ${
                                            chosen === task.uid
                                                ? 'bg-blue-50 dark:bg-blue-900/30'
                                                : 'hover:bg-gray-100 dark:hover:bg-gray-800'
                                        }`}
                                    >
                                        <input
                                            type="radio"
                                            name="calendar-existing-task"
                                            checked={chosen === task.uid}
                                            onChange={() => {
                                                setChosen(task.uid);
                                                setDuration(
                                                    task.estimated_minutes ||
                                                        DEFAULT_DURATION
                                                );
                                            }}
                                            className="mt-0.5 h-4 w-4 accent-blue-600"
                                        />
                                        <span className="min-w-0">
                                            <span className="block break-words text-gray-900 dark:text-gray-100">
                                                {task.name}
                                            </span>
                                            {details.length > 0 && (
                                                <span className="block text-xs text-gray-500 dark:text-gray-400">
                                                    {details.join(', ')}
                                                </span>
                                            )}
                                        </span>
                                    </label>
                                );
                            })}
                            {matches.length === 0 && (
                                <p className="px-2 py-1.5 text-gray-500 dark:text-gray-400">
                                    {t(
                                        'calendar.noMatchingTasks',
                                        'No tasks found'
                                    )}
                                </p>
                            )}
                        </div>
                    </div>
                )}

                <div>
                    <span className={`${FORM.label} mb-1.5`}>
                        {isWork
                            ? t('calendar.startTime', 'Start time')
                            : t('calendar.dueTime', 'Due time')}
                    </span>
                    <TimeInput
                        value={time}
                        onCommit={setTime}
                        ariaLabel={
                            isWork
                                ? t('calendar.startTime', 'Start time')
                                : t('calendar.dueTime', 'Due time')
                        }
                        className={`${FORM.input} w-32`}
                    />
                </div>
                {isWork && (
                    <div>
                        <span className={`${FORM.label} mb-1.5`}>
                            {t('dailyPlan.duration', 'How long')}
                        </span>
                        <DurationChips
                            value={duration}
                            onChange={setDuration}
                            size="md"
                        />
                    </div>
                )}
            </div>
        </Dialog>
    );
};

export default AddToCalendarDialog;
