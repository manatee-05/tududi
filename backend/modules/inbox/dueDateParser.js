'use strict';

// Due dates and times in typed text: "tomorrow at 3pm", "at 5", "friday",
// "in 2 hours". chrono finds the candidates; this file decides which of them
// are really a due date, guesses AM or PM the way a person would, and says
// which words leave the title. Positions are always reported against the
// original text.

const chrono = require('chrono-node');
const moment = require('moment-timezone');
const { QUOTED_NAME } = require('./quotedName');
const {
    dateParserFor,
    dateLeadPatternFor,
    isLocalizedDateNoise,
} = require('./nlpLocales');

// Bare words chrono reads as dates but that are usually just words.
const AMBIGUOUS_DATE_WORDS = new Set(['sun', 'sat', 'wed', 'mar', 'may']);

// Words that only introduce a due date ("until next thursday", "due by fri")
const DATE_LEAD_PATTERN =
    /(^|\s)((?:due\s+(?:by|on|before|at)|due|until|till|by|before)\s+)$/i;
// "at noon", "tomorrow @ 3pm": chrono leaves these words out of its match.
const TIME_LEAD_PATTERN =
    /(^|\s)((?:(?:due\s+)?(?:at|by|before|until|till|around)|due|@)\s+)$/i;
// "Book a table for friday", but not "Look for friday tickets"
const TRAILING_LEAD_PATTERN = /(^|\s)((?:for|on)\s+)$/i;

// "at 5" is a time at the end of the text or before one of these words. In
// "look at 5 apartments" it is not.
const AFTER_BARE_HOUR =
    /^\s*(?:$|[,.;:!?()-]|(?:on|in|with|from|for|to|at|by|before|after|near|and|about|due|sharp|every|daily|weekly|monthly|today|tonight|tomorrow|tmr|next|this|(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)(?![a-z]))/i;
const BARE_HOUR =
    /(?:^|\s)(?:at|@)\s+\d{1,4}(?![\d:/])(?!\.\d)(?!\s*(?:[ap]\.?m\b|[ap]\.m|o['’]clock|h\b))/gi;

// Right after a day it is always a time: "friday at 5 pay the bill"
const DAY_BEFORE =
    /(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day|morning|afternoon|evening|night|\d{4}|\d\/\d{1,2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?)\s*,?$/i;

const blank = (length) => ' '.repeat(length);

// Replace #tags, +projects, @people, ~areas and URLs with spaces of equal
// length so the date parsers never match inside them and indexes stay aligned.
const TOKEN_PATTERN = new RegExp(
    `https?:\\/\\/\\S+|(^|\\s)([#+@~](?:${QUOTED_NAME}|\\S+))`,
    'g'
);
const maskTokens = (text) =>
    text.replace(TOKEN_PATTERN, (match, lead = '') =>
        match.startsWith('http')
            ? blank(match.length)
            : lead + blank(match.length - lead.length)
    );

const maskSpan = (text, span) =>
    text.slice(0, span.index) +
    blank(span.text.length) +
    text.slice(span.index + span.text.length);

// Phrases the person chose to keep as plain text.
const maskPhrases = (text, phrases = []) =>
    phrases.filter(Boolean).reduce((masked, phrase) => {
        const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return masked.replace(
            new RegExp(
                `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`,
                'giu'
            ),
            (match) => blank(match.length)
        );
    }, text);

const maskBareNumbers = (masked, text) =>
    masked.replace(BARE_HOUR, (match, offset) => {
        const end = offset + match.length;
        const nextToken = text.slice(end).trimStart().charAt(0);
        return DAY_BEFORE.test(masked.slice(0, offset)) ||
            AFTER_BARE_HOUR.test(masked.slice(end)) ||
            '#+@~'.includes(nextToken)
            ? match
            : blank(match.length);
    });

// Text ready for the date parsers, the same length as the original.
const maskForDates = (text, ignorePhrases) =>
    maskBareNumbers(maskPhrases(maskTokens(text), ignorePhrases), text);

const hasDay = (result) =>
    result.start.isCertain('day') || result.start.isCertain('weekday');
const hasTime = (result) => result.start.isCertain('hour');
const hasDigit = (value) => /\d/.test(value);

const isNoise = (result, masked) => {
    const phrase = result.text.trim();
    if (AMBIGUOUS_DATE_WORDS.has(phrase.toLowerCase())) return true;
    // "tomorrow's agenda", "Friday's report"
    if (/^['’]s(?![a-z])/i.test(masked.slice(result.index + phrase.length)))
        return true;
    const tags = result.tags();
    if (tags.has('casualReference/now')) return true;
    // A length of time, not a moment: "fix the 5 min timer", "3 days trip"
    if (
        tags.has('result/relativeDate') &&
        /^\d+(?:[.,]\d+)?\s*\p{L}+\.?$/u.test(phrase)
    )
        return true;
    // "Midnight Library" is a book; "at midnight" is a time
    return (
        !hasDay(result) &&
        !hasDigit(phrase) &&
        !/^(?:at|by|before|until)\s/i.test(phrase) &&
        !TIME_LEAD_PATTERN.test(masked.slice(0, result.index))
    );
};

// The candidates in the user's language, then the ones in English.
const findCandidates = (
    masked,
    { referenceDate, timezone, language, dayFirst }
) => {
    const reference = {
        instant: referenceDate,
        timezone: moment.tz(referenceDate, timezone).utcOffset(),
    };
    const parse = (parser) =>
        parser
            .parse(masked, reference, { forwardDate: true })
            .filter((result) => hasDay(result) || hasTime(result));

    const sets = [];
    const localized = dateParserFor(language);
    if (localized) {
        sets.push({
            results: parse(localized).filter(
                (result) => !isLocalizedDateNoise(language, masked, result)
            ),
            leadPattern: dateLeadPatternFor(language) || DATE_LEAD_PATTERN,
            english: false,
        });
    }
    sets.push({
        results: parse(dayFirst ? chrono.en.GB : chrono.casual).filter(
            (result) => !isNoise(result, masked)
        ),
        leadPattern: DATE_LEAD_PATTERN,
        english: true,
    });
    return sets;
};

const lastMatching = (sets, matches) => {
    for (const set of sets) {
        const found = set.results.filter(matches);
        if (found.length > 0) {
            return { ...set, result: found[found.length - 1] };
        }
    }
    return null;
};

const pad = (value, length = 2) => String(value).padStart(length, '0');

const isPast = (date, time, { referenceDate, timezone }) =>
    `${date} ${time}` <=
    moment.tz(referenceDate, timezone).format('YYYY-MM-DD HH:mm');

// The time in a match as HH:mm. On a 12-hour clock "at 3" means 3 PM: a bare
// 1 to 6 is the afternoon unless it is written 03 or says morning.
const readTime = ({ result, english }, { timeFormat }) => {
    let hour = result.start.get('hour');
    const minute = result.start.get('minute') ?? 0;
    if (
        english &&
        timeFormat !== '24' &&
        hour >= 1 &&
        hour <= 6 &&
        !result.start.isCertain('meridiem') &&
        !/\b0\d|morning/i.test(result.text)
    ) {
        hour += 12;
    }
    return `${pad(hour)}:${pad(minute)}`;
};

const readDate = ({ result }) =>
    [
        pad(result.start.get('year'), 4),
        pad(result.start.get('month')),
        pad(result.start.get('day')),
    ].join('-');

// Date and time of a match that names a day.
const readDayMatch = (match, options) => {
    const { result, english } = match;
    let date = readDate(match);
    if (!hasTime(result)) return { date, time: null };

    let time = readTime(match, options);
    const today = moment
        .tz(options.referenceDate, options.timezone)
        .format('YYYY-MM-DD');
    // "friday at 5", typed on a Friday morning, is this afternoon. chrono
    // read it as 5 AM and moved it a week ahead.
    const weekBefore = moment
        .utc(date)
        .subtract(7, 'days')
        .format('YYYY-MM-DD');
    if (
        weekBefore === today &&
        !result.start.isCertain('day') &&
        !/\bnext\b/i.test(result.text) &&
        !isPast(today, time, options)
    ) {
        date = today;
    }
    // "today at 8", typed after 8 in the morning, is the evening.
    const hour = Number(time.slice(0, 2));
    if (
        english &&
        options.timeFormat !== '24' &&
        date === today &&
        hour >= 1 &&
        hour < 12 &&
        !result.start.isCertain('meridiem') &&
        !/\b0\d|morning|\bin\b|\blater\b/i.test(result.text) &&
        isPast(date, time, options)
    ) {
        const evening = `${pad(hour + 12)}${time.slice(2)}`;
        if (!isPast(date, evening, options)) time = evening;
    }
    return { date, time };
};

// The words to report for a match: the match plus the word introducing it.
const phraseSpan = (text, masked, { result, leadPattern }) => {
    const before = masked.slice(0, result.index);
    const after = masked.slice(result.index + result.text.length);
    const startsWithTime =
        hasTime(result) && !/^[a-z]+day|^to|^next/i.test(result.text);
    const lead =
        leadPattern.exec(before) ||
        (startsWithTime && TIME_LEAD_PATTERN.exec(before)) ||
        (!after.trim() && TRAILING_LEAD_PATTERN.exec(before));
    const index = lead ? lead.index + lead[1].length : result.index;
    return {
        index,
        text: text.slice(index, result.index + result.text.length),
    };
};

// What to cut from the title: the phrase plus the brackets, comma, colon or
// dash that would be left pointing at nothing.
const cutSpan = (text, span) => {
    let start = span.index;
    let end = start + span.text.length;
    const before = () => text.slice(0, start);
    const after = () => text.slice(end);

    const open = /[([]\s*$/.exec(before());
    const close = /^\s*[)\]]/.exec(after());
    if (open && close) {
        start = open.index;
        end += close[0].length;
    }
    const rest = maskTokens(text).slice(end);
    if (!before().trim()) {
        const separator = /^\s*[:,;–—-]+\s+/.exec(after());
        if (separator) end += separator[0].length;
    } else if (/^\s*[.!?]*\s*$/.test(rest) || /^\s*[,;]/.test(rest)) {
        const separator = /\s*(?:[,;:]|\s[–—-]+)\s*$/.exec(
            text.slice(Math.max(0, start - 20), start)
        );
        if (separator) start -= separator[0].length;
    }
    return { index: start, text: text.slice(start, end) };
};

// A due date cannot hold an end, so a range sets it from its start and stays
// in the title. Of "3-4pm tomorrow" only "tomorrow" is cut.
const TIME_RANGE =
    /(?:\bfrom\s+)?\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\s*(?:-|–|—|to|until|till)\s*\d{1,2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?/i;
const cutsFor = (text, { match, span }) => {
    if (!match?.result.end) return [cutSpan(text, span)];
    const range = hasTime(match.result) && TIME_RANGE.exec(span.text);
    if (!range) return [];
    const end = range.index + range[0].length;
    return [
        { index: span.index, text: span.text.slice(0, range.index) },
        { index: span.index + end, text: span.text.slice(end) },
    ].filter((part) => part.text.trim());
};

// chrono reads across a blanked #tag, link or ignored phrase ("tomorrow
// @maria at 3pm"). Those words are not part of the date.
const withoutMasked = (text, masked, part) => {
    const pieces = [];
    for (const word of part.span.text.matchAll(/\S+/g)) {
        const index = part.span.index + word.index;
        if (!masked.slice(index, index + word[0].length).trim()) {
            pieces.push(null);
            continue;
        }
        const last = pieces[pieces.length - 1];
        if (last) last.text = text.slice(last.index, index + word[0].length);
        else pieces.push({ index, text: word[0] });
    }
    return pieces.filter(Boolean).map((span) => ({ ...part, span }));
};

const withCuts = (text, masked, givenParts) => {
    const parts = givenParts.flatMap((part) =>
        withoutMasked(text, masked, part)
    );
    const ordered = [...parts].sort((a, b) => a.span.index - b.span.index);
    return {
        text: ordered.map(({ span }) => span.text).join(' '),
        phrases: ordered.map(({ span }) => span.text),
        index: ordered[0].span.index,
        cuts: ordered.flatMap((part) => cutsFor(text, part)),
    };
};

const defaults = (options) => ({
    referenceDate: new Date(),
    timezone: 'UTC',
    language: null,
    timeFormat: '12',
    dayFirst: false,
    ignorePhrases: [],
    ...options,
});

// A time with no day next to it ("at 3pm"), or null.
const findLoneTime = (masked, options) =>
    lastMatching(
        findCandidates(masked, options),
        (result) => hasTime(result) && !hasDay(result)
    );

// Dates are read in the user's language first, then in English. Of several
// dates the last one wins. A time elsewhere in the text joins the date, and a
// time with no date is the next time the clock shows it.
const parseDueDate = (text, givenOptions = {}) => {
    const options = defaults(givenOptions);
    const masked = maskForDates(text, options.ignorePhrases);
    const sets = findCandidates(masked, options);

    const day = lastMatching(sets, hasDay);
    if (day) {
        const parts = [{ match: day, span: phraseSpan(text, masked, day) }];
        let { date, time } = readDayMatch(day, options);
        if (!time) {
            const lone = findLoneTime(maskSpan(masked, parts[0].span), options);
            if (lone) {
                time = readTime(lone, options);
                parts.push({
                    match: lone,
                    span: phraseSpan(text, masked, lone),
                });
            }
        }
        return { date, time, ...withCuts(text, masked, parts) };
    }

    const lone = findLoneTime(masked, options);
    if (!lone) return null;
    const time = readTime(lone, options);
    const today = moment.tz(options.referenceDate, options.timezone);
    const date = (
        isPast(today.format('YYYY-MM-DD'), time, options)
            ? today.clone().add(1, 'day')
            : today
    ).format('YYYY-MM-DD');
    return {
        date,
        time,
        ...withCuts(text, masked, [
            { match: lone, span: phraseSpan(text, masked, lone) },
        ]),
    };
};

// The time that goes with a repeat ("every monday at 9am"), or null.
const parseLoneTime = (text, masked, givenOptions = {}) => {
    const options = defaults(givenOptions);
    const match = findLoneTime(masked, options);
    return (
        match && {
            time: readTime(match, options),
            match,
            span: phraseSpan(text, masked, match),
        }
    );
};

module.exports = {
    maskTokens,
    maskForDates,
    maskSpan,
    parseDueDate,
    parseLoneTime,
    withCuts,
};
