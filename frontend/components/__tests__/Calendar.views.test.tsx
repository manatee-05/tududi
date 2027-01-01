import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import CalendarDayView from '../Calendar/CalendarDayView';
import CalendarWeekView from '../Calendar/CalendarWeekView';

jest.mock('react-i18next', () => {
    const value = { t: (key: string, fallback?: string) => fallback ?? key };
    return { useTranslation: () => value };
});

jest.mock('../../i18n', () => ({ __esModule: true, default: {} }));

jest.mock('../../utils/dailyPlanService', () => ({
    fetchDayHours: jest.fn().mockResolvedValue({ start: 540, end: 1080 }),
}));

jest.mock('../../utils/profileService', () => ({
    getFirstDayOfWeek: jest.fn().mockResolvedValue(1),
    getLocaleFirstDayOfWeek: jest.fn().mockReturnValue(1),
}));

const event = (
    id: string,
    title: string,
    start: Date,
    end: Date,
    color = '#3b82f6'
) => ({
    id,
    title,
    start,
    end,
    type: 'event' as const,
    color,
});

const day = new Date(2026, 8, 24);

describe('Calendar view event durations', () => {
    it('renders a longer event taller than a short event in the day view', () => {
        render(
            <CalendarDayView
                currentDate={day}
                events={[
                    event(
                        'a',
                        'Long event',
                        new Date(2026, 8, 24, 9, 0),
                        new Date(2026, 8, 24, 10, 45)
                    ),
                    event(
                        'b',
                        'Short event',
                        new Date(2026, 8, 24, 11, 0),
                        new Date(2026, 8, 24, 11, 15)
                    ),
                ]}
            />
        );

        const long = screen.getByTitle(/Long event/);
        const short = screen.getByTitle(/Short event/);

        expect(parseFloat(long.style.height)).toBeGreaterThan(
            parseFloat(short.style.height)
        );
    });

    it('renders a longer event taller than a short event in the week view', async () => {
        render(
            <CalendarWeekView
                currentDate={day}
                events={[
                    event(
                        'a',
                        'Long event',
                        new Date(2026, 8, 24, 9, 0),
                        new Date(2026, 8, 24, 10, 45)
                    ),
                    event(
                        'b',
                        'Short event',
                        new Date(2026, 8, 24, 11, 0),
                        new Date(2026, 8, 24, 11, 15)
                    ),
                ]}
            />
        );

        const long = await screen.findByTitle(/Long event/);
        const short = await screen.findByTitle(/Short event/);

        expect(parseFloat(long.style.height)).toBeGreaterThan(
            parseFloat(short.style.height)
        );
    });

    it('does not overlap adjacent non-overlapping events in the day view', () => {
        render(
            <CalendarDayView
                currentDate={day}
                events={[
                    event(
                        'a',
                        'First Week',
                        new Date(2026, 8, 24, 9, 0),
                        new Date(2026, 8, 24, 10, 0)
                    ),
                    event(
                        'b',
                        'Second Week',
                        new Date(2026, 8, 24, 11, 0),
                        new Date(2026, 8, 24, 12, 0)
                    ),
                ]}
            />
        );

        const first = screen.getByTitle(/First/);
        const second = screen.getByTitle(/Second/);

        const firstBottom =
            parseFloat(first.style.top) + parseFloat(first.style.height);
        const secondTop = parseFloat(second.style.top);

        expect(firstBottom).toBeLessThanOrEqual(secondTop);
    });

    it('clamps an event ending at midnight of the next day to the end of the grid', () => {
        render(
            <CalendarDayView
                currentDate={day}
                events={[
                    event(
                        'a',
                        'Late event',
                        new Date(2026, 8, 24, 23, 0),
                        new Date(2026, 8, 25, 0, 0)
                    ),
                ]}
            />
        );

        const late = screen.getByTitle(/Late event/);

        const bottom =
            parseFloat(late.style.top) + parseFloat(late.style.height);

        expect(bottom).toBe(24 * 48);
    });

    it('positions a 2.5 hour event across the correct pitch in the day view', () => {
        render(
            <CalendarDayView
                currentDate={day}
                events={[
                    event(
                        'a',
                        'Two and a half',
                        new Date(2026, 8, 24, 11, 0),
                        new Date(2026, 8, 24, 13, 30)
                    ),
                ]}
            />
        );

        const el = screen.getByTitle(/Two and a half/);

        expect(parseFloat(el.style.top)).toBe(11 * 48);
        expect(parseFloat(el.style.height)).toBe(2.5 * 48);
    });

    it('positions a 2.5 hour event across the correct pitch in the week view', async () => {
        render(
            <CalendarWeekView
                currentDate={day}
                events={[
                    event(
                        'a',
                        'Two and a half',
                        new Date(2026, 8, 24, 11, 30),
                        new Date(2026, 8, 24, 14, 0)
                    ),
                ]}
            />
        );

        const el = await screen.findByTitle(/Two and a half/);

        expect(parseFloat(el.style.top)).toBe(11.5 * 72 + 4);
        expect(parseFloat(el.style.height)).toBe(2.5 * 72 - 8);
    });

    it('shares the width between events that overlap from different hours', async () => {
        render(
            <CalendarWeekView
                currentDate={day}
                events={[
                    event(
                        'a',
                        'Starts first',
                        new Date(2026, 8, 24, 17, 30),
                        new Date(2026, 8, 24, 18, 30)
                    ),
                    event(
                        'b',
                        'Starts second',
                        new Date(2026, 8, 24, 18, 0),
                        new Date(2026, 8, 24, 19, 0)
                    ),
                ]}
            />
        );

        const first = await screen.findByTitle(/Starts first/);
        const second = await screen.findByTitle(/Starts second/);

        // Thursday is the fourth of seven columns.
        const left = (el: HTMLElement) =>
            parseFloat(el.style.left.replace('calc(', ''));
        expect(left(first)).toBeCloseTo((3 / 7) * 100, 2);
        expect(left(second)).toBeCloseTo((3.5 / 7) * 100, 2);
    });

    it('puts all-day events in their own row in the week view', async () => {
        render(
            <CalendarWeekView
                currentDate={day}
                events={[
                    {
                        ...event(
                            'a',
                            'Holiday',
                            new Date(2026, 8, 24),
                            new Date(2026, 8, 25)
                        ),
                        allDay: true,
                    },
                ]}
            />
        );

        const row = await screen.findByTestId('all-day-2026-09-24');
        expect(row).toHaveTextContent('Holiday');
        expect(screen.getAllByTitle('Holiday')).toHaveLength(1);
    });

    it('opens the week and day grids at the start of the day', async () => {
        const week = render(<CalendarWeekView currentDate={day} events={[]} />);
        const grid = (root: HTMLElement) =>
            root.querySelector('.flex-1.overflow-y-auto') as HTMLElement;
        await waitFor(() =>
            expect(grid(week.container).scrollTop).toBe(9 * 72)
        );

        const single = render(
            <CalendarDayView currentDate={day} events={[]} />
        );
        await waitFor(() =>
            expect(grid(single.container).scrollTop).toBe(9 * 48)
        );
    });
});
