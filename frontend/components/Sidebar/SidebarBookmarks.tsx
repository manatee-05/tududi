import React from 'react';
import { useToast } from '../Shared/ToastContext';
import { useTranslation } from 'react-i18next';
import { Location } from 'react-router-dom';
import {
    FolderIcon,
    BookOpenIcon,
    TagIcon,
    XMarkIcon,
} from '@heroicons/react/24/outline';
import { useStore } from '../../store/useStore';
import { updateProject } from '../../utils/projectsService';
import { updateNote } from '../../utils/notesService';
import { updateTag } from '../../utils/tagsService';
import { createNoteUrl, createTagUrl } from '../../utils/slugUtils';
import { Project } from '../../entities/Project';
import { Note } from '../../entities/Note';
import { Tag } from '../../entities/Tag';
import { ICON_CLASS, SidebarRow } from './SidebarSection';

interface SidebarBookmarksProps {
    handleNavClick: (path: string, title: string, icon: JSX.Element) => void;
    location: Location;
}

const getProjectPath = (project: Project) => {
    const slug = project.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    return `/project/${project.uid}-${slug}`;
};

const getNotePath = (note: Note) => {
    try {
        return createNoteUrl(note);
    } catch {
        return '/notes';
    }
};

const getTagPath = (tag: Tag) => {
    try {
        return createTagUrl(tag);
    } catch {
        return '/tags';
    }
};

// Whether anything is pinned, so the group's label can stay away until then.
export const useHasFavorites = () => {
    const projects = useStore((state) => state.projectsStore.projects);
    const notes = useStore((state) => state.notesStore.notes);
    const tags = useStore((state) => state.tagsStore.tags);
    return (
        projects.some((p) => p.pin_to_sidebar) ||
        notes.some((n) => n.pin_to_sidebar) ||
        tags.some((t) => t.pinned)
    );
};

const SidebarBookmarks: React.FC<SidebarBookmarksProps> = ({
    handleNavClick,
    location,
}) => {
    const { t } = useTranslation();
    const { showErrorToast, showUndoToast } = useToast();
    const projects = useStore((state) => state.projectsStore.projects);
    const notes = useStore((state) => state.notesStore.notes);
    const tags = useStore((state) => state.tagsStore.tags);

    const pinnedProjects = projects.filter((p) => p.pin_to_sidebar);
    const pinnedNotes = notes.filter((n) => n.pin_to_sidebar);
    const pinnedTags = tags.filter((t) => t.pinned);

    const isActive = (path: string) => location.pathname === path;

    const setProjectPinned = async (project: Project, pinned: boolean) => {
        if (!project.uid) return;
        const show = (value: boolean) => {
            const store = useStore.getState().projectsStore;
            store.setProjects(
                store.projects.map((item: Project) =>
                    item.uid === project.uid
                        ? { ...item, pin_to_sidebar: value }
                        : item
                )
            );
        };
        show(pinned);
        try {
            await updateProject(project.uid, { pin_to_sidebar: pinned });
            if (!pinned) {
                showUndoToast(
                    t('sidebar.unpinned', '"{{name}}" unpinned', {
                        name: project.name,
                    }),
                    () => void setProjectPinned(project, true)
                );
            }
        } catch (error) {
            show(!pinned);
            showErrorToast(
                t(
                    'errors.changeNotSaved',
                    "Couldn't save your change. Try again."
                ),
                error
            );
        }
    };

    const unpinProject = (project: Project, e: React.MouseEvent) => {
        e.stopPropagation();
        void setProjectPinned(project, false);
    };

    const setNotePinned = async (note: Note, pinned: boolean) => {
        if (!note.uid) return;
        const show = (value: boolean) => {
            const store = useStore.getState().notesStore;
            store.setNotes(
                store.notes.map((item: Note) =>
                    item.uid === note.uid
                        ? { ...item, pin_to_sidebar: value }
                        : item
                )
            );
        };
        show(pinned);
        try {
            await updateNote(note.uid, { ...note, pin_to_sidebar: pinned });
            if (!pinned) {
                showUndoToast(
                    t('sidebar.unpinned', '"{{name}}" unpinned', {
                        name: note.title,
                    }),
                    () => void setNotePinned(note, true)
                );
            }
        } catch (error) {
            show(!pinned);
            showErrorToast(
                t(
                    'errors.changeNotSaved',
                    "Couldn't save your change. Try again."
                ),
                error
            );
        }
    };

    const unpinNote = (note: Note, e: React.MouseEvent) => {
        e.stopPropagation();
        void setNotePinned(note, false);
    };

    const setTagPinned = async (tag: Tag, pinned: boolean) => {
        if (!tag.uid) return;
        const show = (value: boolean) => {
            const store = useStore.getState().tagsStore;
            store.setTags(
                store.tags.map((item: Tag) =>
                    item.uid === tag.uid ? { ...item, pinned: value } : item
                )
            );
        };
        show(pinned);
        try {
            await updateTag(tag.uid, { ...tag, pinned });
            if (!pinned) {
                showUndoToast(
                    t('sidebar.unpinned', '"{{name}}" unpinned', {
                        name: tag.name,
                    }),
                    () => void setTagPinned(tag, true)
                );
            }
        } catch (error) {
            show(!pinned);
            showErrorToast(
                t(
                    'errors.changeNotSaved',
                    "Couldn't save your change. Try again."
                ),
                error
            );
        }
    };

    const unpinTag = (tag: Tag, e: React.MouseEvent) => {
        e.stopPropagation();
        void setTagPinned(tag, false);
    };

    return (
        <div className="flex flex-col">
            {pinnedProjects.map((project) => (
                <SidebarRow
                    key={project.uid}
                    icon={
                        <FolderIcon
                            className={`${ICON_CLASS} text-gray-500 dark:text-gray-400`}
                        />
                    }
                    label={project.name}
                    active={isActive(getProjectPath(project))}
                    onClick={() =>
                        handleNavClick(
                            getProjectPath(project),
                            project.name,
                            <FolderIcon className="h-4 w-4 mr-2" />
                        )
                    }
                    action={
                        <button
                            type="button"
                            onClick={(e) => unpinProject(project, e)}
                            className="hit-area flex h-6 w-6 max-phone:h-11 items-center justify-center rounded-md opacity-0 transition-opacity duration-fast group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            aria-label={t(
                                'actions.unpinNamed',
                                'Unpin {{name}}',
                                { name: project.name }
                            )}
                            title={t('actions.unpinNamed', 'Unpin {{name}}', {
                                name: project.name,
                            })}
                        >
                            <XMarkIcon className="h-4 w-4" />
                        </button>
                    }
                />
            ))}
            {pinnedNotes.map((note) => (
                <SidebarRow
                    key={note.uid || note.id}
                    icon={
                        <BookOpenIcon
                            className={`${ICON_CLASS} text-gray-500 dark:text-gray-400`}
                        />
                    }
                    label={note.title}
                    active={isActive(getNotePath(note))}
                    onClick={() =>
                        handleNavClick(
                            getNotePath(note),
                            note.title,
                            <BookOpenIcon className="h-4 w-4 mr-2" />
                        )
                    }
                    action={
                        <button
                            type="button"
                            onClick={(e) => unpinNote(note, e)}
                            className="hit-area flex h-6 w-6 max-phone:h-11 items-center justify-center rounded-md opacity-0 transition-opacity duration-fast group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            aria-label={t(
                                'actions.unpinNamed',
                                'Unpin {{name}}',
                                { name: note.title }
                            )}
                            title={t('actions.unpinNamed', 'Unpin {{name}}', {
                                name: note.title,
                            })}
                        >
                            <XMarkIcon className="h-4 w-4" />
                        </button>
                    }
                />
            ))}
            {pinnedTags.map((tag) => (
                <SidebarRow
                    key={tag.uid || tag.id}
                    icon={
                        <TagIcon
                            className={`${ICON_CLASS} text-gray-500 dark:text-gray-400`}
                        />
                    }
                    label={tag.name}
                    active={isActive(getTagPath(tag))}
                    onClick={() =>
                        handleNavClick(
                            getTagPath(tag),
                            tag.name,
                            <TagIcon className="h-4 w-4 mr-2" />
                        )
                    }
                    action={
                        <button
                            type="button"
                            onClick={(e) => unpinTag(tag, e)}
                            className="hit-area flex h-6 w-6 max-phone:h-11 items-center justify-center rounded-md opacity-0 transition-opacity duration-fast group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            aria-label={t(
                                'actions.unpinNamed',
                                'Unpin {{name}}',
                                { name: tag.name }
                            )}
                            title={t('actions.unpinNamed', 'Unpin {{name}}', {
                                name: tag.name,
                            })}
                        >
                            <XMarkIcon className="h-4 w-4" />
                        </button>
                    }
                />
            ))}
        </div>
    );
};

export default SidebarBookmarks;
