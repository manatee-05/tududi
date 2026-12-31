import React from 'react';
import { useTranslation } from 'react-i18next';
import type { Location } from 'react-router-dom';
import { Area } from '../../entities/Area';
import { Note } from '../../entities/Note';
import { Tag } from '../../entities/Tag';
import { Person } from '../../entities/Person';
import { useStore } from '../../store/useStore';
import {
    groupSections,
    type SidebarGroupId,
    type SidebarSectionId,
} from '../../utils/sidebarLayout';
import SidebarAdmin from './SidebarAdmin';
import SidebarAreas from './SidebarAreas';
import SidebarBoards from './SidebarBoards';
import SidebarBookmarks, { useHasFavorites } from './SidebarBookmarks';
import SidebarGoals from './SidebarGoals';
import SidebarHabits from './SidebarHabits';
import SidebarInsights from './SidebarInsights';
import SidebarNav from './SidebarNav';
import SidebarNotes from './SidebarNotes';
import SidebarPeople from './SidebarPeople';
import SidebarProjects from './SidebarProjects';
import SidebarTags from './SidebarTags';
import SidebarViews from './SidebarViews';

export interface SidebarGroupsProps {
    handleNavClick: (path: string, title: string) => void;
    location: Location;
    currentUser: { is_admin?: boolean; role?: string };
    isDarkMode: boolean;
    openTaskModal: () => void;
    openProjectModal: () => void;
    onCreateNote: () => void;
    openAreaModal: (area: Area | null) => void;
    openGoalModal: () => void;
    openTagModal: (tag: Tag | null) => void;
    openPersonModal: (person: Person | null) => void;
    openNewHabit: () => void;
    notes: Note[];
    areas: Area[];
    tags: Tag[];
    // Each group on a card of its own, for the Browse page on phones
    cards?: boolean;
}

// Everything there is to go to, in labelled groups that are always open. The
// sidebar and the Browse page on phones show the same list.
const SidebarGroups: React.FC<SidebarGroupsProps> = ({
    handleNavClick,
    location,
    currentUser,
    isDarkMode,
    openTaskModal,
    openProjectModal,
    onCreateNote,
    openAreaModal,
    openGoalModal,
    openTagModal,
    openPersonModal,
    openNewHabit,
    notes,
    areas,
    tags,
    cards = false,
}) => {
    const { t } = useTranslation();
    const habitsEnabled = useStore(
        (state) => state.userSettingsStore.habitsEnabled
    );
    const visibleSections = useStore(
        (state) => state.userSettingsStore.sidebarVisibleSections
    );
    const sectionOrder = useStore(
        (state) => state.userSettingsStore.sidebarSectionOrder
    );
    const hasFavorites = useHasFavorites();

    const nav = { handleNavClick, location };
    const elements: Record<SidebarSectionId, JSX.Element> = {
        favorites: <SidebarBookmarks {...nav} />,
        projects: (
            <SidebarProjects
                {...nav}
                isDarkMode={isDarkMode}
                openProjectModal={openProjectModal}
            />
        ),
        areas: (
            <SidebarAreas
                {...nav}
                areas={areas}
                isDarkMode={isDarkMode}
                openAreaModal={openAreaModal}
            />
        ),
        goals: <SidebarGoals {...nav} openGoalModal={openGoalModal} />,
        notes: (
            <SidebarNotes
                {...nav}
                onCreateNote={onCreateNote}
                notes={notes}
                isDarkMode={isDarkMode}
            />
        ),
        tags: (
            <SidebarTags
                {...nav}
                isDarkMode={isDarkMode}
                openTagModal={openTagModal}
                tags={tags}
            />
        ),
        people: <SidebarPeople {...nav} openPersonModal={openPersonModal} />,
        habits: (
            <SidebarHabits
                {...nav}
                isDarkMode={isDarkMode}
                openNewHabit={openNewHabit}
            />
        ),
        views: <SidebarViews {...nav} isDarkMode={isDarkMode} />,
        boards: <SidebarBoards {...nav} />,
        insights: <SidebarInsights {...nav} />,
    };

    const groupLabels: Record<SidebarGroupId, string> = {
        organize: t('sidebar.groups.organize', 'Organize'),
        track: t('sidebar.groups.track', 'Track'),
        favorites: t('sidebar.bookmarks', 'Favorites'),
    };

    const groups = groupSections(
        sectionOrder.filter((id) => {
            if (visibleSections[id as SidebarSectionId] === false) return false;
            if (id === 'habits') return habitsEnabled;
            if (id === 'favorites') return hasFavorites;
            return true;
        })
    ).filter((group) => group.sections.length > 0);

    const card = cards ? 'rounded-nav bg-white p-1 dark:bg-gray-900' : '';

    return (
        <>
            <div className={card}>
                <SidebarNav
                    {...nav}
                    isDarkMode={isDarkMode}
                    openTaskModal={openTaskModal}
                />
            </div>
            {groups.map((group) => (
                <section
                    key={group.id}
                    aria-labelledby={`sidebar-group-${group.id}`}
                >
                    <h2
                        id={`sidebar-group-${group.id}`}
                        className="px-[11px] pb-1 pt-3.5 font-sans text-xs font-medium text-gray-500 dark:text-gray-400"
                    >
                        {groupLabels[group.id]}
                    </h2>
                    <div className={card}>
                        {group.sections.map((id) => (
                            <React.Fragment key={id}>
                                {elements[id]}
                            </React.Fragment>
                        ))}
                        {group.id === 'track' && (
                            <SidebarAdmin {...nav} currentUser={currentUser} />
                        )}
                    </div>
                </section>
            ))}
        </>
    );
};

export default SidebarGroups;
