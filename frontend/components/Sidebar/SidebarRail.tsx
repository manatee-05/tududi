import React from 'react';
import { Location } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    BookOpenIcon,
    ChartBarIcon,
    FireIcon,
    FlagIcon,
    FolderIcon,
    QueueListIcon,
    Squares2X2Icon,
    TagIcon,
    UserGroupIcon,
} from '@heroicons/react/24/outline';
import { useStore } from '../../store/useStore';
import type { SidebarVisibleSections } from '../Profile/types';
import {
    groupSections,
    type SidebarSectionId,
} from '../../utils/sidebarLayout';
import SidebarNav from './SidebarNav';
import { ICON_CLASS, ROW_ACTIVE, ROW_CLASS, ROW_IDLE } from './SidebarSection';

interface SidebarRailProps {
    handleNavClick: (path: string, title: string) => void;
    location: Location;
    isDarkMode: boolean;
    openTaskModal: () => void;
}

// Sections that have a page of their own, in the user's sidebar order.
const SECTION_LINKS: Partial<
    Record<
        SidebarSectionId,
        {
            path: string;
            match: RegExp;
            titleKey: string;
            title: string;
            Icon: typeof FolderIcon;
        }
    >
> = {
    projects: {
        path: '/projects',
        match: /^\/projects?(\/|$)/,
        titleKey: 'sidebar.projects',
        title: 'Projects',
        Icon: FolderIcon,
    },
    areas: {
        path: '/areas',
        match: /^\/areas?(\/|$)/,
        titleKey: 'sidebar.areas',
        title: 'Areas',
        Icon: Squares2X2Icon,
    },
    goals: {
        path: '/goals',
        match: /^\/goals?(\/|$)/,
        titleKey: 'sidebar.goals',
        title: 'Goals',
        Icon: FlagIcon,
    },
    notes: {
        path: '/notes',
        match: /^\/notes?(\/|$)/,
        titleKey: 'sidebar.notes',
        title: 'Notes',
        Icon: BookOpenIcon,
    },
    tags: {
        path: '/tags',
        match: /^\/tags?(\/|$)/,
        titleKey: 'sidebar.tags',
        title: 'Tags',
        Icon: TagIcon,
    },
    people: {
        path: '/people',
        match: /^\/(people|person)(\/|$)/,
        titleKey: 'sidebar.people',
        title: 'People',
        Icon: UserGroupIcon,
    },
    habits: {
        path: '/habits',
        match: /^\/habits?(\/|$)/,
        titleKey: 'sidebar.habits',
        title: 'Habits',
        Icon: FireIcon,
    },
    views: {
        path: '/views',
        match: /^\/views(\/|$)/,
        titleKey: 'sidebar.views',
        title: 'Views',
        Icon: QueueListIcon,
    },
    insights: {
        path: '/insights/reports',
        match: /^\/insights(\/|$)/,
        titleKey: 'sidebar.reports',
        title: 'Reports',
        Icon: ChartBarIcon,
    },
};

// The collapsed sidebar: icons only, each group in a tinted capsule. Labels
// stay as tooltips and accessible names.
const SidebarRail: React.FC<SidebarRailProps> = ({
    handleNavClick,
    location,
    isDarkMode,
    openTaskModal,
}) => {
    const { t } = useTranslation();
    const sectionOrder = useStore(
        (state) => state.userSettingsStore.sidebarSectionOrder
    );
    const visibleSections = useStore(
        (state) => state.userSettingsStore.sidebarVisibleSections
    );
    const habitsEnabled = useStore(
        (state) => state.userSettingsStore.habitsEnabled
    );

    const sections = sectionOrder.filter((id) => {
        if (!SECTION_LINKS[id as SidebarSectionId]) return false;
        if (visibleSections[id as keyof SidebarVisibleSections] === false) {
            return false;
        }
        return id !== 'habits' || habitsEnabled;
    });

    const groups = groupSections(sections).filter(
        (group) => group.sections.length > 0
    );

    return (
        <div className="flex flex-col items-center gap-2">
            <SidebarNav
                compact
                handleNavClick={handleNavClick}
                location={location}
                isDarkMode={isDarkMode}
                openTaskModal={openTaskModal}
            />
            {groups.map((group) => (
                <ul
                    key={group.id}
                    className="flex flex-col items-center rounded-item bg-gray-100 dark:bg-white/5"
                >
                    {group.sections.map((id) => {
                        const section = SECTION_LINKS[id]!;
                        const title = t(section.titleKey, section.title);
                        const active = section.match.test(location.pathname);
                        return (
                            <li key={id}>
                                <button
                                    type="button"
                                    onClick={() =>
                                        handleNavClick(section.path, title)
                                    }
                                    title={title}
                                    aria-label={title}
                                    aria-current={active ? 'page' : undefined}
                                    data-testid={`sidebar-rail-${id}`}
                                    className={`${ROW_CLASS} w-[38px] justify-center ${active ? ROW_ACTIVE : ROW_IDLE}`}
                                >
                                    <section.Icon
                                        className={`${ICON_CLASS} ${active ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400'}`}
                                    />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            ))}
        </div>
    );
};

export default SidebarRail;
