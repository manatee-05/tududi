'use strict';

// Turns the repeat choices of the event form into an RRULE and back. Rules
// the form cannot show, such as "second Tuesday", are left as they are.

const moment = require('moment-timezone');
const { ValidationError } = require('../../shared/errors');

const FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'];
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const MAX_INTERVAL = 99;
const MAX_COUNT = 730;

function wholeNumber(value, max, name) {
    if (!Number.isInteger(value) || value < 1 || value > max) {
        throw new ValidationError(
            `${name} must be a whole number between 1 and ${max}`
        );
    }
    return value;
}

// `start` is a moment on the event's own clock.
function toRule(repeat, start, allDay) {
    if (!repeat || !FREQUENCIES.includes(repeat.frequency)) {
        throw new ValidationError(
            `repeat.frequency must be one of ${FREQUENCIES.join(', ')}`
        );
    }
    const parts = [`FREQ=${repeat.frequency.toUpperCase()}`];
    const interval = wholeNumber(
        repeat.interval ?? 1,
        MAX_INTERVAL,
        'repeat.interval'
    );
    if (interval > 1) parts.push(`INTERVAL=${interval}`);

    if (repeat.frequency === 'weekly') {
        const days = repeat.days ?? [];
        if (
            !Array.isArray(days) ||
            days.some((day) => !WEEKDAYS.includes(day))
        ) {
            throw new ValidationError('repeat.days must list weekdays like MO');
        }
        // A series always happens on the day it starts.
        const chosen = new Set([...days, WEEKDAYS[start.day()]]);
        parts.push(
            `BYDAY=${WEEKDAYS.filter((day) => chosen.has(day)).join(',')}`
        );
    }

    if (repeat.until && repeat.count) {
        throw new ValidationError('Use repeat.until or repeat.count, not both');
    }
    if (repeat.count) {
        parts.push(
            `COUNT=${wholeNumber(repeat.count, MAX_COUNT, 'repeat.count')}`
        );
    }
    if (repeat.until) {
        const until = moment.tz(repeat.until, 'YYYY-MM-DD', true, start.tz());
        if (!until.isValid() || until.isBefore(start, 'day')) {
            throw new ValidationError(
                'repeat.until must be a date on or after the first day'
            );
        }
        parts.push(
            allDay
                ? `UNTIL=${until.format('YYYYMMDD')}`
                : `UNTIL=${until.endOf('day').utc().format('YYYYMMDD[T]HHmmss[Z]')}`
        );
    }
    return [`RRULE:${parts.join(';')}`];
}

function readParts(line) {
    return Object.fromEntries(
        line
            .replace(/^RRULE:/i, '')
            .split(';')
            .map((part) => part.split('='))
    );
}

// Null when it does not repeat, { frequency: 'custom' } when the form has no
// way to show the rule.
function fromRule(recurrence, zone) {
    if (!recurrence || recurrence.length === 0) return null;
    const custom = { frequency: 'custom' };
    if (recurrence.length !== 1 || !/^RRULE:/i.test(recurrence[0])) {
        return custom;
    }
    const { FREQ, INTERVAL, BYDAY, UNTIL, COUNT, WKST, ...others } = readParts(
        recurrence[0]
    );
    const frequency = (FREQ || '').toLowerCase();
    const days = BYDAY ? BYDAY.split(',') : [];
    if (
        !FREQUENCIES.includes(frequency) ||
        Object.keys(others).length > 0 ||
        // With an interval, the first day of the week changes which weeks
        // count.
        (WKST && Number(INTERVAL) > 1) ||
        (days.length > 0 && frequency !== 'weekly') ||
        days.some((day) => !WEEKDAYS.includes(day))
    ) {
        return custom;
    }
    let until = null;
    if (UNTIL) {
        const at = moment.utc(
            UNTIL,
            ['YYYYMMDD[T]HHmmss[Z]', 'YYYYMMDD'],
            true
        );
        until = (UNTIL.length > 8 ? at.tz(zone) : at).format('YYYY-MM-DD');
    }
    return {
        frequency,
        interval: Number(INTERVAL) || 1,
        days,
        until,
        count: COUNT ? Number(COUNT) : null,
    };
}

// Moving a whole series to another day has to move the days in its rule too.
function shiftRule(recurrence, dayShift) {
    if (dayShift === 0) return recurrence;
    return recurrence.map((line) => {
        if (!/^RRULE:/i.test(line)) return line;
        const parts = readParts(line);
        const days = parts.BYDAY ? parts.BYDAY.split(',') : [];
        const movable =
            !parts.BYMONTHDAY &&
            !parts.BYMONTH &&
            !parts.BYSETPOS &&
            (days.length === 0 ||
                (parts.FREQ === 'WEEKLY' &&
                    days.every((day) => WEEKDAYS.includes(day))));
        if (!movable) {
            throw new ValidationError(
                'This series repeats in a way that can only be moved to another day in Google Calendar'
            );
        }
        if (days.length > 0) {
            const shift = ((dayShift % 7) + 7) % 7;
            parts.BYDAY = days
                .map((day) => WEEKDAYS[(WEEKDAYS.indexOf(day) + shift) % 7])
                .join(',');
        }
        return `RRULE:${Object.entries(parts)
            .map(([key, value]) => `${key}=${value}`)
            .join(';')}`;
    });
}

module.exports = { toRule, fromRule, shiftRule };
