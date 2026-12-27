import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Project } from '../../entities/Project';
import { completeProject, updateProject } from '../../utils/projectsService';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';
import { useToast } from '../Shared/ToastContext';

// Open tasks according to the counts a project card or page already has.
export const countOpenTasks = (project: Project): number => {
    const status = project.task_status;
    if (!status) return 0;
    return Math.max(0, status.total - status.done);
};

interface PendingCompletion {
    project: Project;
    onDone: (project: Project) => void;
}

// Marking a project done goes through here so a project with open tasks
// asks whether to finish them too. `request` resolves straight away when
// nothing is open; otherwise `dialog` shows the question.
const useCompleteProject = () => {
    const { t } = useTranslation();
    const { showSuccessToast, showErrorToast, showUndoToast } = useToast();
    const [pending, setPending] = useState<PendingCompletion | null>(null);
    const [saving, setSaving] = useState(false);

    const run = async (
        project: Project,
        completeOpenTasks: boolean,
        onDone: (project: Project) => void
    ) => {
        if (!project.uid) return;
        setSaving(true);
        try {
            const result = await completeProject(
                project.uid,
                completeOpenTasks
            );
            onDone(result.project);
            if (result.completed_tasks > 0) {
                showSuccessToast(
                    t(
                        'project.completedWithTasks',
                        'Project completed, {{count}} tasks marked done',
                        { count: result.completed_tasks }
                    )
                );
            } else {
                showUndoToast(
                    t('project.completedToast', 'Project completed'),
                    () => {
                        updateProject(project.uid!, { status: project.status })
                            .then(onDone)
                            .catch((error) =>
                                showErrorToast(
                                    t(
                                        'errors.projectStatusUpdateFailed',
                                        "Couldn't update project status. Try again."
                                    ),
                                    error
                                )
                            );
                    }
                );
            }
        } catch {
            showErrorToast(
                t(
                    'errors.projectStatusUpdateFailed',
                    "Couldn't update project status. Try again."
                )
            );
        } finally {
            setSaving(false);
            setPending(null);
        }
    };

    const request = (
        project: Project,
        openTasks: number,
        onDone: (project: Project) => void
    ) => {
        if (openTasks > 0) {
            setPending({ project, onDone });
            return;
        }
        run(project, false, onDone);
    };

    const dialog = pending ? (
        <Dialog
            title={t('project.completeTitle', 'Complete "{{name}}"?', {
                name: pending.project.name,
            })}
            description={t(
                'project.completeOpenTasks',
                'This project still has open tasks. Mark them done too, or leave them open? Recurring tasks keep their schedule either way.'
            )}
            onClose={() => setPending(null)}
            locked={saving}
            testId="complete-project-dialog"
            footer={
                <>
                    <Button
                        variant="ghost"
                        disabled={saving}
                        onClick={() => setPending(null)}
                    >
                        {t('common.cancel', 'Cancel')}
                    </Button>
                    <Button
                        variant="secondary"
                        disabled={saving}
                        onClick={() =>
                            run(pending.project, false, pending.onDone)
                        }
                        data-testid="complete-project-leave-tasks"
                    >
                        {t('project.leaveTasksOpen', 'Leave Them Open')}
                    </Button>
                    <Button
                        disabled={saving}
                        onClick={() =>
                            run(pending.project, true, pending.onDone)
                        }
                        data-testid="complete-project-with-tasks"
                    >
                        {t('project.completeTasksToo', 'Mark Them Done Too')}
                    </Button>
                </>
            }
        />
    ) : null;

    return { requestComplete: request, completeDialog: dialog };
};

export default useCompleteProject;
