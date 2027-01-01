import React from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarTask } from '../../utils/workTimeService';
import { formatDuration } from '../DailyPlan/planUtils';
import TaskCheckbox from '../Task/TaskCheckbox';
import { taskDetails } from './calendarLayout';

export const UNSCHEDULED_PREFIX = 'unscheduled-';

interface UnscheduledTasksProps {
    tasks: CalendarTask[];
    // The row being dragged onto the calendar.
    draggingUid: string | null;
    // A planned task held over the list, already among `tasks`.
    incomingUid: string | null;
    onDragStart: (e: React.PointerEvent, task: CalendarTask) => void;
    onOpen: (taskUid: string) => void;
    onComplete: (taskUid: string) => void;
}

const showRow = (row: HTMLElement | null) =>
    row?.scrollIntoView?.({ block: 'nearest' });

// Tasks without work time, beside the week and day views. Dragging one onto
// the grid sets when to work on it, and dragging work time here removes it.
// Its due date does not change.
const UnscheduledTasks: React.FC<UnscheduledTasksProps> = ({
    tasks,
    draggingUid,
    incomingUid,
    onDragStart,
    onOpen,
    onComplete,
}) => {
    const { t, i18n } = useTranslation();

    return (
        <aside
            aria-labelledby="unscheduled-tasks-title"
            data-drop="list"
            className={`hidden w-60 shrink-0 flex-col overflow-hidden rounded-xl border bg-white dark:bg-gray-800 lg:flex ${
                incomingUid
                    ? 'border-blue-500 ring-1 ring-blue-500 dark:border-blue-400 dark:ring-blue-400'
                    : 'border-gray-200 dark:border-gray-600'
            }`}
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
                        'Drag a task onto the calendar to set a time, or back here to remove it.'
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
                        <li
                            key={task.uid}
                            ref={task.uid === incomingUid ? showRow : undefined}
                            className="flex items-start pl-2"
                        >
                            <TaskCheckbox
                                name={task.name}
                                checked={false}
                                onToggle={() => onComplete(task.uid)}
                                className="mt-0.5"
                            />
                            <button
                                type="button"
                                onPointerDown={(e) => onDragStart(e, task)}
                                onClick={() => onOpen(task.uid)}
                                className={`block min-w-0 flex-1 cursor-grab select-none rounded-lg px-2 py-2 text-left hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-gray-700 ${
                                    task.uid === incomingUid
                                        ? 'bg-blue-50 ring-2 ring-inset ring-blue-500 dark:bg-blue-950 dark:ring-blue-400'
                                        : ''
                                } ${task.uid === draggingUid ? 'opacity-40' : ''}`}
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
