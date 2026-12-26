'use strict';

const peopleRepository = require('./repository');
const { between } = require('./birthday');

const FEED_UID = 'birthdays';
const COLOR = '#c2417c';

// Birthdays in the shape calendar events have, so every page that shows
// events shows these too.
async function eventsBetween(userId, startDate, endDate) {
    const people = await peopleRepository.findWithBirthday(userId);
    return between(people, startDate, endDate).map(({ person, date, age }) => ({
        uid: `birthday-${person.uid}`,
        title: `${person.name}: birthday${age ? ` (${age})` : ''}`,
        date,
        all_day: true,
        start: date,
        end: date,
        start_minute: null,
        end_minute: null,
        busy: false,
        location: null,
        source: 'birthday',
        person_uid: person.uid,
        person_name: person.name,
        can_edit: false,
        feed_uid: FEED_UID,
        feed_name: 'Birthdays',
        color: COLOR,
    }));
}

const hasAny = async (userId) =>
    (await peopleRepository.findWithBirthday(userId)).length > 0;

// Google writes birthdays of contacts into a calendar of its own. The ones
// of people who are here as well would show twice.
function withoutDuplicates(googleEvents, birthdays) {
    return googleEvents.filter(
        (event) =>
            !event.is_birthday ||
            !birthdays.some(
                (birthday) =>
                    birthday.date === event.date &&
                    (event.title || '')
                        .toLowerCase()
                        .includes(birthday.person_name.toLowerCase())
            )
    );
}

module.exports = { eventsBetween, hasAny, withoutDuplicates };
