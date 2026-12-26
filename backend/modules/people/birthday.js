'use strict';

// Birthdays are kept as YYYY-MM-DD, or --MM-DD when the year is not known.

const moment = require('moment-timezone');

const PATTERN = /^(?:(\d{4})|-)-(\d{2})-(\d{2})$/;
const DAY = 'YYYY-MM-DD';

function parse(value) {
    const match = typeof value === 'string' ? PATTERN.exec(value) : null;
    if (!match) return null;
    const [, year, month, day] = match;
    // Any leap year will do to allow February 29 without a year.
    const date = moment.utc(`${year || 2000}-${month}-${day}`, DAY, true);
    if (!date.isValid()) return null;
    return {
        year: year ? Number(year) : null,
        month: Number(month),
        day: Number(day),
    };
}

function format({ year, month, day }) {
    const pad = (number) => String(number).padStart(2, '0');
    const head = year ? String(year).padStart(4, '0') : '-';
    const value = `${head}-${pad(month)}-${pad(day)}`;
    return parse(value) ? value : null;
}

// The day it falls on in a year. February 29 is kept on the 28th when the
// year has no 29th.
function dateIn(birthday, year) {
    const month = moment.utc([year, birthday.month - 1, 1]);
    return month.date(Math.min(birthday.day, month.daysInMonth())).format(DAY);
}

function ageOn(birthday, date) {
    if (!birthday.year) return null;
    const age = Number(date.slice(0, 4)) - birthday.year;
    return age > 0 ? age : null;
}

function next(birthday, today) {
    const year = Number(today.slice(0, 4));
    const thisYear = dateIn(birthday, year);
    return thisYear >= today ? thisYear : dateIn(birthday, year + 1);
}

// One entry per birthday between two days, both included.
function between(people, startDate, endDate) {
    const found = [];
    for (const person of people) {
        const birthday = parse(person.birthday);
        if (!birthday) continue;
        for (
            let year = Number(startDate.slice(0, 4));
            year <= Number(endDate.slice(0, 4));
            year++
        ) {
            const date = dateIn(birthday, year);
            const born = birthday.year === null || year >= birthday.year;
            if (born && date >= startDate && date <= endDate) {
                found.push({ person, date, age: ageOn(birthday, date) });
            }
        }
    }
    return found;
}

module.exports = { parse, format, next, ageOn, between };
