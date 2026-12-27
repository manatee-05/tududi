jest.mock('../../i18n', () => ({
    __esModule: true,
    default: { language: 'en' },
}));

import { timeAgo } from '../timeAgo';

const now = new Date(2026, 5, 20, 12, 0).getTime();
const ago = (minutes: number) => timeAgo(new Date(now - minutes * 60000), now);

describe('timeAgo', () => {
    it('says how long ago something was, and the date after a week', () => {
        expect(ago(0)).toBe('now');
        expect(ago(5)).toBe('5 min. ago');
        expect(ago(120)).toBe('2 hr. ago');
        expect(ago(24 * 60)).toBe('yesterday');
        expect(ago(10 * 24 * 60)).toBe('Jun 10, 2026');
    });
});
