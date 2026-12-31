import React, { useEffect } from 'react';
import { Location } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Bars3BottomLeftIcon,
    CalendarDaysIcon,
    InboxIcon,
    ListBulletIcon,
    ClockIcon,
    CalendarIcon,
    MoonIcon,
    UserIcon,
    UsersIcon,
} from '@heroicons/react/24/outline';
import { useStore } from '../../store/useStore';
import { loadInboxItemsToStore } from '../../utils/inboxService';
import { SidebarLinkId, sortByOrder } from '../../utils/sidebarLayout';
import { ROW_ACTIVE, ROW_CLASS, ROW_IDLE } from './SidebarSection';

interface SidebarNavProps {
    handleNavClick: (path: string, title: string, icon: JSX.Element) => void;
    location: Location;
    isDarkMode: boolean;
    openTaskModal: () => void;
    // Icons only, for the collapsed sidebar rail
    compact?: boolean;
}

const SidebarNav: React.FC<SidebarNavProps> = ({
    handleNavClick,
    location,
    compact = false,
}) => {
    const { t } = useTranslation();
    const store = useStore();
    const calendarEnabled = useStore(
        (state) => state.userSettingsStore.calendarEnabled
    );
    const hasCollaborators = useStore(
        (state) => state.userSettingsStore.hasCollaborators
    );
    const visibleSections = useStore(
        (state) => state.userSettingsStore.sidebarVisibleSections
    );

    const linkOrder = useStore(
        (state) => state.userSettingsStore.sidebarLinkOrder
    );

    const inboxItemsCount = store.inboxStore.pagination.total;

    useEffect(() => {
        loadInboxItemsToStore(false).catch(console.error);
    }, []);

    const allNavLinks = [
        {
            id: 'inbox',
            path: '/inbox',
            title: t('sidebar.inbox', 'Inbox'),
            icon: <InboxIcon className="h-[18px] w-[18px] shrink-0" />,
        },
        {
            id: 'today',
            path: '/today',
            title: t('sidebar.today', 'Today'),
            icon: <CalendarDaysIcon className="h-[18px] w-[18px] shrink-0" />,
            query: 'type=today',
        },
        {
            id: 'upcomingTasks',
            path: '/upcoming?status=active',
            title: t('sidebar.upcoming', 'Upcoming'),
            icon: <ClockIcon className="h-[18px] w-[18px] shrink-0" />,
        },
        {
            id: 'calendar',
            path: '/calendar',
            title: t('sidebar.calendar', 'Calendar'),
            icon: <CalendarIcon className="h-[18px] w-[18px] shrink-0" />,
        },
        {
            id: 'allTasks',
            path: '/tasks?status=active',
            title: t('sidebar.allTasks', 'All Tasks'),
            icon: <ListBulletIcon className="h-[18px] w-[18px] shrink-0" />,
            query: 'status=active',
        },
        {
            id: 'someday',
            path: '/someday',
            title: t('sidebar.someday', 'Someday'),
            icon: <MoonIcon className="h-[18px] w-[18px] shrink-0" />,
        },
        {
            id: 'assignedToMe',
            path: '/tasks?assigned_to=me&status=active',
            title: t('sidebar.assignedToMe', 'Assigned to Me'),
            icon: <UserIcon className="h-[18px] w-[18px] shrink-0" />,
            query: 'assigned_to=me',
        },
        {
            id: 'everyone',
            path: '/everyone',
            title: t('sidebar.everyone', 'Everyone'),
            icon: <UsersIcon className="h-[18px] w-[18px] shrink-0" />,
        },
        {
            id: 'roadmap',
            path: '/roadmap',
            title: t('sidebar.roadmap', 'Roadmap'),
            icon: (
                <Bars3BottomLeftIcon className="h-[18px] w-[18px] shrink-0" />
            ),
        },
    ];

    const navLinks = sortByOrder(
        allNavLinks.filter((link) => {
            if (link.id === 'calendar' && !calendarEnabled) return false;
            if (link.id === 'everyone' && !hasCollaborators) return false;
            return visibleSections[link.id as SidebarLinkId] !== false;
        }),
        linkOrder
    );

    const isActiveLink = (path: string, query?: string): boolean => {
        if (path === '/today') {
            return location.pathname.startsWith('/today');
        }
        if (
            path === '/inbox' ||
            path === '/calendar' ||
            path === '/everyone' ||
            path === '/someday' ||
            path === '/roadmap'
        ) {
            return location.pathname === path;
        }
        if (path.startsWith('/upcoming')) {
            return location.pathname === '/upcoming';
        }
        const isPathMatch = location.pathname === '/tasks';
        if (!isPathMatch) return false;
        const hasAssignedToMe = location.search.includes('assigned_to=me');
        // "Assigned to me" and "All Tasks" both live at /tasks; disambiguate on
        // the assigned_to marker so only one highlights.
        if (query === 'assigned_to=me') return hasAssignedToMe;
        if (query === 'status=active' && hasAssignedToMe) return false;
        const isQueryMatch = query
            ? location.search.includes(query)
            : location.search === '';
        return isQueryMatch;
    };

    return (
        <ul
            className={
                compact
                    ? 'flex flex-col items-center rounded-item bg-gray-100 dark:bg-white/5'
                    : 'flex flex-col'
            }
        >
            {navLinks.map((link) => {
                const active = isActiveLink(link.path, link.query);
                const count = link.path === '/inbox' ? inboxItemsCount : 0;
                return (
                    <li key={link.path} className="w-full">
                        <button
                            type="button"
                            onClick={() =>
                                handleNavClick(link.path, link.title, link.icon)
                            }
                            aria-current={active ? 'page' : undefined}
                            title={compact ? link.title : undefined}
                            aria-label={compact ? link.title : undefined}
                            data-testid={
                                compact
                                    ? `sidebar-rail-${link.id}`
                                    : `sidebar-nav-${link.path.replace(/^\//, '').replace(/\?.*$/, '')}`
                            }
                            className={`${ROW_CLASS} ${
                                compact
                                    ? 'w-[38px] justify-center'
                                    : 'w-full gap-[11px] px-[11px]'
                            } ${active ? ROW_ACTIVE : ROW_IDLE}`}
                        >
                            <span
                                className={
                                    active
                                        ? 'text-blue-600 dark:text-blue-400'
                                        : 'text-gray-500 dark:text-gray-400'
                                }
                            >
                                {link.icon}
                            </span>
                            {!compact && (
                                <span className="flex-1 truncate text-left">
                                    {link.title}
                                </span>
                            )}
                            {count > 0 &&
                                (compact ? (
                                    <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-blue-500" />
                                ) : (
                                    <span className="text-xs font-normal tabular-nums text-gray-400 dark:text-gray-500">
                                        {count > 99 ? '99+' : count}
                                    </span>
                                ))}
                        </button>
                    </li>
                );
            })}
        </ul>
    );
};

export default SidebarNav;
