jest.mock('../../i18n', () => ({
    __esModule: true,
    default: { language: 'en' },
}));

import { timeAgo } from '../timeAgo';

const now = new Date(2026, 5, 20, 12, 0).getTime();
const ago = (minutes: number) => timeAgo(new Date(now - minutes * 60000), now);

describe('timeAgo', () => {
    it('says how long ago something was, then the day and time, then the date', () => {
        expect(ago(0)).toBe('Now');
        expect(ago(5)).toBe('5 min. ago');
        expect(ago(120)).toMatch(/^Today, 10:00/);
        expect(ago(24 * 60)).toMatch(/^Yesterday, 12:00/);
        expect(ago(10 * 24 * 60)).toBe('Jun 10, 2026');
        expect(
            timeAgo(new Date(now - 24 * 60 * 60000), now, { inline: true })
        ).toMatch(/^yesterday, /);
    });
});
