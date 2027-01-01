import { useTranslation } from 'react-i18next';
import { Task } from '../../entities/Task';
import { isTaskCompleted } from '../../constants/taskStatus';
import {
    fetchTaskByUid,
    toggleTaskCompletion,
    updateTask,
} from '../../utils/tasksService';
import { useToast } from '../Shared/ToastContext';

// Completes a task, or reopens a done one, from places that show tasks without
// a full task row. Says so with an Undo, and calls onChanged after each save.
export const useCompleteTask = (onChanged: () => void | Promise<void>) => {
    const { t } = useTranslation();
    const { showErrorToast, showUndoToast } = useToast();

    return async (uid: string, known?: Task): Promise<boolean> => {
        try {
            const task = known ?? (await fetchTaskByUid(uid));
            await toggleTaskCompletion(uid, task);
            if (!isTaskCompleted(task.status) && !task.habit_mode) {
                showUndoToast(
                    t('task.completedNamed', 'Completed "{{name}}"', {
                        name: task.original_name || task.name,
                    }),
                    async () => {
                        try {
                            // A repeating task has moved on to its next date.
                            await updateTask(uid, {
                                status: task.status,
                                completed_at: null,
                                due_date: task.due_date,
                                due_time: task.due_time,
                            });
                        } catch {
                            showErrorToast(
                                t(
                                    'errors.undoCompletion',
                                    "Couldn't reopen the task. Try again."
                                )
                            );
                        }
                        await onChanged();
                    }
                );
            }
            await onChanged();
            return true;
        } catch {
            showErrorToast(
                t(
                    'calendar.completeError',
                    "Couldn't complete the task. Try again."
                )
            );
            return false;
        }
    };
};
