import { format } from 'date-fns';
import { CalendarRangeEvent } from '../../utils/calendarFeedsService';
import { EventTarget, EventTimes } from '../../utils/googleCalendarService';

const DAY_MINUTES = 24 * 60;

// Clock times are moved as if they were UTC, so a change of the clocks in
// between never adds or drops an hour.
export const shiftDate = (date: string, days: number): string =>
    new Date(Date.parse(date) + days * DAY_MINUTES * 60000)
        .toISOString()
        .slice(0, 10);
export const shiftTime = (time: string, minutes: number): string =>
    new Date(Date.parse(`${time}Z`) + minutes * 60000)
        .toISOString()
        .slice(0, 16);
const daysBetween = (from: string, to: string): number =>
    (Date.parse(to) - Date.parse(from)) / (DAY_MINUTES * 60000);

export const targetOf = (event: CalendarRangeEvent): EventTarget => ({
    calendar_uid: event.feed_uid,
    event_id: event.event_id as string,
    etag: event.etag as string,
    original_start: event.original_start ?? null,
    from_start: event.start,
});

// Google ends an all-day event the day after its last day; here and in the
// form the end is the last day itself.
export const timesOf = (event: CalendarRangeEvent): EventTimes =>
    event.all_day
        ? {
              all_day: true,
              start: event.start,
              end: shiftDate(event.end, -1),
          }
        : {
              all_day: false,
              start: event.start_local as string,
              end: event.end_local as string,
          };

// Where an event goes when one of its blocks is dropped on `day`. `minute`
// is undefined in the month view and null on the all-day row. Null when the
// drop means nothing, such as a timed event on the all-day row.
export const movedTimes = (
    event: CalendarRangeEvent,
    day: Date,
    minute: number | null | undefined
): EventTimes | null => {
    const times = timesOf(event);
    const days = daysBetween(event.date, format(day, 'yyyy-MM-dd'));
    if (event.all_day) {
        if (typeof minute === 'number') return null;
        return {
            all_day: true,
            start: shiftDate(times.start, days),
            end: shiftDate(times.end, days),
        };
    }
    if (minute === null) return null;
    const from = event.start_minute ?? 0;
    const shift = days * DAY_MINUTES + (minute ?? from) - from;
    return {
        all_day: false,
        start: shiftTime(times.start, shift),
        end: shiftTime(times.end, shift),
    };
};

// Null when the event would end before it starts.
export const resizedTimes = (
    event: CalendarRangeEvent,
    minutes: number
): EventTimes | null => {
    const times = timesOf(event);
    const end = shiftTime(times.end, minutes);
    return end > times.start ? { ...times, end } : null;
};
