import {
    deviceTimeFormat,
    formatClock,
    formatHour,
    getTimeFormat,
    parseTimeInput,
    setTimeFormat,
} from '../timeFormat';

describe('timeFormat', () => {
    afterEach(() => setTimeFormat('24'));

    it('writes the same time in the chosen format', () => {
        setTimeFormat('24');
        expect(formatClock('14:30')).toBe('14:30');
        expect(formatClock('00:05')).toBe('00:05');
        expect(formatHour(9)).toBe('09:00');

        setTimeFormat('12');
        expect(formatClock('14:30')).toBe('2:30 PM');
        expect(formatClock('00:05')).toBe('12:05 AM');
        expect(formatClock('12:00')).toBe('12:00 PM');
        expect(formatHour(0)).toBe('12 AM');
        expect(formatHour(13)).toBe('1 PM');
    });

    it('follows the region of the device until something is chosen', () => {
        expect(deviceTimeFormat('en-US')).toBe('12');
        expect(deviceTimeFormat('de-DE')).toBe('24');
        setTimeFormat(null);
        expect(getTimeFormat()).toBe(deviceTimeFormat(navigator.language));
    });

    it.each([
        ['2:30 PM', '14:30'],
        ['2:30pm', '14:30'],
        ['230p', '14:30'],
        ['12 am', '00:00'],
        ['12pm', '12:00'],
        ['14:30', '14:30'],
        ['1430', '14:30'],
        ['9', '09:00'],
        ['13 pm', null],
        ['25:00', null],
        ['9:75', null],
        ['soon', null],
    ])('reads %s as %s', (typed, expected) => {
        expect(parseTimeInput(typed)).toBe(expected);
    });
});
