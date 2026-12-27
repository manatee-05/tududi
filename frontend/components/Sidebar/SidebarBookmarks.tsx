import React from 'react';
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
    const projects = useStore((state) => state.projectsStore.projects);
    const setProjects = useStore((state) => state.projectsStore.setProjects);
    const notes = useStore((state) => state.notesStore.notes);
    const setNotes = useStore((state) => state.notesStore.setNotes);
    const tags = useStore((state) => state.tagsStore.tags);
    const setTags = useStore((state) => state.tagsStore.setTags);

    const pinnedProjects = projects.filter((p) => p.pin_to_sidebar);
    const pinnedNotes = notes.filter((n) => n.pin_to_sidebar);
    const pinnedTags = tags.filter((t) => t.pinned);

    const isActive = (path: string) => location.pathname === path;

    const unpinProject = async (project: Project, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!project.uid) return;
        setProjects(
            projects.map((p) =>
                p.uid === project.uid ? { ...p, pin_to_sidebar: false } : p
            )
        );
        try {
            await updateProject(project.uid, { pin_to_sidebar: false });
        } catch {
            setProjects(
                projects.map((p) =>
                    p.uid === project.uid ? { ...p, pin_to_sidebar: true } : p
                )
            );
        }
    };

    const unpinNote = async (note: Note, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!note.uid) return;
        setNotes(
            notes.map((n) =>
                n.uid === note.uid ? { ...n, pin_to_sidebar: false } : n
            )
        );
        try {
            await updateNote(note.uid, { ...note, pin_to_sidebar: false });
        } catch {
            setNotes(
                notes.map((n) =>
                    n.uid === note.uid ? { ...n, pin_to_sidebar: true } : n
                )
            );
        }
    };

    const unpinTag = async (tag: Tag, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!tag.uid) return;
        setTags(
            tags.map((t) => (t.uid === tag.uid ? { ...t, pinned: false } : t))
        );
        try {
            await updateTag(tag.uid, { ...tag, pinned: false });
        } catch {
            setTags(
                tags.map((t) =>
                    t.uid === tag.uid ? { ...t, pinned: true } : t
                )
            );
        }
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
                            className="flex h-6 w-6 max-phone:h-11 items-center justify-center rounded-md opacity-0 transition-opacity duration-fast group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
                            className="flex h-6 w-6 max-phone:h-11 items-center justify-center rounded-md opacity-0 transition-opacity duration-fast group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
                            className="flex h-6 w-6 max-phone:h-11 items-center justify-center rounded-md opacity-0 transition-opacity duration-fast group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
