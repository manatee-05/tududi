import React, { useEffect, useState, useCallback } from 'react';
import BlankSlate from '../Shared/BlankSlate';
import { onCaptureSaved, openCapture } from '../../utils/captureUi';
import { formatTokenName } from '../../utils/inboxTokens';
import ProjectModal from '../Project/ProjectModal';
import GoalModal from '../Goal/GoalModal';
import { Skeleton } from '../Shared/Skeleton';
import { ChevronRightIcon, PlusIcon } from '@heroicons/react/24/outline';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useStore } from '../../store/useStore';
import { Area } from '../../entities/Area';
import { Goal } from '../../entities/Goal';
import { Project } from '../../entities/Project';
import { Task } from '../../entities/Task';
import { fetchTasks } from '../../utils/tasksService';
import { createProject, fetchProjects } from '../../utils/projectsService';
import { updateArea } from '../../utils/areasService';
import { updateGoal } from '../../utils/goalsService';
import RoadmapChart from '../Roadmap/RoadmapChart';
import AreaModal from './AreaModal';
import AreaHero from './AreaHero';
import GoalRow from '../Goal/GoalRow';
import TaskList from '../Task/TaskList';
import ProjectItem from '../Project/ProjectItem';
import useProjectCardActions from '../Project/useProjectCardActions';
import ShareModal from '../Shared/ShareModal';
import ConfirmDialog from '../Shared/ConfirmDialog';
import { useToast } from '../Shared/ToastContext';
import { leaveShare } from '../../utils/sharesService';
import { TASK_SHEET_CLASS } from '../Task/taskSheet';

type AreaTab = 'projects' | 'goals' | 'tasks' | 'timeline';

const AreaDetails: React.FC = () => {
    const { t } = useTranslation();
    const { uidSlug } = useParams<{ uidSlug: string }>();
    const navigate = useNavigate();
    const { showSuccessToast, showErrorToast, showUndoToast } = useToast();

    const areasStore = useStore((state: any) => state.areasStore);
    const projectsStore = useStore((state: any) => state.projectsStore);
    const tasksStore = useStore((state: any) => state.tasksStore);
    const goalsStore = useStore((state: any) => state.goalsStore);

    const [area, setArea] = useState<Area | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isError, setIsError] = useState(false);
    const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
    const [isNewGoalOpen, setIsNewGoalOpen] = useState(false);
    const [areaTasks, setAreaTasks] = useState<Task[]>([]);
    const [loadingTasks, setLoadingTasks] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isShareModalOpen, setIsShareModalOpen] = useState(false);
    const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<AreaTab>('projects');
    const [showFinished, setShowFinished] = useState(false);

    const areaUid = uidSlug?.split('-')[0] || '';

    useEffect(() => {
        if (!areasStore.isLoading && areasStore.areas.length === 0) {
            areasStore.loadAreas();
        }
    }, [areasStore]);

    useEffect(() => {
        if (!projectsStore.hasLoaded && !projectsStore.isLoading) {
            projectsStore.loadProjects();
        }
    }, [projectsStore]);

    useEffect(() => {
        if (!goalsStore.hasLoaded && !goalsStore.isLoading) {
            goalsStore.loadGoals();
        }
    }, [goalsStore]);

    useEffect(() => {
        if (!areaUid) {
            setIsError(true);
            setIsLoading(false);
            return;
        }
        const found = areasStore.areas.find((a: Area) => a.uid === areaUid);
        if (found) {
            setArea(found);
            setIsError(false);
        } else if (!areasStore.isLoading && areasStore.areas.length > 0) {
            setIsError(true);
        }
        setIsLoading(areasStore.isLoading && !found);
    }, [areaUid, areasStore.areas, areasStore.isLoading]);

    const loadAreaTasks = useCallback(
        async (silent = false) => {
            if (!area?.uid) return;
            if (!silent) setLoadingTasks(true);
            try {
                const result = await fetchTasks(
                    `?area_uid=${area.uid}&type=all&status=all`
                );
                setAreaTasks(result.tasks || []);
            } catch {
                if (!silent) setAreaTasks([]);
            } finally {
                if (!silent) setLoadingTasks(false);
            }
        },
        [area?.uid]
    );

    useEffect(() => {
        if (area?.uid) loadAreaTasks();
    }, [area?.uid, loadAreaTasks]);

    // A task added with the capture box shows up without a reload
    useEffect(
        () => onCaptureSaved(() => void loadAreaTasks(true)),
        [loadAreaTasks]
    );

    const handleCreateProject = async (project: Project) => {
        try {
            await createProject(project);
            await refreshProjects();
            setIsNewProjectOpen(false);
        } catch (error) {
            console.error('Error creating project:', error);
            showErrorToast(
                t(
                    'errors.changeNotSaved',
                    "Couldn't save your change. Try again."
                ),
                error
            );
        }
    };

    // Reloads the full project list and keeps the global store in step.
    const refreshProjects = async () => {
        const list = await fetchProjects('all', '');
        useStore.getState().projectsStore.setProjects(list);
    };

    // Projects, goals and tasks can be added elsewhere (MCP, the API,
    // another tab), so fetch them again when the area opens and whenever
    // the window comes back into view.
    useEffect(() => {
        if (!areaUid) return;
        refreshProjects().catch(() => undefined);
        useStore.getState().goalsStore.loadGoals(true);
    }, [areaUid]);

    useEffect(() => {
        if (!area?.uid) return;
        const refresh = () => {
            if (document.visibilityState !== 'visible') return;
            refreshProjects().catch(() => undefined);
            useStore.getState().goalsStore.loadGoals(true);
            loadAreaTasks(true);
        };
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [area?.uid, loadAreaTasks]);

    const { cardActions, modals: projectModals } = useProjectCardActions(() =>
        refreshProjects()
    );

    const areaProjects: Project[] = projectsStore.projects.filter(
        (p: Project) => {
            const projectArea = p.area || (p as any).Area;
            return projectArea?.uid === areaUid;
        }
    );

    // Done and cancelled projects fold away below the ones still going
    const isFinished = (p: Project) =>
        p.status === 'done' || p.status === 'cancelled';
    const openProjects = areaProjects.filter((p) => !isFinished(p));
    const finishedProjects = areaProjects.filter(isFinished);
    const renderProjectCard = (project: Project) => (
        <ProjectItem
            key={project.id}
            project={project}
            viewMode="cards"
            getCompletionPercentage={() =>
                (project as any).completion_percentage || 0
            }
            {...cardActions}
        />
    );

    const areaGoals: Goal[] = goalsStore.goals.filter(
        (g: Goal) =>
            g.Area?.uid === areaUid || (area && g.area_id === (area as any).id)
    );

    const setGoalArea = async (goal: Goal, areaId: number | null) => {
        if (!goal.uid) return;
        try {
            const result = await updateGoal(goal.uid, { area_id: areaId });
            const store = useStore.getState().goalsStore;
            store.setGoals(
                store.goals.map((g: Goal) =>
                    g.uid === result.goal.uid ? result.goal : g
                )
            );
            if (areaId === null) {
                const before = goal.area_id ?? (area as any)?.id ?? null;
                showUndoToast(
                    t('areas.goalRemoved', 'Goal removed from the area'),
                    () => void setGoalArea(goal, before)
                );
            }
        } catch (error) {
            showErrorToast(
                t(
                    'errors.changeNotSaved',
                    "Couldn't save your change. Try again."
                ),
                error
            );
        }
    };

    const handleRemoveGoalFromArea = (goal: Goal) => setGoalArea(goal, null);

    const handleTaskUpdate = async (updatedTask: Task) => {
        setAreaTasks((prev) =>
            prev.map((t) => (t.uid === updatedTask.uid ? updatedTask : t))
        );
        tasksStore.setTasks(
            tasksStore.tasks.map((t: Task) =>
                t.uid === updatedTask.uid ? updatedTask : t
            )
        );
    };

    const handleTaskDelete = (taskUid: string) => {
        setAreaTasks((prev) => prev.filter((t) => t.uid !== taskUid));
        tasksStore.setTasks(
            tasksStore.tasks.filter((t: Task) => t.uid !== taskUid)
        );
    };

    const handleAreaSave = async (areaData: Partial<Area>) => {
        if (!area?.uid) return;
        const result = await updateArea(area.uid, {
            name: areaData.name,
            description: areaData.description,
            color: areaData.color,
        });
        // The update answer has no can_leave, so keep what the list knew
        areasStore.setAreas(
            areasStore.areas.map((a: Area) =>
                a.uid === result.uid ? { ...a, ...result } : a
            )
        );
        setArea({ ...area, ...result });
        setIsEditModalOpen(false);
        const slug = result.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
        navigate(`/area/${result.uid}-${slug}`, { replace: true });
    };

    // The viewer gives up an area shared with them, and with it the projects
    // it brought along
    const handleLeaveArea = async () => {
        setIsLeaveConfirmOpen(false);
        if (!area?.uid) return;
        try {
            await leaveShare('area', area.uid);
        } catch {
            showErrorToast(
                t('shares.leave.failed', "Couldn't leave. Try again.")
            );
            return;
        }
        areasStore.setAreas(
            areasStore.areas.filter((a: Area) => a.uid !== area.uid)
        );
        refreshProjects().catch(() => undefined);
        showSuccessToast(
            t('shares.leave.left', 'You left "{{name}}"', { name: area.name })
        );
        navigate('/areas');
    };

    if (isLoading) {
        return <Skeleton kind="page" />;
    }

    if (isError || !area) {
        return (
            <div className="flex items-center justify-center h-64 text-red-500">
                {t('areas.notFound', 'Area not found.')}
            </div>
        );
    }

    const activeTasks = areaTasks.filter(
        (t) =>
            t.status !== 'done' &&
            t.status !== 2 &&
            t.status !== 'archived' &&
            t.status !== 3
    );
    const completedTasks = areaTasks.filter(
        (t) => t.status === 'done' || t.status === 2
    );

    const tabClass = (tab: AreaTab) =>
        `relative flex items-center self-stretch py-2.5 text-sm font-medium transition-colors ${
            activeTab === tab
                ? 'text-gray-900 dark:text-gray-100 after:absolute after:bottom-0 after:left-px after:right-px after:h-0.5 after:rounded-full after:bg-gray-900 dark:after:bg-gray-100'
                : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
        }`;

    return (
        <div className="w-full px-2 sm:px-4 lg:px-6 pt-4 pb-12">
            <AreaHero
                area={area}
                t={t}
                projectsCount={areaProjects.length}
                goalsCount={areaGoals.length}
                tasksCount={areaTasks.length}
                doneCount={completedTasks.length}
                totalCount={areaTasks.length}
                onShareClick={() => setIsShareModalOpen(true)}
                onEditClick={() => setIsEditModalOpen(true)}
                onLeaveClick={() => setIsLeaveConfirmOpen(true)}
            />

            <div className="mb-4">
                <div className="flex items-center min-h-[2.5rem]">
                    <div className="flex items-center gap-4 sm:gap-6 self-stretch pl-2 sm:pl-3">
                        <button
                            type="button"
                            onClick={() => setActiveTab('projects')}
                            className={tabClass('projects')}
                            aria-pressed={activeTab === 'projects'}
                        >
                            {t('projects.title', 'Projects')} (
                            {areaProjects.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('goals')}
                            className={tabClass('goals')}
                            aria-pressed={activeTab === 'goals'}
                        >
                            {t('goals.title', 'Goals')} ({areaGoals.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('tasks')}
                            className={tabClass('tasks')}
                            aria-pressed={activeTab === 'tasks'}
                        >
                            {t('areas.tasksInArea', 'Tasks')} (
                            {areaTasks.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('timeline')}
                            className={tabClass('timeline')}
                            aria-pressed={activeTab === 'timeline'}
                        >
                            {t('projectTimeline.title', 'Timeline')}
                        </button>
                    </div>
                </div>
            </div>

            {activeTab === 'timeline' && <RoadmapChart areaUid={area.uid} />}

            {activeTab === 'projects' &&
                (areaProjects.length === 0 ? (
                    <BlankSlate
                        section
                        title={t(
                            'areas.noProjects',
                            'No Projects in This Area'
                        )}
                        hint={t(
                            'areas.noProjectsHint',
                            'Projects you put in this area show here with their progress.'
                        )}
                        actions={[
                            {
                                label: t('projects.newProject', 'New Project'),
                                icon: PlusIcon,
                                onClick: () => setIsNewProjectOpen(true),
                            },
                        ]}
                    />
                ) : (
                    <div className="space-y-6">
                        {openProjects.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                {openProjects.map(renderProjectCard)}
                            </div>
                        )}
                        {finishedProjects.length > 0 && (
                            <div>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setShowFinished((value) => !value)
                                    }
                                    className="inline-flex items-center gap-1 px-2 text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                                    aria-expanded={showFinished}
                                    data-testid="area-finished-projects-toggle"
                                >
                                    <ChevronRightIcon
                                        className={`h-4 w-4 transition-transform ${showFinished ? 'rotate-90' : ''}`}
                                    />
                                    {t(
                                        'areas.finishedProjects',
                                        'Finished ({{count}})',
                                        { count: finishedProjects.length }
                                    )}
                                </button>
                                {showFinished && (
                                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 opacity-80">
                                        {finishedProjects.map(
                                            renderProjectCard
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                ))}

            {activeTab === 'goals' &&
                (areaGoals.length === 0 ? (
                    <BlankSlate
                        section
                        title={t(
                            'goals.noGoalsInArea',
                            'No Goals in This Area'
                        )}
                        hint={t(
                            'goals.noGoalsInAreaHint',
                            'Goals you link to this area show here.'
                        )}
                        actions={[
                            {
                                label: t('goals.newGoal', 'New Goal'),
                                icon: PlusIcon,
                                onClick: () => setIsNewGoalOpen(true),
                            },
                        ]}
                    />
                ) : (
                    <div
                        className={`task-list-container overflow-visible ${TASK_SHEET_CLASS} task-sheet-rails`}
                    >
                        {areaGoals.map((goal) => (
                            <div key={goal.uid}>
                                <GoalRow
                                    goal={goal}
                                    onRemoveFromArea={handleRemoveGoalFromArea}
                                />
                            </div>
                        ))}
                    </div>
                ))}

            {activeTab === 'tasks' &&
                (loadingTasks ? (
                    <Skeleton kind="list" />
                ) : activeTasks.length === 0 && completedTasks.length === 0 ? (
                    <BlankSlate
                        section
                        title={t('areas.noTasks', 'No Tasks in This Area')}
                        hint={t(
                            'areas.noTasksHint',
                            'Tasks with this area show here, whether or not they have a project.'
                        )}
                        actions={[
                            {
                                label: t('tasks.addTask', 'Add Task'),
                                icon: PlusIcon,
                                onClick: () =>
                                    openCapture(
                                        'task',
                                        null,
                                        `~${formatTokenName(area.name)} `
                                    ),
                            },
                        ]}
                    />
                ) : (
                    <div className="space-y-6">
                        {activeTasks.length > 0 && (
                            <TaskList
                                tasks={activeTasks}
                                projects={projectsStore.projects}
                                onTaskUpdate={handleTaskUpdate}
                                onTaskDelete={handleTaskDelete}
                                hideAreaName
                            />
                        )}
                        {completedTasks.length > 0 && (
                            <div>
                                <h3 className="px-2 text-sm font-medium text-gray-500 dark:text-gray-400 mb-3">
                                    {t('tasks.completed', 'Completed')} (
                                    {completedTasks.length})
                                </h3>
                                <TaskList
                                    tasks={completedTasks}
                                    projects={projectsStore.projects}
                                    onTaskUpdate={handleTaskUpdate}
                                    onTaskDelete={handleTaskDelete}
                                    hideAreaName
                                    showCompletedTasks={true}
                                />
                            </div>
                        )}
                    </div>
                ))}

            {projectModals}

            {isNewProjectOpen && (
                <ProjectModal
                    isOpen={isNewProjectOpen}
                    onClose={() => setIsNewProjectOpen(false)}
                    onSave={handleCreateProject}
                    areas={areasStore.areas}
                    defaultAreaId={area.id}
                />
            )}

            {isNewGoalOpen && (
                <GoalModal
                    isOpen={isNewGoalOpen}
                    onClose={() => setIsNewGoalOpen(false)}
                    defaultAreaId={area.id}
                />
            )}

            {isEditModalOpen && (
                <AreaModal
                    isOpen={isEditModalOpen}
                    area={area}
                    onSave={handleAreaSave}
                    onClose={() => setIsEditModalOpen(false)}
                />
            )}

            <ShareModal
                isOpen={isShareModalOpen}
                onClose={() => setIsShareModalOpen(false)}
                resourceType="area"
                resourceUid={area.uid || null}
                resourceName={area.name}
            />

            {isLeaveConfirmOpen && (
                <ConfirmDialog
                    title={t('shares.leave.areaTitle', 'Leave {{name}}?', {
                        name: area.name,
                    })}
                    message={t(
                        'shares.leave.areaMessage',
                        'You will no longer see "{{name}}" or the projects shared with it, and your open tasks there will be unassigned. The person who shared it will be told.',
                        { name: area.name }
                    )}
                    confirmButtonText={t('confirm.leaveArea', 'Leave Area')}
                    keepButtonText={t('confirm.stay', 'Stay')}
                    onConfirm={handleLeaveArea}
                    onCancel={() => setIsLeaveConfirmOpen(false)}
                />
            )}
        </div>
    );
};

export default AreaDetails;
