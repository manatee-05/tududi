import { formatTimeOfDay } from '../../utils/timeFormat';
import { getIntlLocale } from '../../utils/dateUtils';

export const formatDate = (value: string) =>
    new Date(value).toLocaleDateString(getIntlLocale(), {
        dateStyle: 'medium',
    });

export const formatDateTime = (value: string) =>
    `${formatDate(value)}, ${formatTimeOfDay(new Date(value))}`;

// Minutes for the last hour, the date and time before that.
export const formatWhen = (value: string, now = Date.now()) => {
    const minutes = Math.round((now - new Date(value).getTime()) / 60000);
    if (minutes < 0 || minutes >= 60) return formatDateTime(value);
    return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(
        -minutes,
        'minute'
    );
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
        new Intl.NumberFormat(undefined, {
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
