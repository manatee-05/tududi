import React from 'react';
import { PlusCircleIcon } from '@heroicons/react/24/outline';
import { useTranslation } from 'react-i18next';
import { Project } from '../../../entities/Project';
import { Task } from '../../../entities/Task';
import TaskItem from '../TaskItem';
import TaskQuickAddInput from '../TaskQuickAddInput';
import { TASK_SHEET_CLASS } from '../taskSheet';

interface TaskSubtasksCardProps {
    subtasks: Task[];
    projects: Project[];
    onSubtaskUpdate: (updatedSubtask: Task) => Promise<void>;
    onSubtaskDelete: (taskUid: string) => void;
    onQuickAdd: (name: string) => Promise<boolean | void> | void;
}

const TaskSubtasksCard: React.FC<TaskSubtasksCardProps> = ({
    subtasks,
    projects,
    onSubtaskUpdate,
    onSubtaskDelete,
    onQuickAdd,
}) => {
    const { t } = useTranslation();

    return (
        <div>
            <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-4">
                {t('subtasks.title', 'Subtasks')}
                {subtasks.length > 0 && (
                    <span className="ml-2 text-xs text-gray-400 dark:text-gray-500">
                        ({subtasks.length})
                    </span>
                )}
            </h3>

            {subtasks.length > 0 && (
                <div className={`mb-1 ${TASK_SHEET_CLASS}`}>
                    {subtasks.map((subtask) => (
                        <TaskItem
                            key={subtask.id ?? subtask.uid}
                            task={subtask}
                            onTaskUpdate={onSubtaskUpdate}
                            onTaskDelete={onSubtaskDelete}
                            projects={projects}
                            hideProjectName
                            disableExpand
                        />
                    ))}
                </div>
            )}

            <div className="group flex items-center py-3 px-4 rounded-lg shadow-sm bg-white dark:bg-gray-900 transition-all duration-200 ease-in-out hover:ring-1 hover:ring-gray-200 dark:hover:ring-gray-700 focus-within:ring-1 focus-within:ring-blue-300 dark:focus-within:ring-blue-500 cursor-text">
                <PlusCircleIcon className="h-5 w-5 mr-3 flex-shrink-0 text-gray-400 dark:text-gray-500 transition-colors duration-200 group-hover:text-gray-500 dark:group-hover:text-gray-400 group-focus-within:text-blue-400 dark:group-focus-within:text-blue-400" />
                <div className="min-w-0 flex-1 text-sm">
                    <TaskQuickAddInput
                        placeholder={t('subtasks.placeholder', 'Add a subtask')}
                        onAdd={onQuickAdd}
                    />
                </div>
            </div>
        </div>
    );
};

export default TaskSubtasksCard;
