import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
    format,
    startOfWeek,
    endOfWeek,
    eachDayOfInterval,
    isToday,
} from 'date-fns';
import { formatDate } from '../../utils/dateUtils';
import {
    getFirstDayOfWeek,
    getLocaleFirstDayOfWeek,
} from '../../utils/profileService';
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

interface CalendarWeekViewProps {
    currentDate: Date;
    events: CalendarEvent[];
    onDateClick?: (date: Date) => void;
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

const WEEK_HOUR_HEIGHT = 72;

const CalendarWeekView: React.FC<CalendarWeekViewProps> = ({
    currentDate,
    events,
    onEventClick,
    onComplete,
    onTimeSlotClick,
    onEventDrop,
    onEventResize,
}) => {
    const { t, i18n } = useTranslation();
    const gridRef = useRef<HTMLDivElement>(null);
    useScrollToDayStart(gridRef, WEEK_HOUR_HEIGHT);
    const [firstDayOfWeek, setFirstDayOfWeek] = useState(1);
    const [draggedEventId, setDraggedEventId] = useState<string | null>(null);
    const [stretch, setStretch] = useState({ id: '', minutes: 0 });
    const grabbedAt = useRef(0);

    useEffect(() => {
        const loadFirstDayOfWeek = async () => {
            try {
                setFirstDayOfWeek(await getFirstDayOfWeek());
            } catch {
                setFirstDayOfWeek(getLocaleFirstDayOfWeek(navigator.language));
            }
        };
        loadFirstDayOfWeek();
    }, []);

    const weekStart = startOfWeek(currentDate, {
        weekStartsOn: firstDayOfWeek as 0 | 1 | 2 | 3 | 4 | 5 | 6,
    });
    const weekEnd = endOfWeek(currentDate, {
        weekStartsOn: firstDayOfWeek as 0 | 1 | 2 | 3 | 4 | 5 | 6,
    });
    const weekDays = eachDayOfInterval({ start: weekStart, end: weekEnd });
    const hours = Array.from({ length: 24 }, (_, i) => i);

    const allDayEvents = events.filter(isAllDay);
    const timedEvents = events.filter((event) => !isAllDay(event));
    const columnsByDay = weekDays.map((day) =>
        overlapColumns(timedEvents.filter((event) => isOnDay(event, day)))
    );
    const showAllDayRow = weekDays.some((day) =>
        allDayEvents.some((event) => isOnDay(event, day))
    );

    const getEventsForTimeSlot = (day: Date, hour: number) =>
        timedEvents.filter(
            (event) => isOnDay(event, day) && event.start.getHours() === hour
        );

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

    const handleDrop = (day: Date, hour: number | null, e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const eventId = e.dataTransfer.getData('text/plain');
        if (eventId && onEventDrop) {
            if (hour === null) {
                onEventDrop(eventId, day, null);
            } else {
                const minute = dropMinute(
                    e,
                    hour,
                    WEEK_HOUR_HEIGHT,
                    grabbedAt.current
                );
                onEventDrop(eventId, day, Math.floor(minute / 60), minute % 60);
            }
        }
        handleDragEnd();
    };

    return (
        <div className="h-full bg-white dark:bg-gray-700 rounded-xl shadow-sm overflow-hidden flex flex-col border border-gray-200 dark:border-gray-600">
            {/* Day headers */}
            <div className="grid grid-cols-8 border-b border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-800 sticky top-0 z-10">
                <div className="p-3 text-center text-xs font-semibold text-gray-400 dark:text-gray-500 border-r border-gray-200 dark:border-gray-600">
                    {/* time col */}
                </div>
                {weekDays.map((day) => (
                    <div
                        key={day.toString()}
                        className={`p-3 text-center border-l border-gray-200 dark:border-gray-600 ${
                            isToday(day) ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                        }`}
                    >
                        <div
                            className={`text-xs font-semibold mb-1 ${
                                isToday(day)
                                    ? 'text-blue-500 dark:text-blue-400'
                                    : 'text-gray-400 dark:text-gray-500'
                            }`}
                        >
                            {formatDate(day, 'weekdayName')}
                        </div>
                        <div>
                            {isToday(day) ? (
                                <span className="inline-flex items-center justify-center w-7 h-7 bg-blue-500 text-white text-sm font-semibold rounded-full">
                                    {format(day, 'd')}
                                </span>
                            ) : (
                                <span className="text-sm font-medium text-gray-600 dark:text-gray-300">
                                    {format(day, 'd')}
                                </span>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            {/* All-day events */}
            {showAllDayRow && (
                <div className="grid grid-cols-8 shrink-0 max-h-40 overflow-y-auto border-b border-gray-200 dark:border-gray-600">
                    <div className="py-2 px-2 text-xs font-medium text-gray-500 dark:text-gray-400 text-center border-r border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-800">
                        {t('dailyPlan.allDay', 'All day')}
                    </div>
                    {weekDays.map((day) => (
                        <div
                            key={day.toString()}
                            data-testid={`all-day-${format(day, 'yyyy-MM-dd')}`}
                            onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                            }}
                            onDrop={(e) => handleDrop(day, null, e)}
                            className="min-w-0 p-1 space-y-1 border-l border-gray-100 dark:border-gray-600"
                        >
                            {allDayEvents
                                .filter((event) => isOnDay(event, day))
                                .map((event) => (
                                    <div
                                        key={event.id}
                                        draggable={isDraggable(event)}
                                        onDragStart={(e) =>
                                            handleDragStart(event, e)
                                        }
                                        onDragEnd={handleDragEnd}
                                        onClick={() => onEventClick?.(event)}
                                        className={`text-xs px-2 py-1 rounded font-medium ${eventLook(event).className} truncate hover:opacity-90 transition-opacity ${
                                            isDraggable(event)
                                                ? 'cursor-move'
                                                : 'cursor-pointer'
                                        } ${draggedEventId === event.id ? 'opacity-40' : ''}`}
                                        style={{
                                            backgroundColor:
                                                eventLook(event).color,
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
                                        />
                                    </div>
                                ))}
                        </div>
                    ))}
                </div>
            )}

            {/* Time slots */}
            <div ref={gridRef} className="flex-1 overflow-y-auto">
                {hours.map((hour) => (
                    <div
                        key={hour}
                        className="grid grid-cols-8 h-[72px] border-b border-gray-100 dark:border-gray-600"
                    >
                        <div className="py-3 px-2 text-xs font-medium text-gray-400 dark:text-gray-500 text-center border-r border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-800">
                            {formatHour(hour)}
                        </div>
                        {weekDays.map((day, dayIndex) => {
                            const timeSlotEvents = getEventsForTimeSlot(
                                day,
                                hour
                            );

                            return (
                                <div
                                    key={`${day.toString()}-${hour}`}
                                    onClick={() => onTimeSlotClick?.(day, hour)}
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                        e.dataTransfer.dropEffect = 'move';
                                    }}
                                    onDrop={(e) => handleDrop(day, hour, e)}
                                    className={`p-1.5 border-l border-gray-100 dark:border-gray-600 cursor-pointer transition-colors hover:bg-blue-50/30 dark:hover:bg-blue-900/10 relative ${
                                        isToday(day)
                                            ? 'bg-blue-50/10 dark:bg-blue-900/5'
                                            : ''
                                    }`}
                                >
                                    {timeSlotEvents.map((event) => {
                                        const { index, count } = columnsByDay[
                                            dayIndex
                                        ].get(event.id) ?? {
                                            index: 0,
                                            count: 1,
                                        };
                                        const stretched =
                                            stretch.id === event.id
                                                ? stretch.minutes
                                                : 0;
                                        const height = Math.max(
                                            ((event.end.getTime() -
                                                event.start.getTime()) /
                                                (1000 * 60 * 60) +
                                                stretched / 60) *
                                                WEEK_HOUR_HEIGHT -
                                                8,
                                            24
                                        );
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
                                                className={`text-xs px-2 ${height < 44 ? 'py-0.5' : 'py-1.5'} rounded-lg ${eventLook(event).className} absolute z-10 font-medium overflow-hidden cursor-pointer hover:opacity-90 transition-opacity ${
                                                    isDraggable(event)
                                                        ? 'cursor-move'
                                                        : ''
                                                } ${draggedEventId === event.id ? 'opacity-40' : ''}`}
                                                style={{
                                                    backgroundColor:
                                                        eventLook(event).color,
                                                    left: `${(100 / count) * index}%`,
                                                    width: `${count > 1 ? 100 / count - 1 : 100}%`,
                                                    top: `calc(0.25rem + ${(event.start.getMinutes() / 60) * WEEK_HOUR_HEIGHT}px)`,
                                                    height,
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
                                                    height={height}
                                                />
                                                {onEventResize &&
                                                    isResizable(event) && (
                                                        <ResizeHandle
                                                            hourHeight={
                                                                WEEK_HOUR_HEIGHT
                                                            }
                                                            onPreview={(
                                                                minutes
                                                            ) =>
                                                                setStretch({
                                                                    id: event.id,
                                                                    minutes,
                                                                })
                                                            }
                                                            onResize={(
                                                                minutes
                                                            ) =>
                                                                onEventResize(
                                                                    event.id,
                                                                    minutes
                                                                )
                                                            }
                                                        />
                                                    )}
                                            </div>
                                        );
                                    })}
                                </div>
                            );
                        })}
                    </div>
                ))}
            </div>
        </div>
    );
};

export default CalendarWeekView;
