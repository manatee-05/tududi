import React, { useState, useEffect } from 'react';
import { useToast } from '../Shared/ToastContext';
import { Location } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QueueListIcon } from '@heroicons/react/24/outline';
import { StarIcon as StarIconSolid } from '@heroicons/react/24/solid';
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    DragEndEvent,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { getApiPath } from '../../config/paths';
import { getCsrfToken } from '../../utils/csrfService';
import { useSidebarSectionExpanded } from '../../hooks/useSidebarSectionExpanded';
import SidebarSection, {
    ROW_ACTIVE,
    ROW_CLASS,
    ROW_IDLE,
    SidebarList,
} from './SidebarSection';

interface View {
    id: number;
    uid: string;
    name: string;
    is_pinned: boolean;
}

interface SidebarViewsProps {
    handleNavClick: (path: string, title: string, icon: JSX.Element) => void;
    location: Location;
    isDarkMode: boolean;
}

interface SortableViewItemProps {
    view: View;
    isActive: boolean;
    onNavigate: () => void;
    onTogglePin: (e: React.MouseEvent) => void;
}

const SortableViewItem: React.FC<SortableViewItemProps> = ({
    view,
    isActive,
    onNavigate,
    onTogglePin,
}) => {
    const { t } = useTranslation();
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: view.uid });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
    };

    const handleClick = (e: React.MouseEvent) => {
        // Don't navigate if clicking the star button
        if ((e.target as HTMLElement).closest('button')) {
            return;
        }
        onNavigate();
    };

    return (
        <li
            ref={setNodeRef}
            style={style}
            className={`group ${ROW_CLASS} justify-between pl-10 pr-2 cursor-pointer ${
                isActive ? ROW_ACTIVE : ROW_IDLE
            } ${isDragging ? 'opacity-50' : ''}`}
            aria-current={isActive ? 'page' : undefined}
            onClick={handleClick}
            {...listeners}
            {...attributes}
        >
            <span className="truncate min-w-0">{view.name}</span>
            <button
                onClick={onTogglePin}
                className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100 transition-opacity text-yellow-500 hover:text-yellow-600 dark:hover:text-yellow-400 focus:outline-none flex-shrink-0"
                aria-label={t('sidebar.unpinView')}
                title={t('sidebar.unpinView')}
            >
                <StarIconSolid className="h-4 w-4" />
            </button>
        </li>
    );
};

const SidebarViews: React.FC<SidebarViewsProps> = ({
    handleNavClick,
    location,
}) => {
    const { t } = useTranslation();
    const { showErrorToast, showUndoToast } = useToast();
    const [isExpanded, setIsExpanded] = useSidebarSectionExpanded('views');
    const [pinnedViews, setPinnedViews] = useState<View[]>([]);
    const [sidebarSettings, setSidebarSettings] = useState<{
        pinnedViewsOrder: string[];
    }>({ pinnedViewsOrder: [] });

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                delay: 250, // 250ms press before drag activates
                tolerance: 5, // 5px movement tolerance during delay
            },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    useEffect(() => {
        fetchUserSettings();
        fetchPinnedViews();

        // Listen for view updates
        const handleViewUpdate = () => {
            fetchPinnedViews();
        };

        window.addEventListener('viewUpdated', handleViewUpdate);
        return () => {
            window.removeEventListener('viewUpdated', handleViewUpdate);
        };
    }, []);

    const fetchUserSettings = async () => {
        try {
            const response = await fetch(getApiPath('profile'), {
                credentials: 'include',
            });
            if (response.ok) {
                const profile = await response.json();
                if (profile.sidebar_settings) {
                    // Parse if it is a string (older rows stored JSON as text)
                    const settings =
                        typeof profile.sidebar_settings === 'string'
                            ? JSON.parse(profile.sidebar_settings)
                            : profile.sidebar_settings;
                    setSidebarSettings({
                        pinnedViewsOrder: Array.isArray(
                            settings?.pinnedViewsOrder
                        )
                            ? settings.pinnedViewsOrder
                            : [],
                    });
                }
            }
        } catch (error) {
            console.error('Error fetching user settings:', error);
        }
    };

    const fetchPinnedViews = async () => {
        try {
            const response = await fetch(getApiPath('views/pinned'), {
                credentials: 'include',
            });
            if (response.ok) {
                const views = await response.json();
                setPinnedViews(views);
            }
        } catch (error) {
            console.error('Error fetching pinned views:', error);
        }
    };

    const togglePin = (view: View, e: React.MouseEvent) => {
        e.stopPropagation();
        void setPinned(view, !view.is_pinned);
    };

    const setPinned = async (view: View, pinned: boolean) => {
        try {
            const response = await fetch(getApiPath(`views/${view.uid}`), {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'x-csrf-token': await getCsrfToken(),
                },
                credentials: 'include',
                body: JSON.stringify({
                    is_pinned: pinned,
                }),
            });

            if (!response.ok) throw new Error('Could not save the pin');
            fetchPinnedViews();
            if (!pinned) {
                showUndoToast(
                    t('sidebar.unpinned', '"{{name}}" unpinned', {
                        name: view.name,
                    }),
                    () => void setPinned(view, true)
                );
            }
        } catch (error) {
            console.error('Error toggling pin:', error);
            showErrorToast(
                t(
                    'errors.changeNotSaved',
                    "Couldn't save your change. Try again."
                ),
                error
            );
        }
    };

    const handleDragEnd = async (event: DragEndEvent) => {
        const { active, over } = event;

        if (over && active.id !== over.id) {
            const oldIndex = orderedViews.findIndex((v) => v.uid === active.id);
            const newIndex = orderedViews.findIndex((v) => v.uid === over.id);

            const newOrder = arrayMove(orderedViews, oldIndex, newIndex);
            const newOrderUids = newOrder.map((v) => v.uid);

            // Optimistically update UI
            setSidebarSettings({ pinnedViewsOrder: newOrderUids });

            // Save to backend
            try {
                await fetch(getApiPath('profile/sidebar-settings'), {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-csrf-token': await getCsrfToken(),
                    },
                    credentials: 'include',
                    body: JSON.stringify({
                        pinnedViewsOrder: newOrderUids,
                    }),
                });
            } catch (error) {
                console.error('Error saving view order:', error);
                // Revert on error
                fetchUserSettings();
                showErrorToast(
                    t(
                        'errors.changeNotSaved',
                        "Couldn't save your change. Try again."
                    ),
                    error
                );
            }
        }
    };

    // Sort views based on saved order
    const orderedViews = React.useMemo(() => {
        if (!sidebarSettings.pinnedViewsOrder.length) {
            return pinnedViews;
        }

        const orderMap = new Map(
            sidebarSettings.pinnedViewsOrder.map((uid, index) => [uid, index])
        );

        return [...pinnedViews].sort((a, b) => {
            const indexA = orderMap.get(a.uid);
            const indexB = orderMap.get(b.uid);

            // If both have saved order, use that
            if (indexA !== undefined && indexB !== undefined) {
                return indexA - indexB;
            }
            // If only one has saved order, it comes first
            if (indexA !== undefined) return -1;
            if (indexB !== undefined) return 1;
            // Otherwise maintain original order
            return 0;
        });
    }, [pinnedViews, sidebarSettings.pinnedViewsOrder]);

    const isActiveView = (path: string) => {
        return location.pathname === path;
    };

    return (
        <SidebarSection
            label={t('sidebar.views')}
            Icon={QueueListIcon}
            active={isActiveView('/views')}
            onOpen={() =>
                handleNavClick(
                    '/views',
                    t('sidebar.views'),
                    <QueueListIcon className="h-5 w-5 mr-2" />
                )
            }
            canExpand={orderedViews.length > 0}
            expanded={isExpanded}
            onToggle={() => setIsExpanded((v) => !v)}
        >
            <SidebarList>
                <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                >
                    <SortableContext
                        items={orderedViews.map((v) => v.uid)}
                        strategy={verticalListSortingStrategy}
                    >
                        {orderedViews.map((view) => (
                            <SortableViewItem
                                key={view.uid}
                                view={view}
                                isActive={isActiveView(`/views/${view.uid}`)}
                                onNavigate={() =>
                                    handleNavClick(
                                        `/views/${view.uid}`,
                                        view.name,
                                        <QueueListIcon className="h-5 w-5 mr-2" />
                                    )
                                }
                                onTogglePin={(e) => togglePin(view, e)}
                            />
                        ))}
                    </SortableContext>
                </DndContext>
            </SidebarList>
        </SidebarSection>
    );
};

export default SidebarViews;
