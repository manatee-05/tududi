import React from 'react';
import { useTranslation } from 'react-i18next';
import {
    DndContext,
    DragEndEvent,
    KeyboardSensor,
    MouseSensor,
    TouchSensor,
    closestCenter,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import {
    SortableContext,
    arrayMove,
    horizontalListSortingStrategy,
    sortableKeyboardCoordinates,
    useSortable,
} from '@dnd-kit/sortable';
import {
    resetSortableCursor,
    sortableCursorHandlers,
} from '../Shared/sortableList';
import type { AreaTab } from '../../utils/areaTabs';

interface AreaTabButtonProps {
    tab: AreaTab;
    label: string;
    active: boolean;
    onSelect: (tab: AreaTab) => void;
}

const AreaTabButton: React.FC<AreaTabButtonProps> = ({
    tab,
    label,
    active,
    onSelect,
}) => {
    const { t } = useTranslation();
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: tab });

    return (
        <button
            ref={setNodeRef}
            type="button"
            {...attributes}
            {...listeners}
            aria-pressed={active}
            aria-roledescription={t('sortable.tab', 'sortable tab')}
            title={t(
                'areas.moveTabHint',
                'Drag to move, or press Space and use the arrow keys'
            )}
            data-testid={`area-tab-${tab}`}
            onClick={() => onSelect(tab)}
            // Tabs only slide sideways and keep their own width
            style={{
                transform: transform
                    ? `translate3d(${transform.x}px, 0, 0)`
                    : undefined,
                transition,
                WebkitTouchCallout: 'none',
            }}
            className={`relative flex items-center self-stretch py-2.5 text-sm font-medium select-none ${
                isDragging ? 'z-10 cursor-grabbing opacity-70' : ''
            } ${
                active
                    ? 'text-gray-900 dark:text-gray-100 after:absolute after:bottom-0 after:left-px after:right-px after:h-0.5 after:rounded-full after:bg-gray-900 dark:after:bg-gray-100'
                    : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
            }`}
        >
            {label}
        </button>
    );
};

interface AreaTabsProps {
    order: AreaTab[];
    labels: Record<AreaTab, string>;
    activeTab: AreaTab;
    onSelect: (tab: AreaTab) => void;
    onReorder: (order: AreaTab[]) => void;
}

const AreaTabs: React.FC<AreaTabsProps> = ({
    order,
    labels,
    activeTab,
    onSelect,
    onReorder,
}) => {
    // Space picks a tab up. Enter is left out of the start keys because it
    // opens the tab.
    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, {
            activationConstraint: { delay: 250, tolerance: 5 },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
            keyboardCodes: {
                start: ['Space'],
                cancel: ['Escape'],
                end: ['Space', 'Enter', 'Tab'],
            },
        })
    );

    const handleDragEnd = ({ active, over }: DragEndEvent) => {
        resetSortableCursor();
        if (!over || active.id === over.id) return;
        onReorder(
            arrayMove(
                order,
                order.indexOf(active.id as AreaTab),
                order.indexOf(over.id as AreaTab)
            )
        );
    };

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            {...sortableCursorHandlers}
            onDragEnd={handleDragEnd}
        >
            <SortableContext
                items={order}
                strategy={horizontalListSortingStrategy}
            >
                <div className="flex items-center gap-4 sm:gap-6 self-stretch pl-2 sm:pl-3">
                    {order.map((tab) => (
                        <AreaTabButton
                            key={tab}
                            tab={tab}
                            label={labels[tab]}
                            active={activeTab === tab}
                            onSelect={onSelect}
                        />
                    ))}
                </div>
            </SortableContext>
        </DndContext>
    );
};

export default AreaTabs;
