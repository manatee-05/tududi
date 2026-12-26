import { getIntlLocale } from './dateUtils';

// Birthdays are kept as YYYY-MM-DD, or --MM-DD when the year is not known.
export interface BirthdayParts {
    year: string;
    month: string;
    day: string;
}

const PATTERN = /^(?:(\d{4})|-)-(\d{2})-(\d{2})$/;

export const EMPTY_BIRTHDAY: BirthdayParts = { year: '', month: '', day: '' };

export const parseBirthday = (value?: string | null): BirthdayParts => {
    const match = PATTERN.exec(value ?? '');
    if (!match) return EMPTY_BIRTHDAY;
    return {
        year: match[1] ?? '',
        month: String(Number(match[2])),
        day: String(Number(match[3])),
    };
};

// Empty when nothing is filled in, and null when it is not a real date.
export const joinBirthday = ({
    year,
    month,
    day,
}: BirthdayParts): string | null => {
    if (!year && !month && !day) return '';
    if (!month || !day || (year && !/^[12]\d{3}$/.test(year))) return null;
    // Any leap year will do to allow February 29 without a year.
    const date = new Date(Number(year || 2000), Number(month) - 1, Number(day));
    if (date.getMonth() !== Number(month) - 1) return null;
    if (year && date > new Date()) return null;
    return `${year || '-'}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
};

export const monthNames = (): string[] =>
    Array.from({ length: 12 }, (_, month) =>
        new Date(2000, month, 1).toLocaleDateString(getIntlLocale(), {
            month: 'long',
        })
    );

export const formatBirthday = (value: string): string => {
    const { year, month, day } = parseBirthday(value);
    return new Date(
        Number(year || 2000),
        Number(month) - 1,
        Number(day)
    ).toLocaleDateString(getIntlLocale(), {
        month: 'long',
        day: 'numeric',
        ...(year ? { year: 'numeric' } : {}),
    });
};

// Null when the year is not known.
export const ageOf = (value: string, today = new Date()): number | null => {
    const { year, month, day } = parseBirthday(value);
    if (!year) return null;
    const hadBirthday =
        today.getMonth() + 1 > Number(month) ||
        (today.getMonth() + 1 === Number(month) &&
            today.getDate() >= Number(day));
    return today.getFullYear() - Number(year) - (hadBirthday ? 0 : 1);
};
