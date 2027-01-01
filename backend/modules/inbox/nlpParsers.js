'use strict';

// Natural-language parsing for inbox capture: due dates ("tomorrow",
// "next fri"), recurrence ("every monday"), @person and ~area references.
// Positions are always reported against the original text so callers can
// cut the matched phrase out of the title.

const moment = require('moment-timezone');
const { QUOTED_NAME_NONEMPTY, readTokenName } = require('./quotedName');
const { recurrenceRulesFor } = require('./nlpLocales');
const {
    maskTokens,
    maskForDates,
    maskSpan,
    parseDueDate,
    parseLoneTime,
    withCuts,
} = require('./dueDateParser');

const WEEKDAYS = {
    sunday: 0,
    sun: 0,
    monday: 1,
    mon: 1,
    tuesday: 2,
    tue: 2,
    tues: 2,
    wednesday: 3,
    wed: 3,
    thursday: 4,
    thu: 4,
    thur: 4,
    thurs: 4,
    friday: 5,
    fri: 5,
    saturday: 6,
    sat: 6,
};

const ORDINALS = {
    first: 1,
    '1st': 1,
    second: 2,
    '2nd': 2,
    third: 3,
    '3rd': 3,
    fourth: 4,
    '4th': 4,
    last: 5,
};

const WEEKDAY_PATTERN =
    '(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues|tue|wed|thurs|thur|thu|fri|sat)';

const todayInTimezone = (timezone) => moment.tz(timezone).format('YYYY-MM-DD');

const formatUtcDate = (date) => date.toISOString().slice(0, 10);

const firstMonthlyWeekday = (todayStr, weekday, weekOfMonth) => {
    const today = new Date(`${todayStr}T00:00:00Z`);
    const occurrenceIn = (year, month) => {
        const first = new Date(Date.UTC(year, month, 1));
        const offset = (weekday - first.getUTCDay() + 7) % 7;
        const target = new Date(Date.UTC(year, month, 1 + offset));
        target.setUTCDate(target.getUTCDate() + (weekOfMonth - 1) * 7);
        if (target.getUTCMonth() !== month) {
            target.setUTCDate(target.getUTCDate() - 7);
        }
        return target;
    };
    let candidate = occurrenceIn(today.getUTCFullYear(), today.getUTCMonth());
    if (candidate < today) {
        candidate = occurrenceIn(
            today.getUTCFullYear(),
            today.getUTCMonth() + 1
        );
    }
    return formatUtcDate(candidate);
};

const lastDayOfMonth = (todayStr) => {
    const today = new Date(`${todayStr}T00:00:00Z`);
    return formatUtcDate(
        new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0))
    );
};

const firstOccurrence = (recurrence, timezone) => {
    const today = todayInTimezone(timezone);
    if (recurrence.recurrence_type === 'monthly_weekday') {
        return firstMonthlyWeekday(
            today,
            recurrence.recurrence_weekday,
            recurrence.recurrence_week_of_month
        );
    }
    if (recurrence.recurrence_type === 'monthly_last_day') {
        return lastDayOfMonth(today);
    }
    // Required lazily: builders pulls in the models layer.
    const { calculateInitialDueDate } = require('../tasks/core/builders');
    return calculateInitialDueDate(recurrence, timezone);
};

const parseWeekdayList = (list) => {
    const days = list
        .toLowerCase()
        .split(/\s*(?:,|\band\b|&)\s*/)
        .map((word) => WEEKDAYS[word.trim()])
        .filter((day) => day !== undefined);
    return [...new Set(days)].sort((a, b) => a - b);
};

const unitRecurrence = (unit, interval) => {
    const normalized = unit.toLowerCase().replace(/s$/, '');
    const type = { day: 'daily', week: 'weekly', month: 'monthly' }[normalized];
    return type
        ? { recurrence_type: type, recurrence_interval: interval }
        : null;
};

// Ordered most specific first; the first rule that matches wins.
const RECURRENCE_RULES = [
    {
        pattern: new RegExp(
            `\\bevery\\s+(first|second|third|fourth|last|1st|2nd|3rd|4th)\\s+(${WEEKDAY_PATTERN})(?:\\s+of\\s+(?:the\\s+)?month)?\\b`,
            'i'
        ),
        build: (m) => ({
            recurrence_type: 'monthly_weekday',
            recurrence_interval: 1,
            recurrence_weekday: WEEKDAYS[m[2].toLowerCase()],
            recurrence_week_of_month: ORDINALS[m[1].toLowerCase()],
        }),
    },
    {
        pattern: /\bevery\s+last\s+day(?:\s+of\s+(?:the\s+)?month)?\b/i,
        build: () => ({
            recurrence_type: 'monthly_last_day',
            recurrence_interval: 1,
        }),
    },
    {
        pattern:
            /\bevery\s+month\s+on\s+the\s+(\d{1,2})(?:st|nd|rd|th)?\b|\bevery\s+(\d{1,2})(?:st|nd|rd|th)\b/i,
        build: (m) => {
            const day = Number(m[1] || m[2]);
            if (day < 1 || day > 31) return null;
            return {
                recurrence_type: 'monthly',
                recurrence_interval: 1,
                recurrence_month_day: day,
            };
        },
    },
    {
        pattern: /\bevery\s+(?:weekday|workday)\b/i,
        build: () => ({
            recurrence_type: 'weekly',
            recurrence_interval: 1,
            recurrence_weekdays: [1, 2, 3, 4, 5],
        }),
    },
    {
        pattern: new RegExp(
            `\\bevery\\s+(${WEEKDAY_PATTERN}(?:\\s*(?:,|\\band\\b|&)\\s*${WEEKDAY_PATTERN})*)\\b`,
            'i'
        ),
        build: (m) => {
            const weekdays = parseWeekdayList(m[1]);
            if (weekdays.length === 0) return null;
            return {
                recurrence_type: 'weekly',
                recurrence_interval: 1,
                recurrence_weekdays: weekdays,
            };
        },
    },
    {
        pattern: /\bevery\s+(\d{1,3})\s+(days?|weeks?|months?)\b/i,
        build: (m) => {
            const interval = Number(m[1]);
            if (interval < 1) return null;
            return unitRecurrence(m[2], interval);
        },
    },
    {
        pattern: /\bevery\s+(other\s+)?(day|week|month)\b/i,
        build: (m) => unitRecurrence(m[2], m[1] ? 2 : 1),
    },
    {
        // Bare "daily" only at the end, so "write weekly report" stays a title.
        pattern: /\b(daily|weekly|monthly)[.!]?\s*$/i,
        build: (m) =>
            unitRecurrence(
                { daily: 'day', weekly: 'week', monthly: 'month' }[
                    m[1].toLowerCase()
                ],
                1
            ),
    },
];

const matchRecurrence = (masked, language) => {
    const rules = [...recurrenceRulesFor(language), ...RECURRENCE_RULES];
    for (const rule of rules) {
        const match = rule.pattern.exec(masked);
        const recurrence = match && rule.build(match);
        if (recurrence) {
            // Some rules take in the spaces around the words
            const words = match[0].trim();
            return {
                recurrence,
                index: match.index + match[0].indexOf(words),
                length: words.length,
            };
        }
    }
    return null;
};

// A first day of today is no use once its time has passed, so "every day at
// 9am" typed in the afternoon starts tomorrow.
const skipPastTime = (recurrence, date, time, timezone) => {
    const now = moment.tz(timezone);
    if (!time || `${date} ${time}` > now.format('YYYY-MM-DD HH:mm')) {
        return date;
    }
    const next = moment.utc(date).add(1, 'day');
    if (recurrence.recurrence_type === 'daily') {
        return next.format('YYYY-MM-DD');
    }
    const weekdays = recurrence.recurrence_weekdays;
    if (!weekdays?.length) return date;
    while (!weekdays.includes(next.day())) next.add(1, 'day');
    return next.format('YYYY-MM-DD');
};

// The user's language is tried first, then English. A time in the text is the
// time of every repeat ("every monday at 9am").
const parseRecurrence = (text, options = {}) => {
    const { timezone = 'UTC', language = null, ignorePhrases } = options;
    const masked = maskForDates(text, ignorePhrases);

    let found = matchRecurrence(masked, language);
    let time = null;
    if (!found) {
        // "Journal daily at 9am": "daily" only counts as the last word
        time = parseLoneTime(text, masked, options);
        found = time && matchRecurrence(maskSpan(masked, time.span), language);
        if (!found) return null;
    }
    const span = {
        index: found.index,
        text: text.substr(found.index, found.length),
    };
    time = time || parseLoneTime(text, maskSpan(masked, span), options);

    const { recurrence } = found;
    const first = firstOccurrence(recurrence, timezone);
    return {
        recurrence,
        date: skipPastTime(recurrence, first, time?.time, timezone),
        time: time?.time ?? null,
        ...withCuts(text, masked, [{ span }, ...(time ? [time] : [])]),
    };
};

// @Name or @"Full Name", only at the start of a word so emails never match.
const PERSON_PATTERN = new RegExp(
    `(^|\\s)@(?:(${QUOTED_NAME_NONEMPTY})|([^\\s"@]+))`,
    'u'
);
// A loop, not /[.,;:!?)]+$/, which takes quadratic time on a long run of
// punctuation that is not at the end.
const trimTrailingPunctuation = (value) => {
    let end = value.length;
    while (end > 0 && '.,;:!?)'.includes(value.charAt(end - 1))) end--;
    return value.slice(0, end);
};

const parsePersonRef = (text) => {
    const match = PERSON_PATTERN.exec(text);
    if (!match) return null;
    const name = trimTrailingPunctuation(
        match[2] ? readTokenName(match[2]) : match[3] || ''
    ).trim();
    if (!name) return null;
    const start = match.index + match[1].length;
    const raw = match[2] ? match[0].slice(match[1].length) : `@${name}`;
    return { name, text: raw, index: start };
};

// Every ~Area or ~"Full Name", only at the start of a word. Like @person a
// ~word is only a reference once it names a real area, so the caller picks
// the first one that does and the rest stay in the text.
const parseAreaRefs = (text) => {
    const pattern = new RegExp(
        `(^|\\s)~(?:(${QUOTED_NAME_NONEMPTY})|([^\\s"~]+))`,
        'gu'
    );
    const refs = [];
    let match;
    while ((match = pattern.exec(text)) !== null) {
        let name = (match[2] ? readTokenName(match[2]) : match[3] || '').trim();
        // Trailing sentence punctuation is not part of an unquoted name
        if (!match[2]) name = trimTrailingPunctuation(name);
        if (!name) continue;
        const raw = match[2] ? match[0].slice(match[1].length) : `~${name}`;
        refs.push({
            name,
            text: raw,
            index: match.index + match[1].length,
        });
    }
    return refs;
};

// Cut the given spans out of the text and collapse the leftover spacing.
const removeSpans = (text, spans) =>
    spans
        .filter(Boolean)
        .sort((a, b) => b.index - a.index)
        .reduce((result, span) => {
            const before = result.slice(0, span.index);
            const after = result.slice(span.index + span.text.length);
            // "Call mom tomorrow." keeps its full stop next to "mom"
            return /^\s*[.,;!?]/.test(after)
                ? before.trimEnd() + after.trimStart()
                : `${before} ${after}`;
        }, text)
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/ +\n/g, '\n')
        .replace(/\n +/g, '\n')
        .trim();

module.exports = {
    maskTokens,
    parseDueDate,
    parseRecurrence,
    parsePersonRef,
    parseAreaRefs,
    removeSpans,
};
