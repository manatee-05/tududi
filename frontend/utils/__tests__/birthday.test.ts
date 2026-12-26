import {
    ageOf,
    EMPTY_BIRTHDAY,
    formatBirthday,
    joinBirthday,
    parseBirthday,
} from '../birthday';

jest.mock('../../i18n', () => ({
    __esModule: true,
    default: { language: 'en' },
}));

describe('birthdays', () => {
    it('reads and writes one with and without a year', () => {
        for (const value of ['1990-03-05', '--02-29']) {
            expect(joinBirthday(parseBirthday(value))).toBe(value);
        }
        expect(parseBirthday(null)).toEqual(EMPTY_BIRTHDAY);
        expect(joinBirthday(EMPTY_BIRTHDAY)).toBe('');
    });

    it('refuses dates that do not exist, are half filled in or lie ahead', () => {
        const next = String(new Date().getFullYear() + 1);
        for (const [year, month, day] of [
            ['2023', '2', '29'],
            ['', '4', '31'],
            ['1990', '', ''],
            ['', '4', ''],
            ['90', '4', '1'],
            [next, '1', '1'],
        ]) {
            expect(joinBirthday({ year, month, day })).toBeNull();
        }
    });

    it('shows the year only when it is known', () => {
        expect(formatBirthday('1990-03-05')).toMatch(/March.*1990|1990.*March/);
        expect(formatBirthday('--03-05')).not.toMatch(/\d{4}/);
    });

    it('counts a birthday from the day itself', () => {
        expect(ageOf('1990-03-05', new Date(2026, 2, 4))).toBe(35);
        expect(ageOf('1990-03-05', new Date(2026, 2, 5))).toBe(36);
        expect(ageOf('--03-05')).toBeNull();
    });
});
