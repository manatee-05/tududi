import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Project, ProjectStatus } from '../../entities/Project';
import { Area } from '../../entities/Area';
import { deleteProject, updateProject } from '../../utils/projectsService';
import { isSomeday, toggledSomedayTags } from '../../utils/someday';
import { useStore } from '../../store/useStore';
import { useToast } from '../Shared/ToastContext';
import ConfirmDialog from '../Shared/ConfirmDialog';
import ProjectModal from './ProjectModal';
import ProjectShareModal from './ProjectShareModal';
import useCompleteProject, { countOpenTasks } from './useCompleteProject';

// Handlers and modals behind the ProjectItem cards, so a page can show the
// same cards /projects shows. `refresh` reloads that page's project list.
const useProjectCardActions = (refresh: () => Promise<void>) => {
    const { t } = useTranslation();
    const { showErrorToast, showUndoToast } = useToast();
    const areas: Area[] = useStore((state: any) => state.areasStore.areas);
    const areasLoaded = useStore((state: any) => state.areasStore.hasLoaded);
    const loadAreas = useStore((state: any) => state.areasStore.loadAreas);

    const [activeDropdown, setActiveDropdown] = useState<number | null>(null);
    const [projectModal, setProjectModal] = useState<{
        isOpen: boolean;
        project: Project | null;
    }>({ isOpen: false, project: null });
    const [projectToDelete, setProjectToDelete] = useState<Project | null>(
        null
    );
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [projectShare, setProjectShare] = useState<Project | null>(null);
    const { requestComplete, completeDialog } = useCompleteProject();

    useEffect(() => {
        if (!areasLoaded) loadAreas();
    }, [areasLoaded, loadAreas]);

    const closeModal = () => setProjectModal({ isOpen: false, project: null });

    const handleSave = async (project: Project) => {
        try {
            if (project.uid) await updateProject(project.uid, project);
            await refresh();
        } catch {
            showErrorToast(
                t(
                    'errors.failedToSaveProject',
                    "Couldn't save project. Try again."
                )
            );
        } finally {
            closeModal();
        }
    };

    const handleDeleteUid = async (projectUid: string) => {
        try {
            await deleteProject(projectUid);
            await refresh();
        } catch {
            showErrorToast(
                t(
                    'errors.failedToDeleteProject',
                    "Couldn't delete project. Try again."
                )
            );
        } finally {
            closeModal();
        }
    };

    const handleConfirmDelete = async () => {
        if (projectToDelete?.uid) await handleDeleteUid(projectToDelete.uid);
        setIsDeleteOpen(false);
        setProjectToDelete(null);
    };

    const handleStatusChange = async (
        project: Project,
        status: ProjectStatus
    ) => {
        if (!project.uid) return;
        if (status === 'done' && project.status !== 'done') {
            requestComplete(project, countOpenTasks(project), () => {
                refresh();
            });
            return;
        }
        try {
            await updateProject(project.uid, { status });
            await refresh();
        } catch {
            showErrorToast(
                t(
                    'errors.failedToSaveProject',
                    "Couldn't save project. Try again."
                )
            );
        }
    };

    const handleToggleSomeday = async (project: Project) => {
        if (!project.uid) return;
        const uid = project.uid;
        const parked = isSomeday(project);
        const before = (project.tags || []).map((tag) => tag.name);
        const setTagNames = async (names: string[]) => {
            try {
                await updateProject(uid, {
                    tags: names.map((name) => ({ name })),
                });
                await refresh();
                return true;
            } catch {
                showErrorToast(
                    t('someday.moveFailed', 'Move failed. Try again.')
                );
                return false;
            }
        };
        if (await setTagNames(toggledSomedayTags(project))) {
            showUndoToast(
                parked
                    ? t('someday.movedOut', 'Moved out of Someday')
                    : t('someday.movedIn', 'Moved to Someday'),
                () => void setTagNames(before)
            );
        }
    };

    const cardActions = {
        activeDropdown,
        setActiveDropdown,
        handleEditProject: (project: Project) =>
            setProjectModal({ isOpen: true, project }),
        setProjectToDelete,
        setIsConfirmDialogOpen: setIsDeleteOpen,
        onOpenShare: setProjectShare,
        onStatusChange: handleStatusChange,
        onToggleSomeday: handleToggleSomeday,
    };

    const modals = (
        <>
            {projectModal.isOpen && (
                <ProjectModal
                    isOpen={projectModal.isOpen}
                    onClose={closeModal}
                    onSave={handleSave}
                    onDelete={handleDeleteUid}
                    project={projectModal.project || undefined}
                    areas={areas}
                />
            )}
            {isDeleteOpen && projectToDelete && (
                <ConfirmDialog
                    title={t(
                        'modals.deleteProject.title',
                        'Delete {{projectName}}?',
                        { projectName: projectToDelete.name }
                    )}
                    message={t(
                        'modals.deleteProject.message',
                        "Its tasks and notes stay, without a project. This can't be undone.",
                        { projectName: projectToDelete.name }
                    )}
                    confirmButtonText={t(
                        'confirm.deleteProject',
                        'Delete Project'
                    )}
                    keepButtonText={t('confirm.keepProject', 'Keep Project')}
                    onConfirm={handleConfirmDelete}
                    onCancel={() => {
                        setIsDeleteOpen(false);
                        setProjectToDelete(null);
                    }}
                />
            )}
            {projectShare && (
                <ProjectShareModal
                    isOpen={!!projectShare}
                    onClose={() => setProjectShare(null)}
                    project={projectShare}
                />
            )}
            {completeDialog}
        </>
    );

    return { cardActions, modals };
};

export default useProjectCardActions;
