import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    AdjustmentsHorizontalIcon,
    ChevronDownIcon,
    ChevronRightIcon,
    PlusIcon,
} from '@heroicons/react/24/outline';
import { useStore } from '../../store/useStore';
import { getApiPath } from '../../config/paths';
import { ACCENT, accentVars, resolveColor } from '../../constants/colorPalette';
import { Task } from '../../entities/Task';
import { Project } from '../../entities/Project';
import TaskItem from '../Task/TaskItem';
import Button from '../Shared/Button';
import { useToast } from '../Shared/ToastContext';
import { OfflineQueuedError } from '../../utils/authUtils';
import {
    changesForQuadrant,
    DEFAULT_EISENHOWER,
    DEFAULT_QUADRANT_COLORS,
    EisenhowerSettings,
    QUADRANT_KEYS,
    QuadrantKey,
    quadrantOf,
} from '../../utils/eisenhower';
import { fetchProfile, updateUiSettings } from '../../utils/profileService';
import { createTask, deleteTask, updateTask } from '../../utils/tasksService';
import { TASK_SHEET_CLASS } from '../Task/taskSheet';
import EisenhowerSettingsDialog from './EisenhowerSettingsDialog';

interface Quadrant {
    key: QuadrantKey;
    tasks: Task[];
}

const CELL_BORDERS: Record<QuadrantKey, string> = {
    do_now: 'border-b md:border-r',
    schedule: 'border-b',
    delegate: 'border-b md:border-b-0 md:border-r',
    eliminate: '',
};

interface AddTaskRowProps {
    label: string;
    // Resolves to false when the task was not created.
    onAdd: (name: string) => Promise<boolean>;
}

const AddTaskRow: React.FC<AddTaskRowProps> = ({ label, onAdd }) => {
    const { t } = useTranslation();
    const [name, setName] = useState('');

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        const taskName = name.trim();
        if (!taskName) return;
        setName('');
        // Keep what was typed when it did not save, unless the next task is
        // already being written.
        if (!(await onAdd(taskName))) setName((next) => next || taskName);
    };

    return (
        <form
            onSubmit={handleSubmit}
            className="mx-3 mb-2 flex flex-shrink-0 items-center rounded-lg bg-white shadow-sm focus-within:ring-2 focus-within:ring-blue-500 dark:bg-gray-700"
        >
            <button
                type="submit"
                aria-label={label}
                className="flex-shrink-0 rounded-lg p-2.5 text-gray-500 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-gray-300 dark:hover:text-gray-100"
            >
                <PlusIcon className="h-4 w-4" />
            </button>
            <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                aria-label={label}
                placeholder={t('tasks.eisenhower.addTask', 'Add a task')}
                className="w-full min-w-0 bg-transparent py-2 pr-3 text-sm text-gray-900 placeholder-gray-500 focus:outline-none dark:text-gray-100 dark:placeholder-gray-400"
            />
        </form>
    );
};

const EisenhowerMatrix: React.FC = () => {
    const { t } = useTranslation();
    const { showErrorToast, showSuccessToast } = useToast();
    const projects: Project[] = useStore(
        (state: any) => state.projectsStore.projects
    );

    const [tasks, setTasks] = useState<Task[]>([]);
    const [settings, setSettings] =
        useState<EisenhowerSettings>(DEFAULT_EISENHOWER);
    const [editing, setEditing] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

    const [draggingTaskId, setDraggingTaskId] = useState<number | null>(null);
    const [dragOverQuadrant, setDragOverQuadrant] = useState<string | null>(
        null
    );
    // Counter per quadrant to handle dragLeave bubbling from child elements
    const dragEnterCounters = useRef<Record<string, number>>({});

    useEffect(() => {
        const fetchTasks = async () => {
            setLoading(true);
            setError(null);
            try {
                const [res, profile] = await Promise.all([
                    fetch(
                        getApiPath(
                            'tasks?client_side_filtering=true&status=active&limit=10000&offset=0'
                        )
                    ),
                    fetchProfile(),
                ]);
                if (!res.ok) throw new Error('Failed to fetch tasks');
                const data = await res.json();
                setSettings(
                    profile.ui_settings?.eisenhower ?? DEFAULT_EISENHOWER
                );
                setTasks(data.tasks || []);
            } catch (e) {
                setError((e as Error).message);
            } finally {
                setLoading(false);
            }
        };
        fetchTasks();
    }, []);

    const quadrants: Quadrant[] = useMemo(() => {
        const active = tasks.filter((t) => {
            const done =
                t.status === 'done' ||
                t.status === 'archived' ||
                t.status === 2 ||
                t.status === 3;
            return !done;
        });
        return QUADRANT_KEYS.map((key) => ({
            key,
            tasks: active.filter((task) => quadrantOf(task, settings) === key),
        }));
    }, [tasks, settings]);

    const toggleCollapsed = (key: string) => {
        setCollapsed((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    // Rows save their own edits, so this only brings the list up to date.
    const handleTaskUpdate = async (updatedTask: Task) => {
        setTasks((prev) =>
            prev.map((t) =>
                t.id === updatedTask.id ? { ...t, ...updatedTask } : t
            )
        );
    };

    const handleTaskDelete = async (taskUid: string) => {
        await deleteTask(taskUid);
        setTasks((prev) => prev.filter((t) => t.uid !== taskUid));
    };

    const rememberTags = (changes: Partial<Task>) => {
        if (changes.tags?.length) {
            useStore
                .getState()
                .tagsStore.addNewTags(changes.tags.map((tag) => tag.name));
        }
    };

    const moveTaskToQuadrant = async (task: Task, targetKey: QuadrantKey) => {
        const { changes, blockedBy } = changesForQuadrant(
            task,
            targetKey,
            settings
        );
        if (blockedBy || !changes) {
            showErrorToast(
                blockedBy === 'due_soon'
                    ? t(
                          'tasks.eisenhower.blockedDueSoon',
                          'This task is urgent because of its due date. Change the date to move it.'
                      )
                    : t(
                          'tasks.eisenhower.blockedDueLater',
                          'This task is due too late to be urgent. Change the date to move it.'
                      )
            );
            return;
        }

        const before: Partial<Task> = {
            priority: task.priority,
            tags: task.tags,
            due_date: task.due_date,
        };
        // Move it right away, and put it back if the save fails.
        handleTaskUpdate({ ...task, ...changes });
        try {
            const saved = await updateTask(task.uid!, changes);
            rememberTags(changes);
            handleTaskUpdate({
                ...task,
                ...saved,
                subtasks: saved.subtasks || task.subtasks || [],
            });
        } catch (e) {
            if (e instanceof OfflineQueuedError) return;
            console.error('Error moving task:', e);
            handleTaskUpdate({ ...task, ...before });
            showErrorToast(
                t(
                    'tasks.eisenhower.moveError',
                    "Couldn't move the task. Try again."
                )
            );
        }
    };

    const addTask = async (
        name: string,
        key: QuadrantKey
    ): Promise<boolean> => {
        const { changes } = changesForQuadrant({}, key, settings);
        try {
            const created = await createTask({
                name,
                status: 'not_started',
                completed_at: null,
                ...changes,
            });
            rememberTags(changes ?? {});
            setTasks((prev) => [created, ...prev]);
            return true;
        } catch (e) {
            if (e instanceof OfflineQueuedError) {
                showSuccessToast(e.message);
                return true;
            }
            console.error('Error creating task:', e);
            showErrorToast(
                t(
                    'tasks.eisenhower.addError',
                    "Couldn't add the task. Try again."
                )
            );
            return false;
        }
    };

    const saveSettings = async (next: EisenhowerSettings) => {
        const result = await updateUiSettings({ eisenhower: next });
        setSettings(result.ui_settings?.eisenhower ?? DEFAULT_EISENHOWER);
        setEditing(false);
        showSuccessToast(t('tasks.eisenhower.saved', 'Categories saved'));
    };

    // ── Drag handlers ──────────────────────────────────────────────────────────

    const onDragStart = (e: React.DragEvent, task: Task) => {
        setDraggingTaskId(task.id ?? null);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(task.id));
    };

    const onDragEnd = () => {
        setDraggingTaskId(null);
        setDragOverQuadrant(null);
        dragEnterCounters.current = {};
    };

    const onCellDragEnter = (e: React.DragEvent, key: string) => {
        e.preventDefault();
        dragEnterCounters.current[key] =
            (dragEnterCounters.current[key] ?? 0) + 1;
        setDragOverQuadrant(key);
    };

    const onCellDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    };

    const onCellDragLeave = (e: React.DragEvent, key: string) => {
        dragEnterCounters.current[key] =
            (dragEnterCounters.current[key] ?? 1) - 1;
        if (dragEnterCounters.current[key] <= 0) {
            dragEnterCounters.current[key] = 0;
            setDragOverQuadrant((prev) => (prev === key ? null : prev));
        }
    };

    const onCellDrop = async (e: React.DragEvent, targetKey: QuadrantKey) => {
        e.preventDefault();
        dragEnterCounters.current[targetKey] = 0;
        setDragOverQuadrant(null);

        if (draggingTaskId === null) return;
        const task = tasks.find((t) => t.id === draggingTaskId);
        if (!task) return;

        // Find the source quadrant - skip if dropping onto same quadrant
        const sourceKey = quadrants.find((q) =>
            q.tasks.some((t) => t.id === draggingTaskId)
        )?.key;
        setDraggingTaskId(null);
        if (sourceKey === targetKey) return;

        await moveTaskToQuadrant(task, targetKey);
    };

    // ── Config ─────────────────────────────────────────────────────────────────

    const labels: Record<QuadrantKey, { name: string; position: string }> = {
        do_now: {
            name: t('tasks.eisenhower.doNow', 'Do Now'),
            position: t('tasks.eisenhower.doNowDesc', 'Important & Urgent'),
        },
        schedule: {
            name: t('tasks.eisenhower.schedule', 'Schedule'),
            position: t(
                'tasks.eisenhower.scheduleDesc',
                'Important, Not Urgent'
            ),
        },
        delegate: {
            name: t('tasks.eisenhower.delegate', 'Delegate'),
            position: t(
                'tasks.eisenhower.delegateDesc',
                'Urgent, Not Important'
            ),
        },
        eliminate: {
            name: t('tasks.eisenhower.eliminate', 'Eliminate'),
            position: t(
                'tasks.eisenhower.eliminateDesc',
                'Not Important, Not Urgent'
            ),
        },
    };

    const describeRule = (tags: string[], other: string | null) =>
        [
            tags.length > 0
                ? t('tasks.eisenhower.ruleTagged', {
                      tags: tags.join(', '),
                      defaultValue: 'tagged {{tags}}',
                      interpolation: { escapeValue: false },
                  })
                : null,
            other,
        ]
            .filter(Boolean)
            .join(t('tasks.eisenhower.ruleOr', ' or '));

    const dueDays = settings.urgent.due_within_days;
    const urgentRule = describeRule(
        settings.urgent.tags,
        dueDays === null
            ? null
            : dueDays === 0
              ? t('tasks.eisenhower.ruleDueToday', 'due today or overdue')
              : dueDays === 1
                ? t('tasks.eisenhower.ruleDueTomorrow', 'due by tomorrow')
                : t('tasks.eisenhower.ruleDueWithin', {
                      days: dueDays,
                      defaultValue: 'due within {{days}} days',
                  })
    );
    const importantRule = describeRule(
        settings.important.tags,
        settings.important.min_priority === null
            ? null
            : [
                  t('tasks.eisenhower.ruleLow', 'low priority or higher'),
                  t('tasks.eisenhower.ruleMedium', 'medium priority or higher'),
                  t('tasks.eisenhower.ruleHigh', 'high priority'),
              ][settings.important.min_priority]
    );

    // Korean, Chinese and Japanese stay upright in vertical text, so the
    // 180 degree turn that makes Latin read bottom-to-top would flip them
    // upside down. Laying every glyph sideways keeps all scripts readable.
    const axisLabelStyle: React.CSSProperties = {
        writingMode: 'vertical-rl',
        textOrientation: 'sideways',
        transform: 'rotate(180deg)',
        whiteSpace: 'nowrap',
    };

    // ── Cell renderer ──────────────────────────────────────────────────────────

    const renderCell = ({ key, tasks: cellTasks }: Quadrant) => {
        const name = settings.quadrants[key]?.name || labels[key].name;
        const color = resolveColor(
            settings.quadrants[key]?.color,
            DEFAULT_QUADRANT_COLORS[key]
        );
        const isCollapsed = collapsed.has(key);
        const isDragOver = dragOverQuadrant === key;
        const isDraggingActive = draggingTaskId !== null;

        return (
            <div
                key={key}
                data-testid={`quadrant-${key}`}
                style={accentVars(color)}
                className={`${isDragOver ? ACCENT.softBg : ACCENT.softerBg} ${CELL_BORDERS[key]} border-gray-200 dark:border-gray-700 flex flex-col min-h-0 transition-colors duration-150 relative`}
                onDragEnter={(e) => onCellDragEnter(e, key)}
                onDragOver={onCellDragOver}
                onDragLeave={(e) => onCellDragLeave(e, key)}
                onDrop={(e) => onCellDrop(e, key)}
            >
                {/* Drop target overlay */}
                {isDragOver && (
                    <div className="absolute inset-0 border-2 border-dashed border-gray-400 dark:border-gray-500 rounded-none pointer-events-none z-10" />
                )}

                <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleCollapsed(key)}
                    className="flex items-center justify-between px-4 py-3 text-left w-full flex-shrink-0"
                >
                    <div className="flex min-w-0 items-center gap-2">
                        {isCollapsed ? (
                            <ChevronRightIcon className="h-4 w-4 text-gray-400 flex-shrink-0" />
                        ) : (
                            <ChevronDownIcon className="h-4 w-4 text-gray-400 flex-shrink-0" />
                        )}
                        <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-gray-900 dark:text-gray-100">
                                {name}
                            </span>
                            {/* Stands in for the axis labels on a phone */}
                            <span className="block text-xs text-gray-600 dark:text-gray-300 md:hidden">
                                {labels[key].position}
                            </span>
                        </span>
                    </div>
                    <span
                        className={`ml-2 text-xs font-medium px-2 py-0.5 rounded-full text-gray-900 dark:text-gray-100 ${ACCENT.softBg}`}
                    >
                        {cellTasks.length}
                    </span>
                </button>

                {!isCollapsed && (
                    <AddTaskRow
                        label={t('tasks.eisenhower.addTaskTo', {
                            name,
                            defaultValue: 'Add a task to {{name}}',
                            interpolation: { escapeValue: false },
                        })}
                        onAdd={(taskName) => addTask(taskName, key)}
                    />
                )}
                {!isCollapsed && (
                    <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-1.5 min-h-0">
                        {cellTasks.length === 0 ? (
                            <p className="py-4 text-center text-xs text-gray-600 dark:text-gray-300">
                                {isDraggingActive
                                    ? t(
                                          'tasks.eisenhower.dropHere',
                                          'Drop here'
                                      )
                                    : t(
                                          'tasks.eisenhower.empty',
                                          'No tasks here'
                                      )}
                            </p>
                        ) : (
                            <div className={TASK_SHEET_CLASS}>
                                {cellTasks.map((task) => (
                                    <div
                                        key={task.id}
                                        draggable
                                        onDragStart={(e) =>
                                            onDragStart(e, task)
                                        }
                                        onDragEnd={onDragEnd}
                                        className={`relative hover:z-[10000] focus-within:z-[10000] cursor-grab active:cursor-grabbing transition-opacity duration-150 ${draggingTaskId === task.id ? 'opacity-40' : 'opacity-100'}`}
                                    >
                                        <TaskItem
                                            task={task}
                                            onTaskUpdate={handleTaskUpdate}
                                            onTaskCompletionToggle={
                                                handleTaskUpdate
                                            }
                                            onTaskDelete={handleTaskDelete}
                                            projects={projects}
                                            hideProjectName={false}
                                            saveStatusChanges
                                            onToggleToday={undefined}
                                        />
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    };

    // ── Render ─────────────────────────────────────────────────────────────────

    return (
        <div className="w-full md:h-[calc(100vh-5rem)] flex flex-col px-4 sm:px-6 lg:px-10 pt-6 pb-4">
            {/* Page header */}
            <div className="flex flex-wrap items-start justify-between gap-3 mb-6 flex-shrink-0">
                <div>
                    <h2 className="text-2xl font-normal text-gray-900 dark:text-gray-100">
                        {t('sidebar.eisenhower', 'Eisenhower Matrix')}
                    </h2>
                    {!loading && !error && (
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                            {t('tasks.eisenhower.ruleSummary', {
                                urgent: urgentRule,
                                important: importantRule,
                                defaultValue:
                                    'Urgent: {{urgent}}. Important: {{important}}.',
                                interpolation: { escapeValue: false },
                            })}
                        </p>
                    )}
                </div>
                <Button
                    variant="secondary"
                    disabled={loading || Boolean(error)}
                    onClick={() => setEditing(true)}
                >
                    <AdjustmentsHorizontalIcon className="h-4 w-4" />
                    {t('tasks.eisenhower.editTitle', 'Edit Categories')}
                </Button>
            </div>

            {loading && (
                <p className="text-sm text-gray-500 dark:text-gray-400">
                    {t('common.loading', 'Loading...')}
                </p>
            )}
            {error && <p className="text-sm text-red-500">{error}</p>}

            {!loading && !error && (
                <div className="flex-1 flex flex-col min-h-0">
                    {/* Column axis labels */}
                    <div className="hidden md:grid grid-cols-[36px_minmax(0,1fr)_minmax(0,1fr)] mb-1 flex-shrink-0">
                        <div />
                        <div className="text-center text-xs font-semibold text-gray-500 dark:text-gray-400 pb-1">
                            {t('tasks.eisenhower.urgent', 'Urgent')}
                        </div>
                        <div className="text-center text-xs font-semibold text-gray-500 dark:text-gray-400 pb-1">
                            {t('tasks.eisenhower.notUrgent', 'Not Urgent')}
                        </div>
                    </div>

                    {/* Matrix */}
                    <div className="flex-1 flex flex-col md:grid md:grid-cols-[36px_minmax(0,1fr)_minmax(0,1fr)] md:grid-rows-[1fr_1fr] min-h-0 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden shadow-sm">
                        {/* Row 1 axis label */}
                        <div className="hidden md:flex items-center justify-center bg-white dark:bg-gray-900 border-r border-b border-gray-200 dark:border-gray-700 min-h-0">
                            <span
                                style={axisLabelStyle}
                                className="text-xs font-semibold text-gray-500 dark:text-gray-400"
                            >
                                {t('tasks.eisenhower.important', 'Important')}
                            </span>
                        </div>

                        {renderCell(quadrants[0])}
                        {renderCell(quadrants[1])}

                        {/* Row 2 axis label */}
                        <div className="hidden md:flex items-center justify-center bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700 min-h-0">
                            <span
                                style={axisLabelStyle}
                                className="text-xs font-semibold text-gray-500 dark:text-gray-400"
                            >
                                {t(
                                    'tasks.eisenhower.notImportant',
                                    'Not Important'
                                )}
                            </span>
                        </div>

                        {renderCell(quadrants[2])}
                        {renderCell(quadrants[3])}
                    </div>
                </div>
            )}

            {editing && (
                <EisenhowerSettingsDialog
                    settings={settings}
                    labels={labels}
                    onSave={saveSettings}
                    onClose={() => setEditing(false)}
                />
            )}
        </div>
    );
};

export default EisenhowerMatrix;
