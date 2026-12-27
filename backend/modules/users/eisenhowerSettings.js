'use strict';

const { ValidationError } = require('../../shared/errors');
const { validateTagName } = require('../tags/validation');

const QUADRANTS = ['do_now', 'schedule', 'delegate', 'eliminate'];
const MAX_NAME_LENGTH = 40;
const MAX_TAGS = 10;
const MAX_DUE_DAYS = 365;

const isObject = (value) =>
    Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function cleanTags(raw) {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw)) {
        throw new ValidationError('Eisenhower tags must be a list of names.');
    }
    const byName = new Map();
    raw.forEach((name) => {
        const valid = validateTagName(name);
        const key = valid.toLowerCase();
        if (!byName.has(key)) byName.set(key, valid);
    });
    if (byName.size > MAX_TAGS) {
        throw new ValidationError(
            `An Eisenhower rule can hold at most ${MAX_TAGS} tags.`
        );
    }
    return [...byName.values()];
}

function wholeNumber(value, max, message) {
    if (value === undefined || value === null) return null;
    if (!Number.isInteger(value) || value < 0 || value > max) {
        throw new ValidationError(message);
    }
    return value;
}

function cleanQuadrants(raw) {
    if (raw === undefined || raw === null) return {};
    if (!isObject(raw)) {
        throw new ValidationError('Eisenhower categories must be an object.');
    }
    const clean = {};
    for (const key of QUADRANTS) {
        if (!isObject(raw[key])) continue;
        const { name, color } = raw[key];
        const entry = {};
        if (typeof name === 'string' && name.trim()) {
            if (name.trim().length > MAX_NAME_LENGTH) {
                throw new ValidationError(
                    `A category name can be at most ${MAX_NAME_LENGTH} characters.`
                );
            }
            entry.name = name.trim();
        }
        if (typeof color === 'string' && color) {
            if (!/^#[0-9a-f]{6}$/i.test(color)) {
                throw new ValidationError(
                    'A category color must look like #1d4ed8.'
                );
            }
            entry.color = color;
        }
        if (Object.keys(entry).length > 0) clean[key] = entry;
    }
    return clean;
}

// The Eisenhower matrix: names and colors of the four categories, and what
// makes a task urgent or important. Null goes back to the defaults.
function sanitizeEisenhower(raw) {
    if (raw === null) return null;
    if (!isObject(raw) || !isObject(raw.urgent) || !isObject(raw.important)) {
        throw new ValidationError(
            'Eisenhower settings need an urgent and an important rule.'
        );
    }
    const urgent = {
        tags: cleanTags(raw.urgent.tags),
        due_within_days: wholeNumber(
            raw.urgent.due_within_days,
            MAX_DUE_DAYS,
            `due_within_days must be a whole number from 0 to ${MAX_DUE_DAYS}.`
        ),
    };
    const important = {
        tags: cleanTags(raw.important.tags),
        min_priority: wholeNumber(
            raw.important.min_priority,
            2,
            'min_priority must be 0, 1 or 2.'
        ),
    };
    if (urgent.tags.length === 0 && urgent.due_within_days === null) {
        throw new ValidationError('Choose a tag or due date for urgent tasks.');
    }
    if (important.tags.length === 0 && important.min_priority === null) {
        throw new ValidationError(
            'Choose a priority or tag for important tasks.'
        );
    }
    const urgentNames = urgent.tags.map((name) => name.toLowerCase());
    if (important.tags.some((n) => urgentNames.includes(n.toLowerCase()))) {
        throw new ValidationError(
            'A tag can mark a task as urgent or important, not both.'
        );
    }
    return { quadrants: cleanQuadrants(raw.quadrants), urgent, important };
}

module.exports = { sanitizeEisenhower };
