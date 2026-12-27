import { formatDate, getIntlLocale } from './dateUtils';

// "5 min. ago" in the person's language, and the date after a week.
export const timeAgo = (value: string | Date, now = Date.now()): string => {
    const date = new Date(value);
    const minutes = Math.floor((now - date.getTime()) / 60000);
    const relative = new Intl.RelativeTimeFormat(getIntlLocale(), {
        numeric: 'auto',
        style: 'short',
    });
    if (minutes < 1) return relative.format(0, 'second');
    if (minutes < 60) return relative.format(-minutes, 'minute');
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return relative.format(-hours, 'hour');
    const days = Math.floor(hours / 24);
    return days < 7
        ? relative.format(-days, 'day')
        : formatDate(date, 'medium');
};
