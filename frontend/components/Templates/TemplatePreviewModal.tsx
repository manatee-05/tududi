import React from 'react';
import { getIntlLocale } from '../../utils/dateUtils';
import { useTranslation } from 'react-i18next';
import { CheckCircleIcon } from '@heroicons/react/24/outline';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';
import { Template } from '../../entities/Template';
import { Task } from '../../entities/Task';

interface TemplatePreviewModalProps {
    template: Template;
    onClose: () => void;
    onClone: () => void;
}

// Category accents come from the shared palette so a category always gets
// the same hue, the same one it would get anywhere else in tududi.
const TaskTree: React.FC<{ task: Task }> = ({ task }) => {
    const subtasks = (task as any).subtasks || (task as any).Subtasks || [];
    return (
        <div>
            <div className="flex items-start gap-2.5 py-1.5">
                <CheckCircleIcon className="h-4 w-4 text-gray-300 dark:text-gray-600 flex-shrink-0 mt-0.5" />
                <span className="text-sm text-gray-700 dark:text-gray-300">
                    {task.name}
                </span>
                {(task as any).due_date && (
                    <span className="text-xs text-gray-400 dark:text-gray-500 ml-auto whitespace-nowrap">
                        {new Date((task as any).due_date).toLocaleDateString(
                            getIntlLocale(),
                            { dateStyle: 'medium' }
                        )}
                    </span>
                )}
            </div>
            {subtasks.length > 0 && (
                <div className="ml-6 pl-3 border-l-2 border-gray-100 dark:border-gray-700 mb-1">
                    {subtasks.map((sub: Task, i: number) => (
                        <div key={i} className="flex items-start gap-2 py-1">
                            <span className="text-xs text-gray-500 dark:text-gray-400">
                                {sub.name}
                            </span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

const TemplatePreviewModal: React.FC<TemplatePreviewModalProps> = ({
    template,
    onClose,
    onClone,
}) => {
    const { t } = useTranslation();
    const tasks = template.Tasks || [];

    return (
        <Dialog
            title={template.name}
            description={template.description || undefined}
            onClose={onClose}
            showClose
            footer={
                <>
                    <span className="mr-auto text-xs text-gray-500 dark:text-gray-400">
                        {tasks.length}{' '}
                        {t('templates.tasks', 'tasks', { count: tasks.length })}
                        {template.clone_count !== undefined &&
                            template.clone_count > 0 && (
                                <>
                                    <span className="mx-2 text-gray-300 dark:text-gray-600">
                                        &bull;
                                    </span>
                                    {template.clone_count}{' '}
                                    {t('templates.uses', 'uses')}
                                </>
                            )}
                    </span>
                    <Button onClick={onClone}>
                        {t('templates.useTemplate', 'Use Template')}
                    </Button>
                </>
            }
        >
            {template.template_category && (
                <span className="mb-4 inline-block rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                    {template.template_category}
                </span>
            )}
            <h3 className="mb-1 font-medium text-gray-900 dark:text-gray-100">
                {t('templates.taskList', 'Tasks')}
                {tasks.length > 0 && (
                    <span className="ml-1.5 font-normal text-gray-500 dark:text-gray-400">
                        ({tasks.length})
                    </span>
                )}
            </h3>

            {tasks.length === 0 ? (
                <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-6">
                    {t('templates.noTasks', 'No tasks in this template')}
                </p>
            ) : (
                <div className="flex flex-col gap-1">
                    {tasks.map((task, i) => (
                        <TaskTree key={i} task={task} />
                    ))}
                </div>
            )}
        </Dialog>
    );
};

export default TemplatePreviewModal;
