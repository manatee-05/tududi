import i18next from 'i18next';
import { isTaskDone } from '../../constants/taskStatus';
import { CalendarEvent } from '../../utils/calendarFeedsService';
import { DailyPlanItem } from '../../utils/dailyPlanService';
import { formatHourMinute } from '../../utils/timeFormat';

export const DURATION_OPTIONS = [15, 30, 60, 120];
export const DEFAULT_DURATION = 30;
export const DEFAULT_DAY_START = 8 * 60;
export const DEFAULT_DAY_END = 18 * 60;
const MINUTES_PER_DAY = 24 * 60;

export const formatMinute = (minute: number): string => {
    const clamped = Math.max(0, Math.min(MINUTES_PER_DAY, minute));
    const hours = Math.floor(clamped / 60);
    const minutes = clamped % 60;
    return formatHourMinute(hours, minutes);
};

// Translated through the app's i18next instance; plain English when it is
// not initialised (unit tests).
const translate = (
    key: string,
    fallback: string,
    values: Record<string, number>
): string => {
    if (i18next.isInitialized) {
        return i18next.t(key, { defaultValue: fallback, ...values });
    }
    return fallback.replace(/{{(\w+)}}/g, (_m, name) => String(values[name]));
};

export const formatDuration = (minutes: number): string => {
    if (minutes < 60) {
        return translate('dailyPlan.durationMinutes', '{{minutes}}m', {
            minutes,
        });
    }
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest
        ? translate(
              'dailyPlan.durationHoursMinutes',
              '{{hours}}h {{minutes}}m',
              {
                  hours,
                  minutes: rest,
              }
          )
        : translate('dailyPlan.durationHours', '{{hours}}h', { hours });
};

// The app's language codes are not all valid locales (jp, ua).
export const intlLocale = (language: string | undefined): string => {
    const code = (language || 'en').split('-')[0];
    return { jp: 'ja', ua: 'uk' }[code] || language || 'en';
};

// Minutes since local midnight in the given IANA zone.
export const minuteOfDay = (now: Date, timezone?: string): number => {
    try {
        const parts = new Intl.DateTimeFormat('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
            timeZone: timezone,
        }).formatToParts(now);
        const hour = Number(parts.find((p) => p.type === 'hour')?.value);
        const minute = Number(parts.find((p) => p.type === 'minute')?.value);
        return hour * 60 + minute;
    } catch {
        return now.getHours() * 60 + now.getMinutes();
    }
};

export const itemEnd = (item: DailyPlanItem): number =>
    (item.start_minute ?? 0) + item.duration_minutes;

export const isItemDone = (item: DailyPlanItem): boolean =>
    !!item.occurrence_done || isTaskDone(item.task?.status);

export type AgendaEntry =
    | { kind: 'task'; start: number; item: DailyPlanItem }
    | { kind: 'event'; start: number; event: CalendarEvent };

// Work time and meetings in time order.
export const buildAgenda = (
    items: DailyPlanItem[],
    events: CalendarEvent[]
): AgendaEntry[] => {
    const entries: AgendaEntry[] = [
        ...items
            .filter((item) => item.start_minute !== null)
            .map((item) => ({
                kind: 'task' as const,
                start: item.start_minute as number,
                item,
            })),
        ...events
            .filter((event) => !event.all_day && event.start_minute !== null)
            .map((event) => ({
                kind: 'event' as const,
                start: event.start_minute as number,
                event,
            })),
    ];
    return entries.sort((a, b) => a.start - b.start);
};
