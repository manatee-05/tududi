import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Task, PriorityType } from '../../../entities/Task';
import { updateTask } from '../../../utils/tasksService';
import { useToast } from '../../Shared/ToastContext';
import { useStore } from '../../../store/useStore';
import {
    canRepeat,
    detectedDatesMessage,
    resolveTaskTokens,
    tokenChanges,
    undoDates,
} from '../../../utils/taskTokens';
import { isStartAfterDue } from '../../../utils/dueDateTime';

type RecurrencePayload = Partial<
    Pick<
        Task,
        | 'recurrence_type'
        | 'recurrence_interval'
        | 'recurrence_end_date'
        | 'recurrence_weekday'
        | 'recurrence_weekdays'
        | 'recurrence_month_day'
        | 'recurrence_week_of_month'
        | 'completion_based'
    >
>;

export interface TaskRowSetters {
    setTitle: (title: string) => Promise<void>;
    setNote: (note: string) => Promise<void>;
    setPriority: (priority: PriorityType) => Promise<void>;
    setDue: (date: string | null, time: string | null) => Promise<void>;
    setStart: (date: string | null, time: string | null) => Promise<void>;
    setDeferUntil: (deferUntil: string | null) => Promise<void>;
    setProject: (projectId: number | null) => Promise<void>;
    setTags: (tagNames: string[]) => Promise<void>;
    setAssignee: (personUid: string | null) => Promise<void>;
    setRecurrence: (payload: RecurrencePayload) => Promise<void>;
}

// Centralises task field edits made from the inline quick-edit row. Every setter
// sends a minimal field-only PATCH (never spreads the task, never includes a
// `subtasks` key, which the backend would treat as "delete all subtasks"), then
// merges the response back while preserving the already-loaded subtasks.
export const useTaskRowSave = (
    task: Task,
    onTaskUpdate: (task: Task) => Promise<void>
): TaskRowSetters => {
    const { t } = useTranslation();
    const { showErrorToast, showUndoToast } = useToast();

    const save = useCallback(
        async (partial: Partial<Task>, errorKey: string, fallback: string) => {
            if (!task.uid) return;
            try {
                const response = await updateTask(task.uid, partial);
                const merged: Task = {
                    ...task,
                    ...response,
                    subtasks: response.subtasks || task.subtasks || [],
                };
                await onTaskUpdate(merged);
            } catch (error) {
                console.error('TaskRow save failed:', error);
                showErrorToast(t(errorKey, fallback));
                throw error;
            }
        },
        [task, onTaskUpdate, showErrorToast, t]
    );

    return {
        setTitle: async (title) => {
            const state = useStore.getState() as any;
            const currentTags = task.tags?.map((tag) => tag.name) ?? [];
            const resolved = await resolveTaskTokens(
                title.trim(),
                state.projectsStore?.projects ?? [],
                state.areasStore?.areas ?? [],
                currentTags,
                {
                    previousName: task.original_name || task.name,
                    allowRecurrence: canRepeat(task),
                }
            );
            const { changes, newTags } = tokenChanges(
                title.trim(),
                resolved,
                currentTags
            );
            const known =
                state.tagsStore?.tags?.map((tag: any) => tag.name) ?? [];
            const created = newTags.filter((name) => !known.includes(name));
            if (created.length > 0) state.tagsStore?.addNewTags?.(created);
            const saveTitle = (partial: Partial<Task>) =>
                save(
                    partial,
                    'task.titleUpdateError',
                    "Couldn't update task. Try again."
                );
            await saveTitle(changes as Partial<Task>);
            if (resolved?.dueDate) {
                showUndoToast(detectedDatesMessage(resolved, t), () => {
                    undoDates(title.trim(), resolved, task)
                        .then(saveTitle)
                        .catch(() => undefined);
                });
            }
        },
        setNote: (note) =>
            save(
                { note: note.trim() },
                'task.contentUpdateError',
                "Couldn't update note. Try again."
            ),
        setPriority: (priority) =>
            save(
                { priority },
                'task.priorityUpdateError',
                "Couldn't update priority. Try again."
            ),
        setDue: (date, time) =>
            save(
                {
                    due_date: date || null,
                    due_time: date ? time || null : null,
                },
                'task.dueDateUpdateError',
                "Couldn't update due date. Try again."
            ),
        setStart: async (date, time) => {
            if (
                isStartAfterDue(
                    date,
                    time,
                    task.due_date,
                    task.due_has_time ? task.due_time : null
                )
            ) {
                showErrorToast(
                    t(
                        'task.startAfterDueError',
                        'The start is after the due date. Choose an earlier start.'
                    )
                );
                return;
            }
            await save(
                {
                    start_date: date || null,
                    start_time: date ? time || null : null,
                },
                'task.startDateUpdateError',
                "Couldn't update start date. Try again."
            );
        },
        setDeferUntil: (deferUntil) =>
            save(
                { defer_until: deferUntil || null },
                'task.deferUntilUpdateError',
                "Couldn't update defer date. Try again."
            ),
        setProject: (projectId) =>
            save(
                { project_id: projectId },
                'task.projectUpdateError',
                "Couldn't update project. Try again."
            ),
        setTags: (tagNames) =>
            save(
                { tags: tagNames.map((name) => ({ name })) as Task['tags'] },
                'task.tagsUpdateError',
                "Couldn't update tags. Try again."
            ),
        setAssignee: (personUid) =>
            save(
                { assigned_to: personUid },
                'task.assigneeUpdateError',
                "Couldn't update assignee. Try again."
            ),
        setRecurrence: (payload) =>
            save(
                payload,
                'task.recurrenceUpdateError',
                "Couldn't update recurrence. Try again."
            ),
    };
};

export default useTaskRowSave;
