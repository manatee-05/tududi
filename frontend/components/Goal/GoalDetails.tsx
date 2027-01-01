import React, { useEffect, useState } from 'react';
import BlankSlate from '../Shared/BlankSlate';
import {
    FolderIcon,
    PlusIcon,
    QueueListIcon,
} from '@heroicons/react/24/outline';
import LoadError from '../Shared/LoadError';
import { Skeleton } from '../Shared/Skeleton';
import TabRow from '../Shared/TabRow';
import { useCan } from '../../hooks/useCan';
import { onCaptureSaved, openCapture } from '../../utils/captureUi';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Area } from '../../entities/Area';
import { Goal, GoalStatus } from '../../entities/Goal';
import { Task } from '../../entities/Task';
import { Project } from '../../entities/Project';
import {
    fetchGoalByUid,
    deleteGoal,
    updateGoal,
} from '../../utils/goalsService';
import { createProject, fetchProjects } from '../../utils/projectsService';
import { extractUidFromSlug } from '../../utils/slugUtils';
import ConfirmDialog from '../Shared/ConfirmDialog';
import ShareModal from '../Shared/ShareModal';
import TaskList from '../Task/TaskList';
import ProjectItem from '../Project/ProjectItem';
import ProjectModal from '../Project/ProjectModal';
import useProjectCardActions from '../Project/useProjectCardActions';
import { useStore } from '../../store/useStore';
import { useToast } from '../Shared/ToastContext';
import GoalModal from './GoalModal';
import GoalHero from './GoalHero';

const TASK_STATUS_DONE = [2, 3, 'done', 'archived'];

type GoalTab = 'tasks' | 'projects';

const GoalDetails: React.FC = () => {
    const { t } = useTranslation();
    const { uidSlug } = useParams<{ uidSlug: string }>();
    const navigate = useNavigate();
    const { showSuccessToast, showErrorToast } = useToast();

    const [goal, setGoal] = useState<Goal | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
    const [isShareModalOpen, setIsShareModalOpen] = useState(false);
    const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<GoalTab>('tasks');
    // Full project records (completion, sharing) for the project cards, the
    // same data /projects shows. Goal.Projects only carries a few fields.
    const [projectCards, setProjectCards] = useState<Project[]>([]);

    const loadGoals = useStore((state: any) => state.goalsStore.loadGoals);
    const projects: Project[] = useStore(
        (state: any) => state.projectsStore.projects
    );
    const areas: Area[] = useStore((state: any) => state.areasStore.areas);
    const canCreateProjects = useCan('create_projects');

    useEffect(() => {
        const uid = extractUidFromSlug(uidSlug ?? '');
        if (!uid) {
            setError(t('goals.notFound', 'Goal not found'));
            setLoading(false);
            return;
        }

        fetchGoalByUid(uid)
            .then((data) => setGoal(data))
            .catch((err) =>
                setError(err?.message || t('goals.notFound', 'Goal not found'))
            )
            .finally(() => setLoading(false));
    }, [uidSlug, t]);

    useEffect(() => {
        fetchProjects('all', '')
            .then((list) => setProjectCards(list))
            .catch(() => undefined);
    }, []);

    const refreshProjects = async () => {
        const [list, refreshedGoal] = await Promise.all([
            fetchProjects('all', ''),
            goal?.uid ? fetchGoalByUid(goal.uid) : Promise.resolve(null),
        ]);
        setProjectCards(list);
        useStore.getState().projectsStore.setProjects(list);
        if (refreshedGoal) {
            setGoal((prev) =>
                prev ? { ...prev, ...refreshedGoal } : refreshedGoal
            );
        }
    };

    // A task added with the capture box shows up without a reload
    useEffect(() => {
        const uid = goal?.uid;
        if (!uid) return undefined;
        return onCaptureSaved(() => {
            fetchGoalByUid(uid)
                .then((fresh) => setGoal(fresh))
                .catch(() => undefined);
        });
    }, [goal?.uid]);

    const handleCreateProject = async (project: Project) => {
        // The form shows the error and stays open when this fails
        await createProject(project);
        refreshProjects().catch(() => undefined);
    };

    const { cardActions, modals: projectModals } = useProjectCardActions(() =>
        refreshProjects()
    );

    const handleDeleteGoal = async () => {
        if (!goal?.uid) return;
        try {
            await deleteGoal(goal.uid);
            loadGoals(true);
            showSuccessToast(t('success.goalDeleted', 'Goal deleted'));
            navigate('/goals');
        } catch {
            showErrorToast(
                t(
                    'errors.failedToDeleteGoal',
                    "Couldn't delete goal. Try again."
                )
            );
        }
        setIsConfirmDeleteOpen(false);
    };

    const handleGoalSaved = (saved: Goal) => {
        setGoal((prev) => (prev ? { ...prev, ...saved } : saved));
    };

    const handleStatusChange = async (status: GoalStatus) => {
        if (!goal?.uid) return;
        try {
            const { goal: updated } = await updateGoal(goal.uid, { status });
            handleGoalSaved(updated);
            loadGoals(true);
        } catch {
            showErrorToast(
                t(
                    'errors.failedToUpdateGoal',
                    "Couldn't update goal. Try again."
                )
            );
        }
    };

    const handleTaskUpdate = async (updatedTask: Task) => {
        setGoal((prev) => {
            if (!prev) return prev;
            return {
                ...prev,
                Tasks: (prev.Tasks ?? []).map((t: any) =>
                    (t.uid ?? t.id) === (updatedTask.uid ?? updatedTask.id)
                        ? updatedTask
                        : t
                ),
            };
        });
    };

    const handleTaskDelete = (taskUid: string) => {
        setGoal((prev) => {
            if (!prev) return prev;
            return {
                ...prev,
                Tasks: (prev.Tasks ?? []).filter((t: any) => t.uid !== taskUid),
            };
        });
    };

    if (loading) {
        return <Skeleton kind="page" />;
    }

    if (error || !goal) {
        return (
            <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
                <LoadError>
                    {error ?? t('goals.notFound', 'Goal not found')}
                </LoadError>
            </div>
        );
    }

    const tasks: Task[] = (goal.Tasks ?? []) as Task[];
    const goalProjects: Project[] = (goal.Projects ?? []) as Project[];
    const activeTasks = tasks.filter(
        (t) => !TASK_STATUS_DONE.includes(t.status as any)
    );
    const completedTasks = tasks.filter((t) =>
        TASK_STATUS_DONE.includes(t.status as any)
    );
    const goalUids = new Set(goalProjects.map((p) => p.uid));
    const goalProjectCards = projectCards.filter(
        (p) => p.uid && goalUids.has(p.uid)
    );

    // A new project starts in the goal's area, when the viewer may add there
    const goalArea = areas.find((area) => area.id === goal.area_id);
    const newProjectAreaId =
        goalArea && goalArea.can_edit !== false ? goalArea.id : null;

    // Someone who can only view the goal gets no way to add to it
    const canEdit = goal.can_edit !== false;
    const addTask = canEdit
        ? {
              label: t('tasks.addTask', 'Add Task'),
              onClick: () =>
                  openCapture('task', null, '', null, {
                      id: goal.id!,
                      title: goal.title,
                  }),
          }
        : null;
    const addProject =
        canEdit && canCreateProjects
            ? {
                  label: t('projects.newProject', 'New Project'),
                  onClick: () => setIsNewProjectOpen(true),
              }
            : null;
    const addAction = activeTab === 'tasks' ? addTask : addProject;
    const emptyAction = addAction ? [{ ...addAction, icon: PlusIcon }] : [];

    const tabClass = (tab: GoalTab) =>
        `relative flex items-center self-stretch py-2.5 text-sm font-medium transition-colors ${
            activeTab === tab
                ? 'text-gray-900 dark:text-gray-100 after:absolute after:bottom-0 after:left-px after:right-px after:h-0.5 after:rounded-full after:bg-gray-900 dark:after:bg-gray-100'
                : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
        }`;

    return (
        <div className="w-full px-2 sm:px-4 lg:px-6 pt-4 pb-12">
            <GoalHero
                goal={goal}
                t={t}
                doneCount={completedTasks.length}
                totalCount={tasks.length}
                onStatusChange={handleStatusChange}
                onShareClick={() => setIsShareModalOpen(true)}
                onEditClick={() => setIsEditing(true)}
                onDeleteClick={() => setIsConfirmDeleteOpen(true)}
            />

            <TabRow add={addAction} testId="goal-add">
                <div className="flex items-center gap-4 sm:gap-6 self-stretch pl-2 sm:pl-3">
                    <button
                        type="button"
                        onClick={() => setActiveTab('tasks')}
                        className={tabClass('tasks')}
                        aria-pressed={activeTab === 'tasks'}
                    >
                        {t('tasks.title', 'Tasks')} ({tasks.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('projects')}
                        className={tabClass('projects')}
                        aria-pressed={activeTab === 'projects'}
                    >
                        {t('projects.title', 'Projects')} ({goalProjects.length}
                        )
                    </button>
                </div>
            </TabRow>

            {activeTab === 'tasks' ? (
                tasks.length === 0 ? (
                    <BlankSlate
                        section
                        title={t('goals.noTasks', 'No Tasks for This Goal')}
                        hint={t(
                            'goals.noTasksHint',
                            'Add a task here, or open one you have and choose this goal.'
                        )}
                        actions={[
                            ...emptyAction,
                            {
                                label: t('goals.openTasks', 'Open All Tasks'),
                                icon: QueueListIcon,
                                to: '/tasks?status=active',
                            },
                        ]}
                    />
                ) : (
                    <div className="space-y-6">
                        {activeTasks.length > 0 && (
                            <TaskList
                                tasks={activeTasks}
                                projects={projects}
                                onTaskUpdate={handleTaskUpdate}
                                onTaskDelete={handleTaskDelete}
                            />
                        )}
                        {completedTasks.length > 0 && (
                            <div>
                                <h4 className="px-2 text-sm font-medium text-gray-500 dark:text-gray-400 mb-3">
                                    {t('tasks.completed', 'Completed')} (
                                    {completedTasks.length})
                                </h4>
                                <TaskList
                                    tasks={completedTasks}
                                    projects={projects}
                                    onTaskUpdate={handleTaskUpdate}
                                    onTaskDelete={handleTaskDelete}
                                    showCompletedTasks={true}
                                />
                            </div>
                        )}
                    </div>
                )
            ) : goalProjects.length === 0 ? (
                <BlankSlate
                    section
                    title={t('goals.noProjects', 'No Projects for This Goal')}
                    hint={t(
                        'goals.noProjectsHint',
                        'Add a project here, or open one you have and choose this goal.'
                    )}
                    actions={[
                        ...emptyAction,
                        {
                            label: t('goals.openProjects', 'Open Projects'),
                            icon: FolderIcon,
                            to: '/projects',
                        },
                    ]}
                />
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {goalProjectCards.map((project) => (
                        <ProjectItem
                            key={project.id}
                            project={project}
                            viewMode="cards"
                            getCompletionPercentage={() =>
                                (project as any).completion_percentage || 0
                            }
                            {...cardActions}
                        />
                    ))}
                </div>
            )}

            <GoalModal
                isOpen={isEditing}
                onClose={() => setIsEditing(false)}
                goal={goal}
                onSaved={handleGoalSaved}
            />

            {projectModals}

            {isNewProjectOpen && (
                <ProjectModal
                    isOpen={isNewProjectOpen}
                    onClose={() => setIsNewProjectOpen(false)}
                    onSave={handleCreateProject}
                    areas={areas}
                    defaultAreaId={newProjectAreaId}
                    defaultGoalId={goal.id}
                />
            )}

            {isConfirmDeleteOpen && (
                <ConfirmDialog
                    title={t('modals.deleteGoal.title', 'Delete {{title}}?', {
                        title: goal.title,
                    })}
                    message={t(
                        'modals.deleteGoal.message',
                        "Its projects stay, without a goal. This can't be undone.",
                        { title: goal.title }
                    )}
                    confirmButtonText={t('confirm.deleteGoal', 'Delete Goal')}
                    keepButtonText={t('confirm.keepGoal', 'Keep Goal')}
                    onConfirm={handleDeleteGoal}
                    onCancel={() => setIsConfirmDeleteOpen(false)}
                />
            )}

            <ShareModal
                isOpen={isShareModalOpen}
                onClose={() => setIsShareModalOpen(false)}
                resourceType="goal"
                resourceUid={goal.uid || null}
                resourceName={goal.title}
            />
        </div>
    );
};

export default GoalDetails;
