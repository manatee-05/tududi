import { buildAgenda, formatDuration, formatMinute } from '../planUtils';
import { DailyPlanItem } from '../../../utils/dailyPlanService';
import { CalendarEvent } from '../../../utils/calendarFeedsService';

const item = (
    uid: string,
    start: number | null,
    duration = 30,
    status = 0
): DailyPlanItem => ({
    task_uid: uid,
    position: 0,
    start_minute: start,
    duration_minutes: duration,
    task: { uid, name: uid, status, completed_at: null },
});

const event = (
    title: string,
    start: number,
    end: number,
    extra: Partial<CalendarEvent> = {}
): CalendarEvent => ({
    uid: title,
    title,
    all_day: false,
    busy: true,
    start: '',
    end: '',
    start_minute: start,
    end_minute: end,
    feed_uid: 'f',
    feed_name: 'Google',
    color: null,
    ...extra,
});

describe('formatting', () => {
    it('formats minutes and durations', () => {
        expect(formatMinute(8 * 60 + 5)).toBe('08:05');
        expect(formatDuration(45)).toBe('45m');
        expect(formatDuration(60)).toBe('1h');
        expect(formatDuration(90)).toBe('1h 30m');
    });
});

describe('buildAgenda', () => {
    it('merges tasks and meetings by time and leaves untimed tasks out', () => {
        const agenda = buildAgenda(
            [item('b', 600), item('c', null), item('a', 480)],
            [event('call', 540, 570)]
        );
        expect(
            agenda.map((entry) =>
                entry.kind === 'task' ? entry.item.task_uid : entry.event.title
            )
        ).toEqual(['a', 'call', 'b']);
    });
});
