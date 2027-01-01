import React from 'react';
import { useTranslation } from 'react-i18next';
import { Task } from '../../entities/Task';
import { Project } from '../../entities/Project';
import { DailyPlanItem } from '../../utils/dailyPlanService';
import TaskRow from '../Task/TaskRow';
import TaskCheckbox from '../Task/TaskCheckbox';
import { TASK_SHEET_CLASS } from '../Task/taskSheet';
import { intlLocale } from './planUtils';

export interface PlannedTaskProps {
    item: DailyPlanItem;
    projects: Project[];
    onTaskUpdate: (task: Task) => Promise<void>;
    // Called with the saved task after its checkbox is toggled.
    onTaskComplete: (task: Task) => void;
    onTaskDelete: (taskUid: string) => Promise<void>;
}

// One task picked for today or given work time today, as a one-row sheet.
const PlannedTask: React.FC<PlannedTaskProps> = ({
    item,
    projects,
    onTaskUpdate,
    onTaskComplete,
    onTaskDelete,
}) => {
    const { t, i18n } = useTranslation();

    if (!item.occurrence_done) {
        return (
            <div className={TASK_SHEET_CLASS}>
                <TaskRow
                    task={item.task}
                    projects={projects}
                    onTaskUpdate={onTaskUpdate}
                    onTaskCompletionToggle={onTaskComplete}
                    onTaskDelete={onTaskDelete}
                    compact
                    saveStatusChanges
                />
            </div>
        );
    }

    // The task itself is open again for its next due date, so it is shown as
    // done here with a locked checkbox: unlocked, it would complete the next
    // occurrence too.
    return (
        <div
            className="flex items-center gap-1.5 rounded-2xl bg-white px-4 py-3 dark:bg-gray-900"
            data-testid={`occurrence-done-${item.task_uid}`}
        >
            <TaskCheckbox
                name={item.task.name}
                checked
                lockedReason={t('dailyPlan.doneForToday', 'Done for today')}
                onToggle={() => undefined}
            />
            <span className="min-w-0 flex-1 truncate text-[15px] font-medium tracking-tight text-gray-400 line-through dark:text-gray-500">
                {item.task.name}
            </span>
            {item.task.due_date && (
                <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">
                    {t('dailyPlan.nextOccurrence', 'Next on {{date}}', {
                        date: new Intl.DateTimeFormat(
                            intlLocale(i18n.language),
                            { month: 'short', day: 'numeric' }
                        ).format(
                            new Date(
                                `${item.task.due_date.slice(0, 10)}T12:00:00`
                            )
                        ),
                    })}
                </span>
            )}
        </div>
    );
};

export default PlannedTask;
