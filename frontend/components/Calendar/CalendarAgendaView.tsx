import React from 'react';
import { addDays, format, isSameDay, isToday } from 'date-fns';
import type { Locale } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { PlusIcon } from '@heroicons/react/24/outline';
import { SURFACE } from '../../constants/colorPalette';
import { formatTimeOfDay } from '../../utils/timeFormat';
import { CalendarEvent, isAllDay, isOnDay } from './calendarLayout';

export const AGENDA_DAYS = 14;

interface CalendarAgendaViewProps {
    currentDate: Date;
    events: CalendarEvent[];
    locale: Locale;
    onEventClick: (event: CalendarEvent) => void;
    onDateClick: (day: Date) => void;
    onComplete: (event: CalendarEvent) => void;
    canComplete: (event: CalendarEvent) => boolean;
}

const byTime = (a: CalendarEvent, b: CalendarEvent) =>
    Number(isAllDay(b)) - Number(isAllDay(a)) ||
    a.start.getTime() - b.start.getTime();

// Two weeks as a list: events, work time and due tasks, day by day.
const CalendarAgendaView: React.FC<CalendarAgendaViewProps> = ({
    currentDate,
    events,
    locale,
    onEventClick,
    onDateClick,
    onComplete,
    canComplete,
}) => {
    const { t } = useTranslation();
    const days = Array.from({ length: AGENDA_DAYS }, (_, index) =>
        addDays(currentDate, index)
    )
        .map((day) => ({
            day,
            items: events.filter((event) => isOnDay(event, day)).sort(byTime),
        }))
        .filter(({ day, items }) => items.length > 0 || isToday(day));

    const dayLabel = (day: Date) => {
        const date = format(day, 'EEEE, MMMM d', { locale });
        if (isToday(day)) return `${t('calendar.today', 'Today')}, ${date}`;
        if (isSameDay(day, addDays(new Date(), 1))) {
            return `${t('calendar.tomorrow', 'Tomorrow')}, ${date}`;
        }
        return date;
    };

    const detail = (event: CalendarEvent, tickable: boolean) => {
        if (event.type === 'work') return t('calendar.workTime', 'Work time');
        if (event.type === 'event') return null;
        return tickable
            ? t('calendar.due', 'Due')
            : t('calendar.deferred', 'Deferred until');
    };

    return (
        <div className="h-full overflow-y-auto pb-8" data-testid="agenda-view">
            {days.length === 0 && (
                <p className="py-8 text-sm text-gray-600 dark:text-gray-400">
                    {t(
                        'calendar.agendaEmpty',
                        'Nothing planned in these two weeks.'
                    )}
                </p>
            )}
            <div className="flex flex-col gap-6">
                {days.map(({ day, items }) => (
                    <section
                        key={format(day, 'yyyy-MM-dd')}
                        aria-label={dayLabel(day)}
                    >
                        <div className="mb-2 flex items-center gap-2">
                            <h3
                                className={`text-sm font-semibold ${
                                    isToday(day)
                                        ? 'text-blue-700 dark:text-blue-400'
                                        : 'text-gray-900 dark:text-gray-100'
                                }`}
                            >
                                {dayLabel(day)}
                            </h3>
                            <button
                                type="button"
                                onClick={() => onDateClick(day)}
                                aria-label={t(
                                    'calendar.addOn',
                                    'Add on {{day}}',
                                    { day: dayLabel(day) }
                                )}
                                className="rounded-lg p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
                            >
                                <PlusIcon className="h-4 w-4" />
                            </button>
                        </div>
                        {items.length === 0 ? (
                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                {t('calendar.agendaFree', 'Nothing planned.')}
                            </p>
                        ) : (
                            <ul
                                className={`divide-y divide-gray-100 overflow-hidden rounded-xl dark:divide-gray-600/40 ${SURFACE.card}`}
                            >
                                {items.map((event) => {
                                    const tickable = canComplete(event);
                                    return (
                                        <li
                                            key={event.id}
                                            className="flex min-h-[48px] items-center gap-3 px-4"
                                        >
                                            <span className="w-20 shrink-0 text-sm tabular-nums sm:w-44 sm:whitespace-nowrap text-gray-600 dark:text-gray-400">
                                                {isAllDay(event)
                                                    ? t(
                                                          'calendar.allDay',
                                                          'All day'
                                                      )
                                                    : event.type === 'task'
                                                      ? formatTimeOfDay(
                                                            event.start
                                                        )
                                                      : `${formatTimeOfDay(event.start)} – ${formatTimeOfDay(event.end)}`}
                                            </span>
                                            {tickable ? (
                                                <input
                                                    type="checkbox"
                                                    checked={false}
                                                    onChange={() =>
                                                        onComplete(event)
                                                    }
                                                    aria-label={t(
                                                        'calendar.complete',
                                                        'Complete {{name}}',
                                                        { name: event.title }
                                                    )}
                                                    className="h-4 w-4 shrink-0 rounded border-gray-400 text-blue-600 focus:ring-blue-500 dark:[color-scheme:dark]"
                                                />
                                            ) : (
                                                <span className="flex w-4 shrink-0 justify-center">
                                                    <span
                                                        aria-hidden="true"
                                                        className="h-2.5 w-2.5 rounded-full"
                                                        style={{
                                                            backgroundColor:
                                                                event.color ||
                                                                '#6b9bff',
                                                        }}
                                                    />
                                                </span>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    onEventClick(event)
                                                }
                                                className={`min-w-0 flex-1 truncate py-3 text-left text-sm text-gray-900 hover:underline dark:text-gray-100 ${
                                                    event.done
                                                        ? 'line-through opacity-60'
                                                        : ''
                                                }`}
                                            >
                                                {event.title}
                                            </button>
                                            <span className="shrink-0 text-xs text-gray-600 dark:text-gray-400">
                                                {detail(event, tickable)}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>
                ))}
            </div>
        </div>
    );
};

export default CalendarAgendaView;
