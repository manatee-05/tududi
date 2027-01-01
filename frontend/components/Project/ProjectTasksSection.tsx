import React from 'react';
import BlankSlate from '../Shared/BlankSlate';
import { PlusIcon } from '@heroicons/react/24/outline';
import { Project } from '../../entities/Project';
import { Task } from '../../entities/Task';
import TaskList from '../Task/TaskList';
import { TFunction } from 'i18next';

interface ProjectTasksSectionProps {
    displayTasks: Task[];
    onTaskUpdate: (task: Task) => Promise<void>;
    onTaskCompletionToggle: (task: Task) => void;
    onTaskDelete: (taskUid: string) => void;
    onToggleToday: (taskId: number, task?: Task) => Promise<void>;
    allProjects: Project[];
    showCompleted: boolean;
    taskSearchQuery: string;
    // Left out for someone who can only view the project
    onAddTask?: () => void;
    onTaskReorder?: (orderedUids: string[]) => void;
    t: TFunction;
}

const ProjectTasksSection: React.FC<ProjectTasksSectionProps> = ({
    displayTasks,
    onTaskUpdate,
    onTaskCompletionToggle,
    onTaskDelete,
    onToggleToday,
    allProjects,
    showCompleted,
    taskSearchQuery,
    onAddTask,
    onTaskReorder,
    t,
}) => {
    return (
        <div className="xl:col-span-2 flex flex-col gap-2">
            <div className="transition-all duration-300 ease-in-out overflow-visible">
                {displayTasks.length > 0 ? (
                    <div className="transition-all duration-300 ease-in-out opacity-100 transform translate-y-0 overflow-visible">
                        <TaskList
                            tasks={displayTasks}
                            onTaskUpdate={onTaskUpdate}
                            onTaskCompletionToggle={onTaskCompletionToggle}
                            onTaskDelete={onTaskDelete}
                            projects={allProjects}
                            hideProjectName={true}
                            onToggleToday={onToggleToday}
                            showCompletedTasks={showCompleted}
                            onReorder={onTaskReorder}
                        />
                    </div>
                ) : (
                    <div className="transition-all duration-300 ease-in-out opacity-100 transform translate-y-0">
                        {taskSearchQuery.trim() ? (
                            <BlankSlate
                                section
                                title={t(
                                    'tasks.noMatchTitle',
                                    'No Tasks Found'
                                )}
                                hint={t(
                                    'tasks.noMatchHint',
                                    'Try a different search.'
                                )}
                            />
                        ) : (
                            <BlankSlate
                                section
                                title={
                                    showCompleted
                                        ? t(
                                              'project.noCompletedTasks',
                                              'No Finished Tasks'
                                          )
                                        : t(
                                              'project.noTasks',
                                              'No Tasks in This Project'
                                          )
                                }
                                hint={
                                    showCompleted
                                        ? t(
                                              'project.noCompletedTasksHint',
                                              'Tasks you finish in this project show here.'
                                          )
                                        : t(
                                              'project.noTasksHint',
                                              'Add the next step. Tasks you finish count toward its progress.'
                                          )
                                }
                                actions={
                                    onAddTask && !showCompleted
                                        ? [
                                              {
                                                  label: t(
                                                      'tasks.addTask',
                                                      'Add Task'
                                                  ),
                                                  icon: PlusIcon,
                                                  onClick: onAddTask,
                                              },
                                          ]
                                        : []
                                }
                            />
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default ProjectTasksSection;
