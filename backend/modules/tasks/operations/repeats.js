const moment = require('moment-timezone');
const {
    calculateNextDueDate,
    shouldGenerateNextTask,
} = require('../recurringTaskService');

const DAY = 'YYYY-MM-DD';
const MAX_RANGE_DAYS = 100;
// Stops a daily task that is decades away from the range being asked for.
const MAX_STEPS = 10000;

const parseDay = (value) => {
    const day = moment.utc(String(value ?? ''), DAY, true);
    return day.isValid() ? day : null;
};

// Reads the from and to of a request, or returns null when they are not a
// range of days short enough to work out.
const parseRange = ({ from, to }) => {
    const first = parseDay(from);
    const last = parseDay(to);
    if (!first || !last) return null;
    const days = last.diff(first, 'days');
    if (days < 0 || days > MAX_RANGE_DAYS) return null;
    return { from: first.format(DAY), to: last.format(DAY) };
};

const repeats = (task) =>
    !!task.recurrence_type &&
    task.recurrence_type !== 'none' &&
    !task.recurring_parent_id &&
    // Habits follow their own schedule, not the recurrence.
    !task.habit_mode;

// The days a repeating task falls on after the one it is due now, between
// from and to. Each is the day the task would move to if every occurrence
// before it was completed when due, so it steps the way completing does.
// Days already gone are left out: a late task waits at its missed due date
// and does not pile up.
const repeatDays = (task, { from, to }, timezone, now = new Date()) => {
    if (!repeats(task)) return [];
    const today = moment.tz(now, timezone).format(DAY);
    const due = task.due_date
        ? moment.tz(task.due_date, timezone).format(DAY)
        : today;
    // Counted from completion, the next one can't come before today's count.
    let day = task.completion_based && due < today ? today : due;
    const first = from > today ? from : today;

    // A daily task can jump close to the range; its step never changes.
    if (task.recurrence_type === 'daily' && day < first) {
        const interval = task.recurrence_interval || 1;
        const gap = moment.utc(first).diff(moment.utc(day), 'days');
        const jump = Math.max(0, Math.ceil(gap / interval) - 1) * interval;
        day = moment.utc(day).add(jump, 'days').format(DAY);
    }

    const days = [];
    for (let step = 0; step < MAX_STEPS; step++) {
        // Noon is on the same day in the timezone whatever the clocks do.
        const noon = moment.tz(`${day} 12:00`, 'YYYY-MM-DD HH:mm', timezone);
        const next = calculateNextDueDate(task, noon.toDate(), timezone);
        if (!next || !shouldGenerateNextTask(task, next, timezone)) break;
        const nextDay = moment.tz(next, timezone).format(DAY);
        if (nextDay <= day || nextDay > to) break;
        day = nextDay;
        if (day >= first) days.push(day);
    }
    return days;
};

module.exports = { parseRange, repeatDays, repeats };
