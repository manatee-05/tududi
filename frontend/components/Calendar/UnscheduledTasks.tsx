import React from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarTask } from '../../utils/workTimeService';
import { formatDuration } from '../DailyPlan/planUtils';
import TaskCheckbox from '../Task/TaskCheckbox';
import { taskDetails } from './calendarLayout';

export const UNSCHEDULED_PREFIX = 'unscheduled-';

interface UnscheduledTasksProps {
    tasks: CalendarTask[];
    onOpen: (taskUid: string) => void;
    onComplete: (taskUid: string) => void;
}

// Tasks without work time, beside the week and day views. Dragging one onto
// the grid sets when to work on it; its due date does not change.
const UnscheduledTasks: React.FC<UnscheduledTasksProps> = ({
    tasks,
    onOpen,
    onComplete,
}) => {
    const { t, i18n } = useTranslation();

    return (
        <aside
            aria-labelledby="unscheduled-tasks-title"
            className="hidden w-60 shrink-0 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-600 dark:bg-gray-800 lg:flex"
        >
            <div className="border-b border-gray-200 px-3 py-3 dark:border-gray-600">
                <h3
                    id="unscheduled-tasks-title"
                    className="text-sm font-semibold text-gray-900 dark:text-gray-100"
                >
                    {t('calendar.unscheduled', 'No Work Time')}
                </h3>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                    {t(
                        'calendar.unscheduledHint',
                        'Drag a task onto the calendar'
                    )}
                </p>
            </div>
            <ul className="flex-1 overflow-y-auto p-1.5">
                {tasks.map((task) => {
                    const details = [
                        ...taskDetails(task, t, i18n?.language),
                        task.estimated_minutes
                            ? formatDuration(task.estimated_minutes)
                            : '',
                    ].filter(Boolean);
                    return (
                        <li key={task.uid} className="flex items-start pl-2">
                            <TaskCheckbox
                                name={task.name}
                                checked={false}
                                onToggle={() => onComplete(task.uid)}
                                className="mt-0.5"
                            />
                            <button
                                type="button"
                                draggable
                                onDragStart={(e) => {
                                    e.dataTransfer.effectAllowed = 'move';
                                    e.dataTransfer.setData(
                                        'text/plain',
                                        `${UNSCHEDULED_PREFIX}${task.uid}`
                                    );
                                }}
                                onClick={() => onOpen(task.uid)}
                                className="block min-w-0 flex-1 cursor-grab rounded-lg px-2 py-2 text-left hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:cursor-grabbing dark:hover:bg-gray-700"
                            >
                                <span className="line-clamp-2 break-words text-sm text-gray-900 dark:text-gray-100">
                                    {task.name}
                                </span>
                                {details.length > 0 && (
                                    <span className="mt-0.5 block truncate text-xs text-gray-500 dark:text-gray-400">
                                        {details.join(', ')}
                                    </span>
                                )}
                            </button>
                        </li>
                    );
                })}
                {tasks.length === 0 && (
                    <li className="px-2 py-3 text-sm text-gray-500 dark:text-gray-400">
                        {t(
                            'calendar.unscheduledEmpty',
                            'Every open task here has work time.'
                        )}
                    </li>
                )}
            </ul>
        </aside>
    );
};

export default UnscheduledTasks;
