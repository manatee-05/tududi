import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FORM } from '../../constants/formClasses';
import { SURFACE } from '../../constants/colorPalette';
import { openTaskPanel } from '../../store/taskPanelStore';
import { getIntlLocale, parseDateString } from '../../utils/dateUtils';
import { ReviewTask, WeeklyReview } from '../../utils/weeklyReviewService';
import { formatMinute } from '../DailyPlan/planUtils';
import Button from '../Shared/Button';
import TaskCheckbox from '../Task/TaskCheckbox';
import { useCompleteTask } from '../Task/useCompleteTask';

interface StepProps {
    review: WeeklyReview;
}

const LIST = `divide-y divide-gray-100 rounded-xl dark:divide-gray-600/60 ${SURFACE.card}`;
const ROW =
    'flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-[15px] text-gray-900 dark:text-gray-100';
const NOTE = 'text-sm text-gray-600 dark:text-gray-300';
const LINK = 'font-medium text-blue-700 hover:underline dark:text-blue-300';

const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <p className={`rounded-xl px-4 py-6 ${SURFACE.card} ${NOTE}`}>{children}</p>
);

const Heading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <h3 className="mb-2 mt-6 text-sm font-semibold text-gray-700 first:mt-0 dark:text-gray-200">
        {children}
    </h3>
);

const TaskName: React.FC<{ task: ReviewTask }> = ({ task }) => {
    const { t } = useTranslation();
    const [done, setDone] = useState(false);
    const [saving, setSaving] = useState(false);
    // The review keeps the list it opened with, so a completed task stays in
    // place, ticked, until an undo.
    const completeTask = useCompleteTask(() => setDone((was) => !was));
    const complete = async () => {
        if (saving) return;
        setSaving(true);
        await completeTask(task.uid);
        setSaving(false);
    };
    return (
        <>
            <TaskCheckbox
                name={task.name}
                checked={done || saving}
                lockedReason={done ? t('tasks.done', 'Done') : undefined}
                onToggle={() => void complete()}
            />
            <button
                type="button"
                onClick={() => openTaskPanel(task.uid)}
                className={`min-w-0 text-left hover:underline ${done ? 'line-through opacity-60' : ''}`}
            >
                {task.name}
            </button>
            {task.project && <span className={NOTE}>{task.project.name}</span>}
        </>
    );
};

const formatDay = (date: string, options: Intl.DateTimeFormatOptions) =>
    (parseDateString(date) as Date).toLocaleDateString(
        getIntlLocale(),
        options
    );

export const InboxStep: React.FC<StepProps> = ({ review }) => {
    const { t } = useTranslation();
    const { count, items } = review.inbox;
    if (count === 0) {
        return (
            <Empty>
                {t('weeklyReview.inbox.empty', 'Your inbox is empty.')}
            </Empty>
        );
    }
    return (
        <>
            <ul className={LIST}>
                {items.map((item) => (
                    <li key={item.uid} className={ROW}>
                        <span className="line-clamp-2 break-words">
                            {item.title}
                        </span>
                    </li>
                ))}
                {count > items.length && (
                    <li className={`${ROW} ${NOTE}`}>
                        {t('weeklyReview.inbox.more', '{{number}} more', {
                            number: count - items.length,
                        })}
                    </li>
                )}
            </ul>
            <Link to="/inbox" className={`mt-4 inline-block text-sm ${LINK}`}>
                {t('weeklyReview.inbox.open', 'Sort Them in the Inbox')}
            </Link>
        </>
    );
};

interface StalledStepProps extends StepProps {
    // Resolves to false when the task could not be saved.
    onAddTask: (projectId: number, name: string) => Promise<boolean>;
}

const NextTask: React.FC<{
    projectName: string;
    onAdd: (name: string) => Promise<boolean>;
}> = ({ projectName, onAdd }) => {
    const { t } = useTranslation();
    const [name, setName] = useState('');
    const [saving, setSaving] = useState(false);
    return (
        <form
            className="mt-1 flex w-full gap-2"
            onSubmit={async (event) => {
                event.preventDefault();
                if (!name.trim()) return;
                setSaving(true);
                if (await onAdd(name.trim())) setName('');
                setSaving(false);
            }}
        >
            <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t(
                    'weeklyReview.stalled.nextTask',
                    'Add the next task'
                )}
                aria-label={t(
                    'weeklyReview.stalled.nextTaskFor',
                    'Next Task for {{name}}',
                    { name: projectName }
                )}
                className={`${FORM.input} min-w-0 flex-1`}
            />
            <Button
                type="submit"
                variant="secondary"
                disabled={saving || !name.trim()}
            >
                {t('weeklyReview.stalled.add', 'Add Task')}
            </Button>
        </form>
    );
};

export const StalledStep: React.FC<StalledStepProps> = ({
    review,
    onAddTask,
}) => {
    const { t } = useTranslation();
    if (review.stalled.length === 0) {
        return (
            <Empty>
                {t(
                    'weeklyReview.stalled.empty',
                    'Every active project has open tasks and moved in the last two weeks.'
                )}
            </Empty>
        );
    }
    return (
        <ul className={LIST}>
            {review.stalled.map((project) => (
                <li key={project.uid} className={ROW}>
                    <Link
                        to={`/project/${project.uid}`}
                        className="min-w-0 hover:underline"
                    >
                        {project.name}
                    </Link>
                    <span className={NOTE}>
                        {project.open_tasks === 0
                            ? t('weeklyReview.stalled.noTasks', 'No open tasks')
                            : t(
                                  'weeklyReview.stalled.quiet',
                                  'No change for {{days}} days',
                                  { days: project.days_quiet }
                              )}
                    </span>
                    {project.open_tasks === 0 && (
                        <NextTask
                            projectName={project.name}
                            onAdd={(name) => onAddTask(project.id, name)}
                        />
                    )}
                </li>
            ))}
        </ul>
    );
};

export const WaitingStep: React.FC<StepProps> = ({ review }) => {
    const { t } = useTranslation();
    const { tasks, projects } = review.waiting;
    const since = (days: number) =>
        days === 0
            ? t('weeklyReview.waiting.today', 'Changed today')
            : days === 1
              ? t('weeklyReview.waiting.yesterday', 'Changed yesterday')
              : t('weeklyReview.waiting.days', 'No change for {{days}} days', {
                    days,
                });
    if (tasks.length + projects.length === 0) {
        return (
            <Empty>
                {t(
                    'weeklyReview.waiting.empty',
                    'No task or project has the status Waiting.'
                )}
            </Empty>
        );
    }
    return (
        <ul className={LIST}>
            {tasks.map((task) => (
                <li key={task.uid} className={ROW}>
                    <TaskName task={task} />
                    <span className={`ml-auto ${NOTE}`}>
                        {since(task.days)}
                    </span>
                </li>
            ))}
            {projects.map((project) => (
                <li key={project.uid} className={ROW}>
                    <Link
                        to={`/project/${project.uid}`}
                        className="min-w-0 hover:underline"
                    >
                        {project.name}
                    </Link>
                    <span className={NOTE}>
                        {t('weeklyReview.waiting.project', 'Project')}
                    </span>
                    <span className={`ml-auto ${NOTE}`}>
                        {since(project.days)}
                    </span>
                </li>
            ))}
        </ul>
    );
};

export const BalanceStep: React.FC<StepProps> = ({ review }) => {
    const { t } = useTranslation();
    const { balance } = review;
    if (balance.length === 0) {
        return (
            <Empty>
                {t(
                    'weeklyReview.balance.empty',
                    'You have no areas. Add areas to see how your time is split.'
                )}{' '}
                <Link to="/areas" className={LINK}>
                    {t('weeklyReview.balance.addArea', 'Add Areas')}
                </Link>
            </Empty>
        );
    }
    const most = Math.max(...balance.map((area) => area.done), 1);
    return (
        <ul className={LIST}>
            {balance.map((area) => (
                <li key={area.uid} className="px-4 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                        <Link
                            to={`/area/${area.uid}`}
                            className="min-w-0 truncate text-[15px] text-gray-900 hover:underline dark:text-gray-100"
                        >
                            {area.name}
                        </Link>
                        <span className={`shrink-0 tabular-nums ${NOTE}`}>
                            {t(
                                'weeklyReview.balance.counts',
                                '{{done}} done, {{open}} open',
                                { done: area.done, open: area.open }
                            )}
                        </span>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-gray-100 dark:bg-gray-600">
                        {area.done > 0 && (
                            <div
                                className="h-2 rounded-full bg-blue-600 dark:bg-blue-400"
                                style={{
                                    width: `${(area.done / most) * 100}%`,
                                }}
                            />
                        )}
                    </div>
                </li>
            ))}
        </ul>
    );
};

export const WeekStep: React.FC<StepProps> = ({ review }) => {
    const { t } = useTranslation();
    const { overdue, days } = review.week;
    return (
        <>
            {overdue.length > 0 && (
                <>
                    <Heading>
                        {t('weeklyReview.week.overdue', 'Overdue')}
                    </Heading>
                    <ul className={LIST}>
                        {overdue.map((task) => (
                            <li key={task.uid} className={ROW}>
                                <TaskName task={task} />
                                <span className="ml-auto text-sm text-red-700 dark:text-red-400">
                                    {formatDay(task.date, {
                                        day: 'numeric',
                                        month: 'short',
                                    })}
                                </span>
                            </li>
                        ))}
                    </ul>
                    <Heading>
                        {t('weeklyReview.week.next', 'Next seven days')}
                    </Heading>
                </>
            )}
            <ul className={LIST}>
                {days.map((day) => (
                    <li
                        key={day.date}
                        className="flex flex-col gap-1 px-4 py-3 text-[15px] text-gray-900 dark:text-gray-100 sm:flex-row sm:gap-4"
                    >
                        <span className="w-36 shrink-0 text-sm font-medium leading-6 text-gray-700 dark:text-gray-200">
                            {formatDay(day.date, {
                                weekday: 'short',
                                day: 'numeric',
                                month: 'short',
                            })}
                        </span>
                        <ul className="min-w-0 flex-1 space-y-1">
                            {day.events.map((event) => (
                                <li
                                    key={event.uid}
                                    className="flex items-baseline gap-2"
                                >
                                    <span
                                        aria-hidden="true"
                                        className="h-2 w-2 shrink-0 rounded-full"
                                        style={{
                                            backgroundColor:
                                                event.color || '#525a69',
                                        }}
                                    />
                                    <span className="min-w-0">
                                        {event.title}
                                    </span>
                                    {!event.all_day &&
                                        event.start_minute !== null && (
                                            <span
                                                className={`shrink-0 ${NOTE}`}
                                            >
                                                {formatMinute(
                                                    event.start_minute
                                                )}
                                            </span>
                                        )}
                                </li>
                            ))}
                            {day.tasks.map((task) => (
                                <li
                                    key={task.uid}
                                    className="flex flex-wrap items-baseline gap-x-3"
                                >
                                    <TaskName task={task} />
                                </li>
                            ))}
                            {day.events.length + day.tasks.length === 0 && (
                                <li className={`leading-6 ${NOTE}`}>
                                    {t('weeklyReview.week.free', 'Free')}
                                </li>
                            )}
                        </ul>
                    </li>
                ))}
            </ul>
            <Link
                to="/calendar"
                className={`mt-4 inline-block text-sm ${LINK}`}
            >
                {t('weeklyReview.week.open', 'Plan Work Time in the Calendar')}
            </Link>
        </>
    );
};

export const GoalsStep: React.FC<StepProps> = ({ review }) => {
    const { t } = useTranslation();
    if (review.goals.length === 0) {
        return (
            <Empty>
                {t('weeklyReview.goals.empty', 'You have no active goals.')}{' '}
                <Link to="/goals" className={LINK}>
                    {t('weeklyReview.goals.open', 'Open Goals')}
                </Link>
            </Empty>
        );
    }
    return (
        <ul className={LIST}>
            {review.goals.map((goal) => (
                <li key={goal.uid} className={ROW}>
                    <Link
                        to={`/goal/${goal.uid}`}
                        className="min-w-0 hover:underline"
                    >
                        {goal.title}
                    </Link>
                    {goal.target_date && (
                        <span
                            className={
                                goal.is_late
                                    ? 'text-sm text-red-700 dark:text-red-400'
                                    : NOTE
                            }
                        >
                            {t('weeklyReview.goals.by', 'by {{date}}', {
                                date: formatDay(goal.target_date, {
                                    day: 'numeric',
                                    month: 'short',
                                    year: 'numeric',
                                }),
                            })}
                        </span>
                    )}
                    <span className={`ml-auto tabular-nums ${NOTE}`}>
                        {goal.open + goal.done === 0
                            ? t('weeklyReview.goals.noTasks', 'No open tasks')
                            : t(
                                  'weeklyReview.goals.counts',
                                  '{{done}} done this week, {{open}} open',
                                  { done: goal.done, open: goal.open }
                              )}
                    </span>
                </li>
            ))}
        </ul>
    );
};
