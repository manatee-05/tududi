import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PlusIcon } from '@heroicons/react/24/outline';
import { Task } from '../../entities/Task';
import { Project } from '../../entities/Project';
import { isTaskDone } from '../../constants/taskStatus';
import { buttonClass } from '../../constants/formClasses';
import TaskRow from '../Task/TaskRow';
import { TASK_SHEET_CLASS } from '../Task/taskSheet';
import TodaySection from './TodaySection';

const FIRST_ROWS = 8;

interface TodayTaskListProps {
    title: string;
    tasks: Task[];
    projects: Project[];
    alert?: boolean;
    // How many rows show before "Show More". 0 keeps the list folded.
    firstRows?: number;
    onTaskUpdate: (task: Task) => Promise<void>;
    onTaskDelete: (taskUid: string) => Promise<void>;
    // Offers "Add to Today" on each row.
    onAdd?: (task: Task) => void;
    testId: string;
}

const TodayTaskList: React.FC<TodayTaskListProps> = ({
    title,
    tasks,
    projects,
    alert,
    firstRows = FIRST_ROWS,
    onTaskUpdate,
    onTaskDelete,
    onAdd,
    testId,
}) => {
    const { t } = useTranslation();
    const [expanded, setExpanded] = useState(false);
    if (tasks.length === 0) return null;

    const shown = expanded ? tasks : tasks.slice(0, firstRows);
    const hidden = tasks.length - shown.length;
    const addLabel = t('dailyPlan.addToToday', 'Add to Today');
    const open = tasks.filter((task) => !isTaskDone(task.status)).length;

    return (
        <TodaySection title={title} count={open} alert={alert} testId={testId}>
            {shown.length > 0 && (
                <div className={TASK_SHEET_CLASS}>
                    {shown.map((task) => (
                        <div key={task.uid} className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                                <TaskRow
                                    task={task}
                                    projects={projects}
                                    onTaskUpdate={onTaskUpdate}
                                    onTaskCompletionToggle={(updated) => {
                                        void onTaskUpdate(updated);
                                    }}
                                    onTaskDelete={onTaskDelete}
                                    compact
                                    saveStatusChanges
                                />
                            </div>
                            {onAdd && (
                                // Icon only on phones, so the title keeps the
                                // row's width.
                                <button
                                    type="button"
                                    onClick={() => onAdd(task)}
                                    aria-label={`${addLabel}: ${task.name}`}
                                    title={addLabel}
                                    className="mt-1.5 inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-blue-900/30"
                                    data-testid={`add-${task.uid}`}
                                >
                                    <PlusIcon className="h-4 w-4" />
                                    <span className="hidden sm:inline">
                                        {addLabel}
                                    </span>
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}
            {(hidden > 0 || expanded) && tasks.length > firstRows && (
                <button
                    type="button"
                    onClick={() => setExpanded((value) => !value)}
                    aria-expanded={expanded}
                    className={`${buttonClass('ghost')} self-start`}
                    data-testid={`${testId}-toggle`}
                >
                    {expanded
                        ? t('dailyPlan.showFewer', 'Show Fewer')
                        : t('dailyPlan.showRest', 'Show {{count}} More', {
                              count: hidden,
                          })}
                </button>
            )}
        </TodaySection>
    );
};

export default TodayTaskList;
