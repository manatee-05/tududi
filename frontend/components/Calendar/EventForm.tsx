import React from 'react';
import { useTranslation } from 'react-i18next';
import {
    EventRepeat,
    EventTimes,
    GoogleCalendar,
    RepeatFrequency,
} from '../../utils/googleCalendarService';
import { FORM } from '../../constants/formClasses';
import { parseDateString } from '../../utils/dateUtils';
import { intlLocale } from '../DailyPlan/planUtils';
import DatePicker from '../Shared/DatePicker';
import TimeInput from '../Shared/TimeInput';
import { shiftDate, shiftTime } from './googleEvents';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface EventDraft extends EventTimes {
    title: string;
    calendarUid: string;
    location: string;
    description: string;
    // Typed as one line, separated by commas.
    guests: string;
    // 'custom' stands for a rule this form cannot show.
    repeat: EventRepeat | 'custom' | null;
}

export const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export const datePart = (value: string) => value.slice(0, 10);
const timePart = (value: string) => value.slice(11, 16);
const minutesBetween = (start: string, end: string) =>
    (Date.parse(`${end}Z`) - Date.parse(`${start}Z`)) / 60000;

export const splitGuests = (guests: string): string[] =>
    guests
        .split(/[\s,;]+/)
        .map((email) => email.trim())
        .filter(Boolean);

const weekdayOf = (date: string) =>
    WEEKDAYS[(parseDateString(date) as Date).getDay()];

export const isValidRange = ({ all_day, start, end }: EventTimes) =>
    all_day ? end >= start : end > start;

interface EventFormProps {
    draft: EventDraft;
    onChange: (draft: EventDraft) => void;
    // The calendars to pick from; left out when the event already has one.
    calendars?: GoogleCalendar[];
    // An event that repeats keeps repeating: stopping it is a delete.
    alreadyRepeats?: boolean;
}

const EventForm: React.FC<EventFormProps> = ({
    draft,
    onChange,
    calendars,
    alreadyRepeats = false,
}) => {
    const { t, i18n } = useTranslation();
    const set = (changes: Partial<EventDraft>) =>
        onChange({ ...draft, ...changes });
    const repeat = draft.repeat === 'custom' ? null : draft.repeat;

    // Moving the start takes the end along, so the length stays the same.
    const setStart = (start: string) => {
        if (draft.all_day) {
            const days =
                (Date.parse(draft.end) - Date.parse(draft.start)) / DAY_MS;
            set({ start, end: shiftDate(start, days) });
            return;
        }
        set({
            start,
            end: shiftTime(start, minutesBetween(draft.start, draft.end)),
        });
    };

    const setAllDay = (allDay: boolean) => {
        const start = datePart(draft.start);
        set(
            allDay
                ? { all_day: true, start, end: datePart(draft.end) }
                : {
                      all_day: false,
                      start: `${start}T09:00`,
                      end: `${datePart(draft.end)}T10:00`,
                  }
        );
    };

    const setFrequency = (value: string) => {
        if (value === 'custom') return;
        set({
            repeat: value
                ? {
                      frequency: value as RepeatFrequency,
                      interval: 1,
                      days: value === 'weekly' ? [weekdayOf(draft.start)] : [],
                      until: repeat?.until ?? null,
                      count: null,
                  }
                : null,
        });
    };

    const label = (id: string, text: string) => (
        <label htmlFor={id} className={`${FORM.label} mb-1.5`}>
            {text}
        </label>
    );
    const dayName = new Intl.DateTimeFormat(intlLocale(i18n?.language), {
        weekday: 'short',
    });

    const when = (
        name: 'start' | 'end',
        text: string,
        timeLabel: string,
        change: (value: string) => void
    ) => (
        <div>
            <span className={`${FORM.label} mb-1.5`}>{text}</span>
            <div className="flex gap-2">
                <DatePicker
                    value={datePart(draft[name])}
                    onChange={(date) => {
                        if (!date) return;
                        change(
                            draft.all_day
                                ? date
                                : `${date}T${timePart(draft[name])}`
                        );
                    }}
                    className="min-w-0 flex-1"
                />
                {!draft.all_day && (
                    <TimeInput
                        value={timePart(draft[name])}
                        onCommit={(time) => {
                            if (time) {
                                change(`${datePart(draft[name])}T${time}`);
                            }
                        }}
                        ariaLabel={timeLabel}
                        className={`${FORM.input} w-28 shrink-0`}
                    />
                )}
            </div>
        </div>
    );

    return (
        <div className="space-y-4">
            <div>
                {label('event-title', t('calendar.taskName', 'Name'))}
                <input
                    id="event-title"
                    type="text"
                    value={draft.title}
                    onChange={(e) => set({ title: e.target.value })}
                    maxLength={1024}
                    autoComplete="off"
                    className={`${FORM.input} w-full`}
                />
            </div>

            <label className="flex w-fit cursor-pointer items-center gap-2">
                <input
                    type="checkbox"
                    checked={draft.all_day}
                    onChange={(e) => setAllDay(e.target.checked)}
                    className="h-4 w-4 accent-blue-600"
                />
                {t('calendar.allDay', 'All day')}
            </label>
            {when(
                'start',
                t('event.starts', 'Starts'),
                t('calendar.startTime', 'Start time'),
                setStart
            )}
            {when(
                'end',
                draft.all_day
                    ? t('event.lastDay', 'Last day')
                    : t('event.ends', 'Ends'),
                t('event.endTime', 'End time'),
                (end) => set({ end })
            )}
            {!isValidRange(draft) && (
                <p
                    role="alert"
                    className="text-sm text-red-600 dark:text-red-400"
                >
                    {t(
                        'event.endsBeforeStart',
                        'The event has to end after it starts.'
                    )}
                </p>
            )}

            {calendars && calendars.length > 1 && (
                <div>
                    {label('event-calendar', t('sidebar.calendar', 'Calendar'))}
                    <select
                        id="event-calendar"
                        value={draft.calendarUid}
                        onChange={(e) => set({ calendarUid: e.target.value })}
                        className={`${FORM.select} w-full`}
                    >
                        {calendars.map((calendar) => (
                            <option key={calendar.uid} value={calendar.uid}>
                                {calendar.name}
                            </option>
                        ))}
                    </select>
                </div>
            )}

            <div>
                {label('event-repeat', t('event.repeats', 'Repeats'))}
                <select
                    id="event-repeat"
                    value={
                        draft.repeat === 'custom'
                            ? 'custom'
                            : (repeat?.frequency ?? '')
                    }
                    onChange={(e) => setFrequency(e.target.value)}
                    className={`${FORM.select} w-full`}
                >
                    {!alreadyRepeats && (
                        <option value="">
                            {t('event.never', 'Does not repeat')}
                        </option>
                    )}
                    {draft.repeat === 'custom' && (
                        <option value="custom">
                            {t('event.customRepeat', 'As set in Google')}
                        </option>
                    )}
                    <option value="daily">
                        {t('event.daily', 'Every day')}
                    </option>
                    <option value="weekly">
                        {t('event.weekly', 'Every week')}
                    </option>
                    <option value="monthly">
                        {t('event.monthly', 'Every month')}
                    </option>
                    <option value="yearly">
                        {t('event.yearly', 'Every year')}
                    </option>
                </select>
                {repeat?.frequency === 'weekly' && (
                    <div
                        role="group"
                        aria-label={t('event.onDays', 'On these days')}
                        className="mt-2 flex flex-wrap gap-1.5"
                    >
                        {WEEKDAYS.map((day, index) => {
                            const chosen = repeat.days.includes(day);
                            // The first event is always on the start day.
                            const fixed = day === weekdayOf(draft.start);
                            return (
                                <button
                                    key={day}
                                    type="button"
                                    aria-pressed={chosen || fixed}
                                    disabled={fixed}
                                    onClick={() =>
                                        set({
                                            repeat: {
                                                ...repeat,
                                                days: chosen
                                                    ? repeat.days.filter(
                                                          (d) => d !== day
                                                      )
                                                    : [...repeat.days, day],
                                            },
                                        })
                                    }
                                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                        chosen || fixed
                                            ? 'bg-blue-700 text-white'
                                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
                                    }`}
                                >
                                    {dayName.format(
                                        new Date(2023, 0, 1 + index)
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}
                {repeat && (
                    <div className="mt-3">
                        <span className={`${FORM.label} mb-1.5`}>
                            {t('event.repeatUntil', 'Until')}
                        </span>
                        <DatePicker
                            value={repeat.until ?? ''}
                            onChange={(until) =>
                                set({
                                    repeat: {
                                        ...repeat,
                                        until: until || null,
                                        count: null,
                                    },
                                })
                            }
                            placeholder={t('event.noEnd', 'No end date')}
                        />
                    </div>
                )}
            </div>

            <div>
                {label('event-location', t('event.location', 'Location'))}
                <input
                    id="event-location"
                    type="text"
                    value={draft.location}
                    onChange={(e) => set({ location: e.target.value })}
                    maxLength={1024}
                    autoComplete="off"
                    className={`${FORM.input} w-full`}
                />
            </div>
            <div>
                {label('event-guests', t('event.guests', 'Guests'))}
                <input
                    id="event-guests"
                    type="text"
                    inputMode="email"
                    value={draft.guests}
                    onChange={(e) => set({ guests: e.target.value })}
                    autoComplete="off"
                    aria-describedby="event-guests-help"
                    className={`${FORM.input} w-full`}
                />
                <p
                    id="event-guests-help"
                    className="mt-1 text-xs text-gray-500 dark:text-gray-400"
                >
                    {t(
                        'event.guestsHelp',
                        'Email addresses, separated by commas'
                    )}
                </p>
            </div>
            <div>
                {label('event-notes', t('event.notes', 'Notes'))}
                <textarea
                    id="event-notes"
                    rows={3}
                    value={draft.description}
                    onChange={(e) => set({ description: e.target.value })}
                    maxLength={8192}
                    className={`${FORM.textarea} w-full`}
                />
            </div>
        </div>
    );
};

export default EventForm;
