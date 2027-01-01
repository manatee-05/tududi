import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Skeleton } from './Shared/Skeleton';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowPathIcon, PlusIcon } from '@heroicons/react/24/outline';
import { Task } from '../entities/Task';
import { Project } from '../entities/Project';
import { Note } from '../entities/Note';
import { getApiPath } from '../config/paths';
import { useStore } from '../store/useStore';
import { isTaskActive } from '../constants/taskStatus';
import { createTask } from '../utils/tasksService';
import { createProject, fetchProjects } from '../utils/projectsService';
import { getTodayDateString } from '../utils/dateUtils';
import { createNoteUrl } from '../utils/slugUtils';
import { isSomeday, SOMEDAY_TAG } from '../utils/someday';
import {
    appendFocusParams,
    focusAreaIdForTask,
    focusKey,
    mergeFocusTags,
    noteMatchesFocus,
    projectMatchesFocus,
    useFocus,
} from '../utils/focus';
import FocusEmptyHint from './Focus/FocusEmptyHint';
import NewTask from './Task/NewTask';
import TaskList from './Task/TaskList';
import ProjectItem from './Project/ProjectItem';
import useProjectCardActions from './Project/useProjectCardActions';
import BlankSlate from './Shared/BlankSlate';
import NewItemButton from './Shared/NewItemButton';
import ProjectModal from './Project/ProjectModal';
import { useCan } from '../hooks/useCan';
import { onCaptureSaved, openCapture } from '../utils/captureUi';
import { useToast } from './Shared/ToastContext';

const getJson = async (path: string) => {
    const response = await fetch(getApiPath(path), {
        credentials: 'include',
        headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    return response.json();
};

const Section: React.FC<{
    title: string;
    count: number;
    hint?: string;
    // Shown in red beside the count, such as "1 overdue"
    alert?: string;
    action?: React.ReactNode;
    testId: string;
    children: React.ReactNode;
}> = ({ title, count, hint, alert, action, testId, children }) => (
    <section data-testid={testId}>
        <div className="mb-3 flex items-center justify-between gap-3 px-2">
            <div>
                <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    {title}{' '}
                    <span className="font-normal text-gray-500 dark:text-gray-400">
                        {count}
                    </span>
                    {alert && (
                        <span className="ml-2 text-red-600 dark:text-red-400">
                            {alert}
                        </span>
                    )}
                </h3>
                {hint && (
                    <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
                        {hint}
                    </p>
                )}
            </div>
            {action}
        </div>
        {children}
    </section>
);

// Everything parked for later. Tasks and projects land here through the
// built-in Someday tag, which the rest of the app shows as this place rather
// than as a tag.
const Someday: React.FC = () => {
    const { t } = useTranslation();
    const { showSuccessToast } = useToast();
    const focus = useFocus();
    const focusId = focusKey(focus);
    const projects: Project[] = useStore(
        (state) => state.projectsStore.projects
    );
    const areas = useStore((state) => state.areasStore.areas);

    const [tasks, setTasks] = useState<Task[]>([]);
    const [notes, setNotes] = useState<Note[]>([]);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
    const canCreateProjects = useCan('create_projects');

    const load = useCallback(async () => {
        const params = appendFocusParams(
            new URLSearchParams({ status: 'active', someday: 'only' }),
            focus
        );
        try {
            const [taskData, projectList, noteList] = await Promise.all([
                getJson(`tasks?${params}`),
                fetchProjects('all', ''),
                getJson(`notes?tag=${SOMEDAY_TAG}`),
            ]);
            setTasks(taskData.tasks || []);
            useStore.getState().projectsStore.setProjects(projectList);
            setNotes(noteList || []);
            setFailed(false);
        } catch (error) {
            console.error('Failed to load Someday:', error);
            setFailed(true);
        } finally {
            setLoading(false);
        }
    }, [focusId]);

    useEffect(() => {
        void load();
        const reload = () => void load();
        window.addEventListener('taskCreated', reload);
        const stopListening = onCaptureSaved(reload);
        return () => {
            window.removeEventListener('taskCreated', reload);
            stopListening();
        };
    }, [load]);

    const { cardActions, modals } = useProjectCardActions(load);

    const parkedProjects = useMemo(
        () =>
            projects.filter(
                (project) =>
                    isSomeday(project) &&
                    project.status !== 'done' &&
                    project.status !== 'cancelled' &&
                    projectMatchesFocus(project, focus)
            ),
        [projects, focusId]
    );

    // A task is here for its own sake or because its project is. The second
    // kind shows through the project, except when it has a date to keep.
    const { dated, undated } = useMemo(() => {
        const parkedIds = new Set(
            projects.filter(isSomeday).map((project) => project.id)
        );
        const parked = tasks.filter(
            (task) =>
                isTaskActive(task.status) &&
                (isSomeday(task) || parkedIds.has(task.project_id as number))
        );
        return {
            dated: parked
                .filter((task) => task.due_date)
                .sort((a, b) =>
                    String(a.due_date).localeCompare(String(b.due_date))
                ),
            undated: parked.filter((task) => !task.due_date && isSomeday(task)),
        };
    }, [tasks, projects]);

    const today = getTodayDateString();
    const overdueCount = dated.filter(
        (task) => String(task.due_date).slice(0, 10) < today
    ).length;

    const parkedNotes = notes.filter((note) =>
        noteMatchesFocus(note, focus, projects)
    );

    const handleTaskUpdate = async (updated: Task) => {
        setTasks((current) =>
            current.map((task) => (task.uid === updated.uid ? updated : task))
        );
    };

    const handleTaskDelete = (taskUid: string) => {
        setTasks((current) => current.filter((task) => task.uid !== taskUid));
    };

    const handleCreate = async (name: string) => {
        const project = projects.find((p) => p.uid === focus?.project_uid);
        const task = await createTask({
            name,
            status: 'not_started',
            tags: mergeFocusTags([SOMEDAY_TAG], focus).map((tag) => ({
                name: tag,
            })),
            project_id: project?.id,
            area_id: focusAreaIdForTask(focus, project?.uid, areas),
        } as Task);
        setTasks((current) => [
            task,
            ...current.filter((existing) => existing.uid !== task.uid),
        ]);
        showSuccessToast(t('someday.created', 'Task added to Someday'));
    };

    const handleCreateProject = async (project: Project) => {
        // The form shows the error and stays open when this fails
        await createProject({
            ...project,
            tags: [...(project.tags || []), { name: SOMEDAY_TAG }],
        });
        void load();
    };

    const newProject = {
        label: t('projects.newProject', 'New Project'),
        onClick: () => setIsNewProjectOpen(true),
    };
    const newNote = {
        label: t('notes.new', 'New Note'),
        onClick: () => openCapture('note', null, `#${SOMEDAY_TAG} `),
    };

    const taskListProps = {
        projects,
        onTaskUpdate: handleTaskUpdate,
        onTaskCompletionToggle: handleTaskUpdate,
        onTaskDelete: handleTaskDelete,
    };

    const isEmpty =
        dated.length +
            undated.length +
            parkedProjects.length +
            parkedNotes.length ===
        0;

    const renderBody = () => {
        if (loading) {
            return <Skeleton kind="list" />;
        }
        if (failed) {
            return (
                <div className="flex flex-col items-start gap-3" role="alert">
                    <p className="text-gray-700 dark:text-gray-300">
                        {t(
                            'someday.loadError',
                            'Someday did not load. Try again.'
                        )}
                    </p>
                    <button
                        type="button"
                        onClick={() => {
                            setLoading(true);
                            void load();
                        }}
                        className="inline-flex h-10 items-center gap-2 rounded-lg bg-gray-100 px-4 text-sm font-medium text-gray-800 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700"
                    >
                        <ArrowPathIcon className="h-4 w-4" />
                        {t('someday.retry', 'Try Again')}
                    </button>
                </div>
            );
        }
        if (isEmpty) {
            return (
                <>
                    <BlankSlate
                        title={t('someday.empty', 'Nothing Parked in Someday')}
                        hint={t(
                            'someday.emptyHint',
                            'Add a task above, or choose Move to Someday in the menu of any task or project.'
                        )}
                        actions={[
                            ...(canCreateProjects
                                ? [{ ...newProject, icon: PlusIcon }]
                                : []),
                            { ...newNote, icon: PlusIcon },
                        ]}
                    />
                    <FocusEmptyHint className="mx-auto mt-4 max-w-md" />
                </>
            );
        }
        return (
            <div className="space-y-8">
                {dated.length > 0 && (
                    <Section
                        title={t('someday.withDates', 'With a Due Date')}
                        count={dated.length}
                        hint={t(
                            'someday.withDatesHint',
                            'These stay off the due and overdue lists on Today.'
                        )}
                        alert={
                            overdueCount > 0
                                ? t('someday.overdue', '{{count}} overdue', {
                                      count: overdueCount,
                                  })
                                : undefined
                        }
                        testId="someday-dated"
                    >
                        <TaskList tasks={dated} {...taskListProps} />
                    </Section>
                )}
                {undated.length > 0 && (
                    <Section
                        title={t('someday.tasks', 'Tasks')}
                        count={undated.length}
                        testId="someday-tasks"
                    >
                        <TaskList tasks={undated} {...taskListProps} />
                    </Section>
                )}
                {parkedProjects.length > 0 && (
                    <Section
                        title={t('someday.projects', 'Projects')}
                        count={parkedProjects.length}
                        action={
                            canCreateProjects && (
                                <NewItemButton
                                    quiet
                                    {...newProject}
                                    testId="someday-new-project"
                                />
                            )
                        }
                        testId="someday-projects"
                    >
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {parkedProjects.map((project) => (
                                <ProjectItem
                                    key={project.id}
                                    project={project}
                                    viewMode="cards"
                                    getCompletionPercentage={() =>
                                        (project as any)
                                            .completion_percentage || 0
                                    }
                                    {...cardActions}
                                />
                            ))}
                        </div>
                    </Section>
                )}
                {parkedNotes.length > 0 && (
                    <Section
                        title={t('someday.notes', 'Notes')}
                        count={parkedNotes.length}
                        action={
                            <NewItemButton
                                quiet
                                {...newNote}
                                testId="someday-new-note"
                            />
                        }
                        testId="someday-notes"
                    >
                        <ul className="px-2">
                            {parkedNotes.map((note) => (
                                <li key={note.uid}>
                                    <Link
                                        to={createNoteUrl(note)}
                                        className="block truncate py-2 text-[15px] text-gray-900 hover:underline dark:text-gray-200"
                                    >
                                        {note.title}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </Section>
                )}
            </div>
        );
    };

    return (
        <div className="w-full px-4 pb-8 pt-4 sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-7xl">
                <h2 className="text-2xl font-normal">
                    {t('someday.title', 'Someday')}
                </h2>
                <p className="mb-6 mt-1 text-sm text-gray-500 dark:text-gray-400">
                    {t(
                        'someday.hint',
                        'Work parked for later. It stays out of All Tasks and the Kanban board until you move it out.'
                    )}
                </p>
                <div className="mb-6">
                    <NewTask onTaskCreate={handleCreate} />
                </div>
                {renderBody()}
            </div>
            {modals}
            {isNewProjectOpen && (
                <ProjectModal
                    isOpen={isNewProjectOpen}
                    onClose={() => setIsNewProjectOpen(false)}
                    onSave={handleCreateProject}
                    areas={areas}
                    defaultAreaId={
                        areas.find((area) => area.uid === focus?.area_uid)?.id
                    }
                />
            )}
        </div>
    );
};

export default Someday;
