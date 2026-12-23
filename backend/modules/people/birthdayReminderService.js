'use strict';

const moment = require('moment-timezone');
const { Notification } = require('../../models');
const peopleRepository = require('./repository');
const { parse, next, ageOn } = require('./birthday');
const { logError } = require('../../services/logService');
const { getSafeTimezone } = require('../../utils/timezone-utils');
const {
    shouldSendInAppNotification,
    deliverySources,
} = require('../../utils/notificationPreferences');

// Nobody needs to hear about a birthday in the middle of the night.
const FROM_HOUR = 8;

function whenText(daysLeft, date) {
    if (daysLeft === 0) return 'today';
    if (daysLeft === 1) return 'tomorrow';
    return `on ${moment.utc(date).format('dddd, MMMM D')}`;
}

// Reminds once per birthday, from the chosen number of days before it. A
// person added later than that is still caught.
async function checkBirthdayReminders(now = new Date()) {
    let sent = 0;
    for (const person of await peopleRepository.findBirthdaysToRemind()) {
        try {
            const user = person.User;
            const birthday = parse(person.birthday);
            if (!user || !birthday) continue;

            const local = moment(now).tz(getSafeTimezone(user.timezone));
            if (local.hour() < FROM_HOUR) continue;
            const today = local.format('YYYY-MM-DD');
            const date = next(birthday, today);
            const daysLeft = moment.utc(date).diff(moment.utc(today), 'days');
            if (daysLeft > user.birthday_reminder_days) continue;
            if (person.birthday_reminded_for === date) continue;

            await person.update({ birthday_reminded_for: date });
            if (!shouldSendInAppNotification(user, 'birthdays')) continue;

            const age = ageOn(birthday, date);
            await Notification.createNotification({
                userId: user.id,
                type: 'reminder',
                title: 'Birthday',
                message: `${person.name}'s birthday is ${whenText(daysLeft, date)}.${age ? ` Turning ${age}.` : ''}`,
                sources: deliverySources(user, 'birthdays'),
                data: { personUid: person.uid, reason: 'birthday' },
                sentAt: now,
            });
            sent++;
        } catch (error) {
            logError(`Birthday reminder for person ${person.id} failed`, error);
        }
    }
    return { remindersSent: sent };
}

module.exports = { checkBirthdayReminders };
