import React from 'react';
import { format, isToday } from 'date-fns';
import { formatDate } from '../../utils/dateUtils';
import { useTranslation } from 'react-i18next';
import {
    CalendarEvent,
    dropMinute,
    eventLook,
    isAllDay,
    isDraggable,
    isOnDay,
    isResizable,
    overlapColumns,
    useScrollToDayStart,
} from './calendarLayout';
import CalendarItemLabel, { itemTooltip } from './CalendarItemLabel';
import ResizeHandle from './ResizeHandle';
import { formatHour } from '../../utils/timeFormat';

interface CalendarDayViewProps {
    currentDate: Date;
    events: CalendarEvent[];
    onEventClick?: (event: CalendarEvent) => void;
    onComplete?: (event: CalendarEvent) => void;
    onTimeSlotClick?: (date: Date, hour: number) => void;
    onEventDrop?: (
        eventId: string,
        newDate: Date,
        newHour: number | null,
        newMinute?: number
    ) => void;
    onEventResize?: (eventId: string, minutes: number) => void;
}

const HOUR_HEIGHT = 48;

const CalendarDayView: React.FC<CalendarDayViewProps> = ({
    currentDate,
    events,
    onEventClick,
    onComplete,
    onTimeSlotClick,
    onEventDrop,
    onEventResize,
}) => {
    const { t, i18n } = useTranslation();
    const gridRef = React.useRef<HTMLDivElement>(null);
    useScrollToDayStart(gridRef, HOUR_HEIGHT);
    const hours = Array.from({ length: 24 }, (_, i) => i);
    const [draggedEventId, setDraggedEventId] = React.useState<string | null>(
        null
    );
    const [stretch, setStretch] = React.useState({ id: '', minutes: 0 });
    const grabbedAt = React.useRef(0);

    const onThisDay = events.filter((event) => isOnDay(event, currentDate));
    const allDayEvents = onThisDay.filter(isAllDay);
    const dayEvents = onThisDay.filter((event) => !isAllDay(event));
    const columns = overlapColumns(dayEvents);

    const layoutEvent = (event: CalendarEvent) => {
        const { index, count } = columns.get(event.id) ?? {
            index: 0,
            count: 1,
        };
        const startMinutes =
            event.start.getHours() * 60 + event.start.getMinutes();
        const endMinutes = !isOnDay({ ...event, start: event.end }, event.start)
            ? 24 * 60
            : event.end.getHours() * 60 + event.end.getMinutes();
        return {
            top: (startMinutes / 60) * HOUR_HEIGHT,
            height: Math.max(
                ((endMinutes -
                    startMinutes +
                    (stretch.id === event.id ? stretch.minutes : 0)) /
                    60) *
                    HOUR_HEIGHT,
                24
            ),
            left: `calc(0.5rem + ${(100 / count) * index}%)`,
            width: `calc(${100 / count}% - ${count > index + 1 ? 0.5 : 1}rem)`,
        };
    };

    const handleDragStart = (event: CalendarEvent, e: React.DragEvent) => {
        e.stopPropagation();
        setDraggedEventId(event.id);
        grabbedAt.current = isAllDay(event)
            ? 0
            : (e.clientY || 0) - e.currentTarget.getBoundingClientRect().top;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', event.id);
    };

    const handleDragEnd = () => {
        setDraggedEventId(null);
        grabbedAt.current = 0;
    };

    const handleDrop = (hour: number | null, e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const eventId = e.dataTransfer.getData('text/plain');
        if (eventId && onEventDrop) {
            if (hour === null) {
                onEventDrop(eventId, currentDate, null);
            } else {
                const minute = dropMinute(
                    e,
                    hour,
                    HOUR_HEIGHT,
                    grabbedAt.current
                );
                onEventDrop(
                    eventId,
                    currentDate,
                    Math.floor(minute / 60),
                    minute % 60
                );
            }
        }
        handleDragEnd();
    };

    const todayClass = isToday(currentDate);

    return (
        <div className="h-full bg-white dark:bg-gray-700 rounded-xl shadow-sm overflow-hidden flex flex-col border border-gray-200 dark:border-gray-600">
            {/* Day header */}
            <div
                className={`p-5 border-b border-gray-200 dark:border-gray-600 text-center ${todayClass ? 'bg-blue-50 dark:bg-blue-900/15' : 'bg-gray-50 dark:bg-gray-800'}`}
            >
                <div
                    className={`text-xs font-semibold mb-2 ${
                        todayClass
                            ? 'text-blue-500 dark:text-blue-400'
                            : 'text-gray-400 dark:text-gray-500'
                    }`}
                >
                    {formatDate(currentDate, 'weekdayFull')}
                </div>
                <div>
                    {todayClass ? (
                        <span className="inline-flex items-center justify-center w-12 h-12 bg-blue-500 text-white text-xl font-semibold rounded-full">
                            {format(currentDate, 'd')}
                        </span>
                    ) : (
                        <span className="text-4xl font-normal text-gray-700 dark:text-gray-300">
                            {format(currentDate, 'd')}
                        </span>
                    )}
                </div>
                <div className="text-sm text-gray-400 dark:text-gray-500 mt-1">
                    {formatDate(currentDate, 'monthYear')}
                </div>
            </div>

            {/* All-day events */}
            {allDayEvents.length > 0 && (
                <div
                    onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                    }}
                    onDrop={(e) => handleDrop(null, e)}
                    className="px-4 py-2 border-b border-gray-100 dark:border-gray-600 bg-gray-50 dark:bg-gray-800"
                >
                    <div className="text-xs font-semibold text-gray-400 dark:text-gray-500 mb-2">
                        {t('dailyPlan.allDay', 'All day')}
                    </div>
                    <div className="space-y-1">
                        {allDayEvents.map((event) => (
                            <div
                                key={event.id}
                                draggable={isDraggable(event)}
                                onDragStart={(e) => handleDragStart(event, e)}
                                onDragEnd={handleDragEnd}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onEventClick?.(event);
                                }}
                                className={`text-xs px-2.5 py-1.5 rounded-lg ${eventLook(event).className} cursor-pointer hover:opacity-90 transition-opacity font-medium`}
                                style={{
                                    backgroundColor: eventLook(event).color,
                                }}
                                title={itemTooltip(event, t, i18n?.language)}
                            >
                                <CalendarItemLabel
                                    event={event}
                                    onComplete={onComplete}
                                />
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Time slots */}
            <div ref={gridRef} className="flex-1 overflow-y-auto">
                <div className="relative">
                    {hours.map((hour) => (
                        <div
                            key={hour}
                            className="flex h-[48px] border-b border-gray-100 dark:border-gray-600"
                        >
                            <div className="w-20 py-3 px-2 text-xs font-medium text-gray-400 dark:text-gray-500 text-center border-r border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-800 shrink-0">
                                {formatHour(hour)}
                            </div>
                            <div
                                onClick={() =>
                                    onTimeSlotClick?.(currentDate, hour)
                                }
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                }}
                                onDrop={(e) => handleDrop(hour, e)}
                                className="flex-1 cursor-pointer hover:bg-blue-50/30 dark:hover:bg-blue-900/10 relative transition-colors"
                            />
                        </div>
                    ))}
                    <div className="absolute inset-y-0 left-20 right-0 pointer-events-none">
                        {dayEvents.map((event) => {
                            const layout = layoutEvent(event);
                            return (
                                <div
                                    key={event.id}
                                    draggable={isDraggable(event)}
                                    onDragStart={(e) =>
                                        handleDragStart(event, e)
                                    }
                                    onDragEnd={handleDragEnd}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onEventClick?.(event);
                                    }}
                                    className={`absolute text-xs px-2.5 ${layout.height < 44 ? 'py-0.5' : 'py-1.5'} rounded-lg ${eventLook(event).className} z-10 font-medium overflow-hidden cursor-pointer hover:opacity-90 transition-opacity pointer-events-auto ${
                                        isDraggable(event) ? 'cursor-move' : ''
                                    } ${draggedEventId === event.id ? 'opacity-40' : ''}`}
                                    style={{
                                        backgroundColor: eventLook(event).color,
                                        top: layout.top,
                                        height: layout.height,
                                        left: layout.left,
                                        width: layout.width,
                                    }}
                                    title={itemTooltip(
                                        event,
                                        t,
                                        i18n?.language
                                    )}
                                >
                                    <CalendarItemLabel
                                        event={event}
                                        onComplete={onComplete}
                                        height={layout.height}
                                        showTime
                                        wide
                                    />
                                    {onEventResize && isResizable(event) && (
                                        <ResizeHandle
                                            hourHeight={HOUR_HEIGHT}
                                            onPreview={(minutes) =>
                                                setStretch({
                                                    id: event.id,
                                                    minutes,
                                                })
                                            }
                                            onResize={(minutes) =>
                                                onEventResize(event.id, minutes)
                                            }
                                        />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CalendarDayView;
