import React, { useState, useEffect } from 'react';
import {
    format,
    startOfMonth,
    endOfMonth,
    eachDayOfInterval,
    isSameMonth,
    isToday,
    startOfWeek,
    endOfWeek,
} from 'date-fns';
import { useTranslation } from 'react-i18next';
import {
    getFirstDayOfWeek,
    getLocaleFirstDayOfWeek,
} from '../../utils/profileService';
import {
    CalendarEvent,
    isAllDay,
    isOnDay,
    eventLook,
    dragLook,
} from './calendarLayout';

interface CalendarMonthViewProps {
    currentDate: Date;
    events: CalendarEvent[];
    onDateClick?: (date: Date) => void;
    onEventClick?: (event: CalendarEvent) => void;
    // `events` already holds the dragged item on the day it would land on.
    draggingId?: string | null;
    onDragStart?: (e: React.PointerEvent, event: CalendarEvent) => void;
}

const SHOWN_PER_DAY = 3;

const CalendarMonthView: React.FC<CalendarMonthViewProps> = ({
    currentDate,
    events,
    onDateClick,
    onEventClick,
    draggingId = null,
    onDragStart,
}) => {
    const { t } = useTranslation();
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

    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const calendarStart = startOfWeek(monthStart, {
        weekStartsOn: firstDayOfWeek as 0 | 1 | 2 | 3 | 4 | 5 | 6,
    });
    const calendarEnd = endOfWeek(monthEnd, {
        weekStartsOn: firstDayOfWeek as 0 | 1 | 2 | 3 | 4 | 5 | 6,
    });
    const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

    const getAllWeekDays = () => [
        t('weekdays.sunday', 'Sun'),
        t('weekdays.monday', 'Mon'),
        t('weekdays.tuesday', 'Tue'),
        t('weekdays.wednesday', 'Wed'),
        t('weekdays.thursday', 'Thu'),
        t('weekdays.friday', 'Fri'),
        t('weekdays.saturday', 'Sat'),
    ];

    const getWeekDays = () => {
        const allDays = getAllWeekDays();
        return [
            ...allDays.slice(firstDayOfWeek),
            ...allDays.slice(0, firstDayOfWeek),
        ];
    };

    return (
        <div className="h-full bg-white dark:bg-gray-700 rounded-xl shadow-sm overflow-hidden flex flex-col border border-gray-200 dark:border-gray-600">
            {/* Weekday headers */}
            <div className="grid grid-cols-7 border-b border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-800">
                {getWeekDays().map((day) => (
                    <div
                        key={day}
                        className="py-3 text-center text-xs font-semibold text-gray-400 dark:text-gray-500"
                    >
                        {day}
                    </div>
                ))}
            </div>

            {/* Calendar grid */}
            <div className="grid grid-cols-7 flex-1 min-h-0 auto-rows-fr divide-x divide-gray-100 dark:divide-gray-600">
                {days.map((day) => {
                    const dayEvents = events
                        .filter((event) => isOnDay(event, day))
                        .sort(
                            (a, b) =>
                                Number(isAllDay(b)) - Number(isAllDay(a)) ||
                                a.start.getTime() - b.start.getTime()
                        );
                    // The dragged item shows even on a day that is full.
                    const shown = dayEvents.slice(0, SHOWN_PER_DAY);
                    const dragged = dayEvents.find(
                        (event) => event.id === draggingId
                    );
                    if (dragged && !shown.includes(dragged)) {
                        shown[SHOWN_PER_DAY - 1] = dragged;
                    }
                    const isCurrentMonth = isSameMonth(day, currentDate);
                    const isTodayDate = isToday(day);

                    return (
                        <div
                            key={day.toString()}
                            onClick={() => onDateClick?.(day)}
                            data-drop="day"
                            data-date={format(day, 'yyyy-MM-dd')}
                            className={`p-2 border-b border-gray-100 dark:border-gray-600 cursor-pointer flex flex-col min-h-[90px] transition-colors ${
                                !isCurrentMonth
                                    ? 'bg-gray-50 dark:bg-gray-800'
                                    : isTodayDate
                                      ? 'bg-blue-50 dark:bg-blue-900/15'
                                      : 'bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600/40'
                            }`}
                        >
                            <div className="mb-1.5">
                                {isTodayDate ? (
                                    <span className="inline-flex items-center justify-center w-6 h-6 bg-blue-500 text-white text-xs font-semibold rounded-full">
                                        {format(day, 'd')}
                                    </span>
                                ) : (
                                    <span
                                        className={`text-sm font-medium ${
                                            !isCurrentMonth
                                                ? 'text-gray-400 dark:text-gray-500'
                                                : 'text-gray-600 dark:text-gray-300'
                                        }`}
                                    >
                                        {format(day, 'd')}
                                    </span>
                                )}
                            </div>

                            <div className="space-y-0.5 overflow-hidden flex-1">
                                {shown.map((event) => (
                                    <div
                                        key={event.id}
                                        onPointerDown={(e) =>
                                            onDragStart?.(e, event)
                                        }
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onEventClick?.(event);
                                        }}
                                        className={`text-xs px-1.5 py-1 rounded ${eventLook(event).className} truncate font-medium cursor-pointer select-none hover:opacity-90 transition-opacity ${dragLook(
                                            event,
                                            draggingId
                                        )}`}
                                        style={{
                                            backgroundColor:
                                                eventLook(event).color,
                                        }}
                                        title={event.title}
                                    >
                                        {event.title}
                                    </div>
                                ))}
                                {dayEvents.length > SHOWN_PER_DAY && (
                                    <div className="text-xs text-gray-400 dark:text-gray-500 px-1 font-medium">
                                        +{dayEvents.length - SHOWN_PER_DAY}
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default CalendarMonthView;
