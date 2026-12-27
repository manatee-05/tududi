import {
    convertToUserTimezone,
    formatDate,
    formatTime,
    getIntlLocale,
} from './dateUtils';

const startOfDay = (date: Date): number =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

// When something happened, in the person's language: "5 min. ago", then
// "Today, 9:05 AM", "Yesterday, 9:05 AM" and the date. Inside a sentence,
// `inline` keeps the first word in lower case.
export const timeAgo = (
    value: string | Date,
    now = Date.now(),
    { inline = false } = {}
): string => {
    const date = new Date(value);
    const locale = getIntlLocale();
    const say = (amount: number, unit: Intl.RelativeTimeFormatUnit) =>
        new Intl.RelativeTimeFormat(locale, {
            numeric: 'auto',
            style: 'short',
        }).format(amount, unit);
    const capital = (text: string) =>
        inline
            ? text
            : text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);

    const minutes = Math.floor((now - date.getTime()) / 60000);
    if (minutes < 1) return capital(say(0, 'second'));
    if (minutes < 60) return say(-minutes, 'minute');

    const local = convertToUserTimezone(date);
    const days = Math.round(
        (startOfDay(convertToUserTimezone(new Date(now))) - startOfDay(local)) /
            86400000
    );
    return days < 2
        ? `${capital(say(-days, 'day'))}, ${formatTime(local)}`
        : formatDate(date, 'medium');
};
