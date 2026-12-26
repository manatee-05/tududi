import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { enUS } from 'date-fns/locale';
import CalendarAgendaView from '../Calendar/CalendarAgendaView';
import { CalendarEvent } from '../Calendar/calendarLayout';

jest.mock('react-i18next', () => {
    const value = {
        t: (key: string, fallback?: string, values?: Record<string, string>) =>
            (fallback ?? key).replace(
                /{{(\w+)}}/g,
                (_match, name) => values?.[name] ?? ''
            ),
    };
    return { useTranslation: () => value };
});
jest.mock('../../i18n', () => ({ __esModule: true, default: {} }));

const at = (day: number, hour = 0) => new Date(2030, 0, day, hour);

const events: CalendarEvent[] = [
    {
        id: 'feed-1',
        title: 'Lecture',
        start: at(8, 10),
        end: at(8, 11),
        type: 'event',
    },
    {
        id: 'task-7',
        title: 'Pay rent',
        start: at(8),
        end: at(9),
        allDay: true,
        type: 'task',
    },
    {
        id: 'task-8',
        title: 'Next month',
        start: at(30),
        end: at(31),
        allDay: true,
        type: 'task',
    },
];

describe('CalendarAgendaView', () => {
    it('lists two weeks by day, whole days first, and completes tasks', () => {
        const onComplete = jest.fn();
        render(
            <CalendarAgendaView
                currentDate={at(7)}
                events={events}
                locale={enUS}
                onEventClick={jest.fn()}
                onDateClick={jest.fn()}
                onComplete={onComplete}
                canComplete={(event) => event.type === 'task'}
            />
        );

        expect(screen.getByText('Tuesday, January 8')).toBeInTheDocument();
        expect(screen.queryByText('Next month')).not.toBeInTheDocument();
        expect(
            screen.getAllByRole('listitem').map((row) => row.textContent)
        ).toEqual([
            expect.stringContaining('Pay rent'),
            expect.stringContaining('Lecture'),
        ]);

        fireEvent.click(screen.getByLabelText('Complete Pay rent'));
        expect(onComplete).toHaveBeenCalledWith(events[1]);
    });
});
