import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/Shared/ToastContext';
import { Task } from '../entities/Task';
import { useStore } from '../store/useStore';
import { createTask, updateTask } from '../utils/tasksService';
import {
    canRepeat,
    detectedDatesMessage,
    resolveTaskTokens,
    tokenChanges,
    undoDates,
} from '../utils/taskTokens';

// Creates a task from a small "add a task" box. The dates, #tags, +project,
// ~area and @person in its name go where they belong. When there was a date,
// a toast says so and can put it back; onUndone gets the task after that.
export const useCreateTaskFromText = () => {
    const { t } = useTranslation();
    const { showErrorToast, showUndoToast } = useToast();

    return useCallback(
        async (
            task: Task,
            onUndone: (task: Task) => void | Promise<void>
        ): Promise<Task> => {
            const state = useStore.getState();
            const currentTags = task.tags?.map((tag) => tag.name) ?? [];
            // A subtask lives in its parent's project and area
            const ownPlace = !task.parent_task_id;
            const resolved = await resolveTaskTokens(
                task.name,
                ownPlace ? (state.projectsStore?.projects ?? []) : [],
                ownPlace ? (state.areasStore?.areas ?? []) : [],
                currentTags,
                { allowRecurrence: canRepeat(task) }
            );
            if (!resolved) return createTask(task);

            const { changes, newTags } = tokenChanges(
                task.name,
                resolved,
                currentTags
            );
            const created = await createTask({ ...task, ...changes } as Task);
            const known = state.tagsStore?.tags?.map((tag) => tag.name) ?? [];
            const fresh = newTags.filter((name) => !known.includes(name));
            if (fresh.length > 0) state.tagsStore?.addNewTags?.(fresh);

            if (resolved.dueDate) {
                showUndoToast(detectedDatesMessage(resolved, t), () => {
                    undoDates(task.name, resolved, task)
                        .then((before) => updateTask(created.uid!, before))
                        .then(onUndone)
                        .catch((error) =>
                            showErrorToast(
                                t(
                                    'task.titleUpdateError',
                                    "Couldn't update task title. Try again."
                                ),
                                error
                            )
                        );
                });
            }
            return created;
        },
        [showErrorToast, showUndoToast, t]
    );
};
