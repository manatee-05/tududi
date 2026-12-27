import { formatTimeOfDay } from '../../utils/timeFormat';
import { getIntlLocale } from '../../utils/dateUtils';
import { timeAgo } from '../../utils/timeAgo';

export const formatDate = (value: string) =>
    new Date(value).toLocaleDateString(getIntlLocale(), {
        dateStyle: 'medium',
    });

export const formatDateTime = (value: string) =>
    `${formatDate(value)}, ${formatTimeOfDay(new Date(value))}`;

// How long ago or the time for today and yesterday, the date and time before
// that. Inside a sentence, `inline` keeps the first word in lower case.
export const formatWhen = (
    value: string,
    now = Date.now(),
    options: { inline?: boolean } = {}
) => {
    const age = now - new Date(value).getTime();
    return age < 0 || age >= 48 * 3600000
        ? formatDateTime(value)
        : timeAgo(value, now, options);
};

export const formatBytes = (bytes: number) => {
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let value = bytes;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit += 1;
    }
    const digits = unit > 1 && value < 10 ? 1 : 0;
    return `${value.toLocaleString(getIntlLocale(), { maximumFractionDigits: digits })} ${units[unit]}`;
};

export const formatUptime = (seconds: number) => {
    const format = (value: number, unit: 'day' | 'hour' | 'minute') =>
        new Intl.NumberFormat(getIntlLocale(), {
            style: 'unit',
            unit,
            unitDisplay: 'long',
        }).format(value);
    if (seconds >= 86400) return format(Math.floor(seconds / 86400), 'day');
    if (seconds >= 3600) return format(Math.floor(seconds / 3600), 'hour');
    return format(Math.max(1, Math.floor(seconds / 60)), 'minute');
};

// "Chrome on macOS"; null for something that is not a browser.
export const describeBrowser = (ua: string | null) => {
    if (!ua) return null;
    const pick = (list: [RegExp, string][]) =>
        list.find(([pattern]) => pattern.test(ua))?.[1] ?? null;
    const browser = pick([
        [/Edg\//, 'Edge'],
        [/Firefox\//, 'Firefox'],
        [/Chrome\//, 'Chrome'],
        [/Safari\//, 'Safari'],
    ]);
    const os = pick([
        [/iPhone|iPad/, 'iOS'],
        [/Android/, 'Android'],
        [/Mac OS X/, 'macOS'],
        [/Windows/, 'Windows'],
        [/Linux/, 'Linux'],
    ]);
    if (browser && os) return `${browser} on ${os}`;
    return browser || os;
};

export const personName = (user: {
    name?: string | null;
    surname?: string | null;
    email?: string | null;
}) =>
    [user.name, user.surname].filter(Boolean).join(' ') ||
    user.email ||
    'No name';
