import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarIcon } from '@heroicons/react/24/outline';
import { DailyPlanItem } from '../../utils/dailyPlanService';
import { CalendarEvent } from '../../utils/calendarFeedsService';
import {
    buildAgenda,
    formatDuration,
    formatMinute,
    isItemDone,
    itemEnd,
} from './planUtils';
import CalendarBadge from './CalendarBadge';
import CalendarEventTitle from './CalendarEventTitle';
import PlannedTask, { PlannedTaskProps } from './PlannedTask';
import TodaySection from './TodaySection';

interface TodayScheduleProps extends Omit<PlannedTaskProps, 'item'> {
    // Tasks with work time today.
    items: DailyPlanItem[];
    events: CalendarEvent[];
    now: number;
}

// Today's part of the calendar in time order. It only shows what is there:
// work time is set and moved on the Calendar page.
const TodaySchedule: React.FC<TodayScheduleProps> = ({
    items,
    events,
    now,
    ...taskProps
}) => {
    const { t } = useTranslation();
    const agenda = buildAgenda(items, events);
    const allDay = events.filter((event) => event.all_day);

    if (agenda.length === 0 && allDay.length === 0) return null;

    // The "now" line goes before the first entry that has not started yet.
    const nextIndex = agenda.findIndex((entry) => entry.start > now);
    const nowIndex = nextIndex === -1 ? agenda.length : nextIndex;
    const nowMarker = (
        <div
            key="now-marker"
            className="flex items-center gap-3"
            aria-label={t('dailyPlan.nowMarker', 'Now, {{time}}', {
                time: formatMinute(now),
            })}
            data-testid="now-marker"
        >
            <span className="w-16 shrink-0 text-xs font-medium text-red-600 sm:w-36 dark:text-red-400">
                {formatMinute(now)}
            </span>
            <div className="flex-1 border-t border-red-500/50 dark:border-red-400/40" />
        </div>
    );

    return (
        <TodaySection
            title={t('dailyPlan.schedule', 'Schedule')}
            action={
                <Link
                    to="/calendar"
                    className="rounded text-sm font-medium text-blue-600 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                    {t('dailyPlan.openCalendar', 'Open Calendar')}
                </Link>
            }
            testId="today-schedule"
        >
            {allDay.length > 0 && (
                <p className="flex flex-col gap-1 text-sm text-gray-700 sm:flex-row sm:gap-3 dark:text-gray-300">
                    <span className="shrink-0 text-gray-500 sm:w-36 dark:text-gray-400">
                        {t('dailyPlan.allDay', 'All day')}
                    </span>
                    <span>
                        {allDay.map((event, index) => (
                            <React.Fragment
                                key={`${event.feed_uid}-${event.uid}-${event.start}`}
                            >
                                {index > 0 && ', '}
                                <CalendarEventTitle event={event} />
                            </React.Fragment>
                        ))}
                    </span>
                </p>
            )}
            {agenda.length > 0 && (
                <div className="flex flex-col gap-2" data-testid="agenda-list">
                    {agenda.flatMap((entry, index) => {
                        const marker = index === nowIndex ? [nowMarker] : [];
                        if (entry.kind === 'event') {
                            const { event } = entry;
                            return [
                                ...marker,
                                <div
                                    key={`event-${event.feed_uid}-${event.uid}-${event.start}`}
                                    className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
                                >
                                    <span className="shrink-0 whitespace-nowrap text-xs text-gray-500 sm:w-36 sm:text-sm dark:text-gray-400">
                                        {t('dailyPlan.timeRange', {
                                            defaultValue:
                                                '{{start}} to {{end}}',
                                            start: formatMinute(
                                                event.start_minute ?? 0
                                            ),
                                            end: formatMinute(
                                                event.end_minute ?? 0
                                            ),
                                        })}
                                    </span>
                                    <div className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2">
                                        <CalendarIcon
                                            className="h-5 w-5 shrink-0 text-gray-500"
                                            aria-label={t(
                                                'dailyPlan.calendarEvent',
                                                'Calendar event'
                                            )}
                                        />
                                        <CalendarEventTitle
                                            event={event}
                                            className="min-w-0 flex-1 truncate text-sm text-gray-700 dark:text-gray-300"
                                        />
                                        <CalendarBadge
                                            name={event.feed_name}
                                            color={event.color}
                                        />
                                    </div>
                                </div>,
                            ];
                        }

                        const { item } = entry;
                        const running =
                            entry.start <= now &&
                            now < itemEnd(item) &&
                            !isItemDone(item);
                        return [
                            ...marker,
                            <div
                                key={`task-${item.task_uid}`}
                                className={`flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3${
                                    item.in_focus === false ? ' opacity-50' : ''
                                }`}
                                data-testid={`agenda-task-${item.task_uid}`}
                            >
                                <span
                                    className={`shrink-0 whitespace-nowrap text-xs sm:w-36 sm:text-sm ${
                                        running
                                            ? 'font-medium text-blue-600'
                                            : 'text-gray-500 dark:text-gray-400'
                                    }`}
                                >
                                    {formatMinute(entry.start)},{' '}
                                    {formatDuration(item.duration_minutes)}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <PlannedTask item={item} {...taskProps} />
                                </div>
                            </div>,
                        ];
                    })}
                    {nowIndex === agenda.length && nowMarker}
                </div>
            )}
        </TodaySection>
    );
};

export default TodaySchedule;
