import i18n from '../i18n';
import { formatDate, getIntlLocale } from './dateUtils';

const setDevice = (language: string) =>
    Object.defineProperty(navigator, 'language', {
        value: language,
        configurable: true,
    });

describe('formatDate', () => {
    const date = new Date(2026, 2, 15, 14, 30);
    const language = i18n.language;

    afterEach(() => {
        setDevice('en-US');
        i18n.language = language;
    });

    it('puts day and month in the order of the region of the device', () => {
        i18n.language = 'en';
        setDevice('en-US');
        expect(formatDate(date, 'dayMonth')).toBe('Mar 15');
        setDevice('en-GB');
        expect(formatDate(date, 'dayMonth')).toBe('15 Mar');
    });

    it('uses the language of the app when the device has another one', () => {
        i18n.language = 'de';
        setDevice('en-US');
        expect(getIntlLocale()).toBe('de');
        expect(formatDate(date, 'medium')).toBe('15.03.2026');
    });
});
