import { useSyncExternalStore } from 'react';

// How times of day are written across the app. Values stay in 24-hour HH:mm
// everywhere else: in the API, in storage and in exports.

export type TimeFormat = '12' | '24';

// What the device's region uses, for people who have not chosen.
export const deviceTimeFormat = (locale?: string): TimeFormat => {
    const { hour12 } = new Intl.DateTimeFormat(locale ?? navigator.language, {
        hour: 'numeric',
    }).resolvedOptions();
    return hour12 ? '12' : '24';
};

let chosen: TimeFormat | null = null;
const listeners = new Set<() => void>();

export const setTimeFormat = (value: string | null | undefined): void => {
    const next = value === '12' || value === '24' ? value : null;
    if (next === chosen) return;
    chosen = next;
    listeners.forEach((listener) => listener());
};

export const getTimeFormat = (): TimeFormat => chosen ?? deviceTimeFormat();

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

// For components that must redraw when the setting changes.
export const useTimeFormat = (): TimeFormat =>
    useSyncExternalStore(subscribe, getTimeFormat);

const pad = (value: number) => String(value).padStart(2, '0');

export const formatHourMinute = (hours: number, minutes: number): string => {
    // The end of a day is minute 1440, written as 24:00 or 12:00 AM.
    if (getTimeFormat() === '24') return `${pad(hours)}:${pad(minutes)}`;
    const suffix = hours % 24 < 12 ? 'AM' : 'PM';
    return `${hours % 12 || 12}:${pad(minutes)} ${suffix}`;
};

// "14:30" from the API, as the person reads it. Anything else is unchanged.
export const formatClock = (time: string): string => {
    const match = /^(\d{1,2}):(\d{2})/.exec(time);
    return match ? formatHourMinute(Number(match[1]), Number(match[2])) : time;
};

export const formatTimeOfDay = (date: Date): string =>
    formatHourMinute(date.getHours(), date.getMinutes());

// A label for a whole hour on a time grid: "2 PM" or "14:00".
export const formatHour = (hour: number): string =>
    getTimeFormat() === '24'
        ? `${pad(hour)}:00`
        : `${hour % 12 || 12} ${hour % 24 < 12 ? 'AM' : 'PM'}`;

// Reads what a person types for a time, in either format: "2:30 pm", "230p",
// "14:30", "9". Returns HH:mm, or null when it is not a time.
export const parseTimeInput = (text: string): string | null => {
    const match = /^(\d{1,2})(?:[:.h ]?(\d{2}))?\s*(a|p)?\.?(?:m\.?)?$/i.exec(
        text.trim()
    );
    if (!match) return null;
    let hours = Number(match[1]);
    const minutes = Number(match[2] ?? 0);
    const half = match[3]?.toLowerCase();
    if (minutes > 59) return null;
    if (half) {
        if (hours < 1 || hours > 12) return null;
        hours = (hours % 12) + (half === 'p' ? 12 : 0);
    }
    return hours > 23 ? null : `${pad(hours)}:${pad(minutes)}`;
};
