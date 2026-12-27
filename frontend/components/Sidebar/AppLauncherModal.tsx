import React, { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Bars3BottomLeftIcon,
    BookOpenIcon,
    CalendarDaysIcon,
    CalendarIcon,
    ChartBarIcon,
    ClockIcon,
    FireIcon,
    FlagIcon,
    FolderIcon,
    InboxIcon,
    ClipboardDocumentCheckIcon,
    LightBulbIcon,
    ListBulletIcon,
    MoonIcon,
    QueueListIcon,
    RectangleGroupIcon,
    RectangleStackIcon,
    ShieldCheckIcon,
    Squares2X2Icon,
    TagIcon,
    UserGroupIcon,
    UserIcon,
    UsersIcon,
    ViewColumnsIcon,
} from '@heroicons/react/24/outline';
import Dialog from '../Shared/Dialog';
import { useStore } from '../../store/useStore';

interface AppLauncherModalProps {
    isOpen: boolean;
    isAdmin?: boolean;
    onClose: () => void;
    onSelect: (path: string, title: string) => void;
}

interface LauncherEntry {
    id: string;
    path: string;
    title: string;
    Icon: React.ComponentType<{ className?: string }>;
    group: 'links' | 'sections' | 'bottom';
    orderKey: string;
}

const AppLauncherModal: React.FC<AppLauncherModalProps> = ({
    isOpen,
    isAdmin = false,
    onClose,
    onSelect,
}) => {
    const { t } = useTranslation();
    const firstTileRef = useRef<HTMLButtonElement>(null);
    const calendarEnabled = useStore(
        (state) => state.userSettingsStore.calendarEnabled
    );
    const habitsEnabled = useStore(
        (state) => state.userSettingsStore.habitsEnabled
    );
    const eisenhowerEnabled = useStore(
        (state) => state.userSettingsStore.eisenhowerEnabled
    );
    const kanbanEnabled = useStore(
        (state) => state.userSettingsStore.kanbanEnabled
    );
    const templatesEnabled = useStore(
        (state) => state.userSettingsStore.templatesEnabled
    );
    const hasCollaborators = useStore(
        (state) => state.userSettingsStore.hasCollaborators
    );

    const linkOrder = useStore(
        (state) => state.userSettingsStore.sidebarLinkOrder
    );
    const sectionOrder = useStore(
        (state) => state.userSettingsStore.sidebarSectionOrder
    );

    const groups = useMemo(() => {
        const all: Array<LauncherEntry | false> = [
            {
                id: 'inbox',
                group: 'links',
                orderKey: 'inbox',
                path: '/inbox',
                title: t('sidebar.inbox', 'Inbox'),
                Icon: InboxIcon,
            },
            {
                id: 'today',
                group: 'links',
                orderKey: 'today',
                path: '/today',
                title: t('sidebar.today', 'Today'),
                Icon: CalendarDaysIcon,
            },
            {
                id: 'upcoming',
                group: 'links',
                orderKey: 'upcomingTasks',
                path: '/upcoming?status=active',
                title: t('sidebar.upcoming', 'Upcoming'),
                Icon: ClockIcon,
            },
            calendarEnabled && {
                id: 'calendar',
                group: 'links',
                orderKey: 'calendar',
                path: '/calendar',
                title: t('sidebar.calendar', 'Calendar'),
                Icon: CalendarIcon,
            },
            {
                id: 'tasks',
                group: 'links',
                orderKey: 'allTasks',
                path: '/tasks?status=active',
                title: t('sidebar.allTasks', 'All Tasks'),
                Icon: ListBulletIcon,
            },
            {
                id: 'someday',
                group: 'links',
                orderKey: 'someday',
                path: '/someday',
                title: t('sidebar.someday', 'Someday'),
                Icon: MoonIcon,
            },
            {
                id: 'assigned-to-me',
                group: 'links',
                orderKey: 'assignedToMe',
                path: '/tasks?assigned_to=me&status=active',
                title: t('sidebar.assignedToMe', 'Assigned to Me'),
                Icon: UserIcon,
            },
            hasCollaborators && {
                id: 'everyone',
                group: 'links',
                orderKey: 'everyone',
                path: '/everyone',
                title: t('sidebar.everyone', 'Everyone'),
                Icon: UsersIcon,
            },
            {
                id: 'roadmap',
                group: 'links',
                orderKey: 'roadmap',
                path: '/roadmap',
                title: t('sidebar.roadmap', 'Roadmap'),
                Icon: Bars3BottomLeftIcon,
            },
            {
                id: 'projects',
                group: 'sections',
                orderKey: 'projects',
                path: '/projects',
                title: t('sidebar.projects', 'Projects'),
                Icon: FolderIcon,
            },
            {
                id: 'areas',
                group: 'sections',
                orderKey: 'areas',
                path: '/areas',
                title: t('sidebar.areas', 'Areas'),
                Icon: Squares2X2Icon,
            },
            {
                id: 'goals',
                group: 'sections',
                orderKey: 'goals',
                path: '/goals',
                title: t('sidebar.goals', 'Goals'),
                Icon: FlagIcon,
            },
            {
                id: 'notes',
                group: 'sections',
                orderKey: 'notes',
                path: '/notes',
                title: t('sidebar.notes', 'Notes'),
                Icon: BookOpenIcon,
            },
            {
                id: 'tags',
                group: 'sections',
                orderKey: 'tags',
                path: '/tags',
                title: t('sidebar.tags', 'Tags'),
                Icon: TagIcon,
            },
            {
                id: 'people',
                group: 'sections',
                orderKey: 'people',
                path: '/people',
                title: t('sidebar.people', 'People'),
                Icon: UserGroupIcon,
            },
            habitsEnabled && {
                id: 'habits',
                group: 'sections',
                orderKey: 'habits',
                path: '/habits',
                title: t('sidebar.habits', 'Habits'),
                Icon: FireIcon,
            },
            {
                id: 'views',
                group: 'sections',
                orderKey: 'views',
                path: '/views',
                title: t('sidebar.views', 'Views'),
                Icon: QueueListIcon,
            },
            eisenhowerEnabled && {
                id: 'eisenhower',
                group: 'sections',
                orderKey: 'boards',
                path: '/boards/eisenhower',
                title: t('sidebar.eisenhower', 'Eisenhower Matrix'),
                Icon: RectangleGroupIcon,
            },
            kanbanEnabled && {
                id: 'kanban',
                group: 'sections',
                orderKey: 'boards',
                path: '/boards/kanban',
                title: t('sidebar.kanban', 'Kanban Board'),
                Icon: ViewColumnsIcon,
            },
            {
                id: 'weeklyReview',
                group: 'sections',
                orderKey: 'insights',
                path: '/insights/weekly-review',
                title: t('weeklyReview.title', 'Weekly Review'),
                Icon: ClipboardDocumentCheckIcon,
            },
            {
                id: 'productivity',
                group: 'sections',
                orderKey: 'insights',
                path: '/insights/productivity',
                title: t(
                    'sidebar.productivityAssistant',
                    'Productivity Assistant'
                ),
                Icon: LightBulbIcon,
            },
            {
                id: 'reports',
                group: 'sections',
                orderKey: 'insights',
                path: '/insights/reports',
                title: t('sidebar.reports', 'Reports'),
                Icon: ChartBarIcon,
            },
            templatesEnabled && {
                id: 'templates',
                group: 'bottom',
                orderKey: 'templates',
                path: '/templates',
                title: t('navigation.templates', 'Templates'),
                Icon: RectangleStackIcon,
            },
            isAdmin && {
                id: 'access',
                group: 'bottom',
                orderKey: 'access',
                path: '/admin',
                title: t('adminArea.title', 'Administration'),
                Icon: ShieldCheckIcon,
            },
        ];
        const entries = all.filter(
            (entry): entry is LauncherEntry => entry !== false
        );
        const inOrder = (group: LauncherEntry['group'], order: string[]) =>
            entries
                .filter((entry) => entry.group === group)
                .sort(
                    (a, b) =>
                        order.indexOf(a.orderKey) - order.indexOf(b.orderKey)
                );
        return [
            inOrder('links', linkOrder),
            inOrder('sections', sectionOrder),
            entries.filter((entry) => entry.group === 'bottom'),
        ].filter((group) => group.length > 0);
    }, [
        t,
        calendarEnabled,
        habitsEnabled,
        eisenhowerEnabled,
        kanbanEnabled,
        templatesEnabled,
        hasCollaborators,
        isAdmin,
        linkOrder,
        sectionOrder,
    ]);

    if (!isOpen) return null;

    return (
        <Dialog
            title={t('sidebar.allEntities', 'All Pages')}
            onClose={onClose}
            size="lg"
            showClose
            initialFocusRef={firstTileRef}
            backdropTestId="app-launcher-backdrop"
        >
            <div className="flex flex-col gap-4">
                {groups.map((group, groupIndex) => (
                    <ul
                        key={group[0].group}
                        data-testid={`app-launcher-group-${group[0].group}`}
                        className="grid grid-cols-2 gap-1 sm:grid-cols-3"
                    >
                        {group.map(({ id, path, title, Icon }, index) => (
                            <li key={id}>
                                <button
                                    type="button"
                                    ref={
                                        groupIndex === 0 && index === 0
                                            ? firstTileRef
                                            : undefined
                                    }
                                    onClick={() => onSelect(path, title)}
                                    data-testid={`app-launcher-${id}`}
                                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-gray-800 transition-colors hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 dark:text-gray-200 dark:hover:bg-gray-700"
                                >
                                    <Icon className="h-5 w-5 flex-shrink-0 text-gray-500 dark:text-gray-400" />
                                    <span className="min-w-0 truncate">
                                        {title}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                ))}
            </div>
        </Dialog>
    );
};

export default AppLauncherModal;
