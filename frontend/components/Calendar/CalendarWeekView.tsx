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
    dragLook,
    eventLook,
    isAllDay,
    isDraggable,
    isOnDay,
    isResizable,
    overlapColumns,
    useScrollToDayStart,
    useSteadyAllDayRow,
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
    // `events` already holds the dragged item at the slot it would land in.
    draggingId?: string | null;
    onDragStart?: (e: React.PointerEvent, event: CalendarEvent) => void;
    onEventResizePreview?: (eventId: string, minutes: number) => void;
    onEventResize?: (eventId: string, minutes: number) => void;
}

const WEEK_HOUR_HEIGHT = 72;
const DAY_WIDTH = 100 / 7;

const CalendarWeekView: React.FC<CalendarWeekViewProps> = ({
    currentDate,
    events,
    onEventClick,
    onComplete,
    onTimeSlotClick,
    draggingId = null,
    onDragStart,
    onEventResizePreview,
    onEventResize,
}) => {
    const { t, i18n } = useTranslation();
    const gridRef = useRef<HTMLDivElement>(null);
    useScrollToDayStart(gridRef, WEEK_HOUR_HEIGHT);
    const [firstDayOfWeek, setFirstDayOfWeek] = useState(1);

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
    const allDayRow = useSteadyAllDayRow(
        weekDays.some((day) =>
            allDayEvents.some((event) => isOnDay(event, day))
        ),
        draggingId !== null
    );
    // One list for the whole week, so an item dragged to another day keeps
    // its element; replacing it would end a touch drag.
    const timedItems = weekDays.flatMap((day, dayIndex) => {
        const onDay = timedEvents.filter((event) => isOnDay(event, day));
        const columns = overlapColumns(onDay);
        return onDay.map((event) => {
            const { index, count } = columns.get(event.id) ?? {
                index: 0,
                count: 1,
            };
            const start =
                event.start.getHours() * 60 + event.start.getMinutes();
            const end = isOnDay({ ...event, start: event.end }, day)
                ? event.end.getHours() * 60 + event.end.getMinutes()
                : 24 * 60;
            return {
                event,
                height: Math.max(
                    ((end - start) / 60) * WEEK_HOUR_HEIGHT - 8,
                    24
                ),
                top: (start / 60) * WEEK_HOUR_HEIGHT + 4,
                left: (dayIndex + index / count) * DAY_WIDTH,
                width: DAY_WIDTH / count,
            };
        });
    });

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
            {allDayRow.shown && (
                <div
                    ref={allDayRow.ref}
                    style={allDayRow.style}
                    className="grid grid-cols-8 shrink-0 max-h-40 overflow-y-auto border-b border-gray-200 dark:border-gray-600"
                >
                    <div className="py-2 px-2 text-xs font-medium text-gray-500 dark:text-gray-400 text-center border-r border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-800">
                        {t('dailyPlan.allDay', 'All day')}
                    </div>
                    {weekDays.map((day) => (
                        <div
                            key={day.toString()}
                            data-testid={`all-day-${format(day, 'yyyy-MM-dd')}`}
                            data-drop="all-day"
                            data-date={format(day, 'yyyy-MM-dd')}
                            className="min-w-0 p-1 space-y-1 border-l border-gray-100 dark:border-gray-600"
                        >
                            {allDayEvents
                                .filter((event) => isOnDay(event, day))
                                .map((event) => (
                                    <div
                                        key={event.id}
                                        onPointerDown={(e) =>
                                            onDragStart?.(e, event)
                                        }
                                        onClick={() => onEventClick?.(event)}
                                        className={`text-xs px-2 py-1 rounded font-medium ${eventLook(event).className} truncate select-none hover:opacity-90 transition-opacity ${
                                            isDraggable(event)
                                                ? 'cursor-move'
                                                : 'cursor-pointer'
                                        } ${dragLook(event, draggingId)}`}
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
            <div
                ref={gridRef}
                data-hour-height={WEEK_HOUR_HEIGHT}
                className="flex-1 overflow-y-auto"
            >
                <div className="relative">
                    {hours.map((hour) => (
                        <div
                            key={hour}
                            className="grid grid-cols-8 h-[72px] border-b border-gray-100 dark:border-gray-600"
                        >
                            <div className="py-3 px-2 text-xs font-medium text-gray-400 dark:text-gray-500 text-center border-r border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-800">
                                {formatHour(hour)}
                            </div>
                            {weekDays.map((day) => (
                                <div
                                    key={`${day.toString()}-${hour}`}
                                    onClick={() => onTimeSlotClick?.(day, hour)}
                                    data-drop="time"
                                    data-date={format(day, 'yyyy-MM-dd')}
                                    data-hour={hour}
                                    className={`border-l border-gray-100 dark:border-gray-600 cursor-pointer transition-colors hover:bg-blue-50/30 dark:hover:bg-blue-900/10 ${
                                        isToday(day)
                                            ? 'bg-blue-50/10 dark:bg-blue-900/5'
                                            : ''
                                    }`}
                                />
                            ))}
                        </div>
                    ))}
                    <div className="pointer-events-none absolute inset-y-0 left-[12.5%] right-0">
                        {timedItems.map(
                            ({ event, top, height, left, width }) => (
                                <div
                                    key={event.id}
                                    onPointerDown={(e) =>
                                        onDragStart?.(e, event)
                                    }
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onEventClick?.(event);
                                    }}
                                    className={`text-xs px-2 ${height < 44 ? 'py-0.5' : 'py-1.5'} rounded-lg ${eventLook(event).className} pointer-events-auto absolute z-10 select-none font-medium overflow-hidden cursor-pointer hover:opacity-90 transition-opacity ${
                                        isDraggable(event) ? 'cursor-move' : ''
                                    } ${dragLook(event, draggingId)}`}
                                    style={{
                                        backgroundColor: eventLook(event).color,
                                        left: `calc(${left}% + 2px)`,
                                        width: `calc(${width}% - 4px)`,
                                        top,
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
                                        showTime={draggingId === event.id}
                                    />
                                    {onEventResize && isResizable(event) && (
                                        <ResizeHandle
                                            hourHeight={WEEK_HOUR_HEIGHT}
                                            onPreview={(minutes) =>
                                                onEventResizePreview?.(
                                                    event.id,
                                                    minutes
                                                )
                                            }
                                            onResize={(minutes) =>
                                                onEventResize(event.id, minutes)
                                            }
                                        />
                                    )}
                                </div>
                            )
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CalendarWeekView;
