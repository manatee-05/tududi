import React from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
    ArrowPathIcon,
    ClockIcon,
    FlagIcon,
    PauseCircleIcon,
} from '@heroicons/react/24/outline';
import TaskCheckbox from '../Task/TaskCheckbox';
import { formatTimeOfDay } from '../../utils/timeFormat';
import {
    CalendarEvent,
    DEFERRED_COLOR,
    DUE_COLOR,
    ItemKind,
    dueLabel,
    eventLook,
    isAllDay,
    itemKind,
} from './calendarLayout';

const ICONS: Partial<
    Record<ItemKind, React.ComponentType<{ className?: string }>>
> = {
    work: ClockIcon,
    due: FlagIcon,
    deferred: PauseCircleIcon,
};

// Blocks at least this tall have room for a second line.
const TWO_LINES = 44;

export const kindLabel = (kind: ItemKind, t: TFunction): string => {
    if (kind === 'work') return t('calendar.workTime', 'Work time');
    if (kind === 'due') return t('calendar.due', 'Due');
    if (kind === 'deferred') return t('calendar.deferred', 'Deferred until');
    return '';
};

export const KindIcon: React.FC<{ kind: ItemKind; className?: string }> = ({
    kind,
    className = 'h-3.5 w-3.5',
}) => {
    const Icon = ICONS[kind];
    return Icon ? (
        <Icon className={`shrink-0 ${className}`} aria-hidden="true" />
    ) : null;
};

// The time an item covers, or the moment for one that only marks a moment.
export const itemTime = (event: CalendarEvent): string =>
    event.type === 'task'
        ? formatTimeOfDay(event.start)
        : `${formatTimeOfDay(event.start)} – ${formatTimeOfDay(event.end)}`;

// What an item is, in words, for its tooltip.
export const itemTooltip = (
    event: CalendarEvent,
    t: TFunction,
    language?: string
): string =>
    [
        event.title,
        isAllDay(event) ? '' : itemTime(event),
        kindLabel(itemKind(event), t),
        event.type === 'work' ? dueLabel(event.dueDate, t, language) : '',
        event.repeats ? t('calendar.repeats', 'Repeats') : '',
    ]
        .filter(Boolean)
        .join(', ');

// Why a task on the calendar can't be ticked, if it can't.
export const lockedReason = (
    event: CalendarEvent,
    t: TFunction
): string | undefined => {
    if (event.canToggle !== false) return undefined;
    return event.done
        ? t('calendar.doneTurn', 'Done. The task has moved to its next date.')
        : t('calendar.laterTurn', 'Complete the earlier one first.');
};

interface CalendarItemLabelProps {
    event: CalendarEvent;
    // The height of the block on the hour grid. Without one the label is a
    // single line with no time, as in the month and the "All day" row.
    height?: number;
    // Shows the time even where there is only room for one line.
    showTime?: boolean;
    // The end time too, where the block is wide enough.
    wide?: boolean;
    onComplete?: (event: CalendarEvent) => void;
}

// What is written inside an item: an icon for what it is, its name and, where
// it fits, its time.
const CalendarItemLabel: React.FC<CalendarItemLabelProps> = ({
    event,
    height = 0,
    showTime = false,
    wide = false,
    onComplete,
}) => {
    const { t, i18n } = useTranslation();
    const kind = itemKind(event);
    const time = wide ? itemTime(event) : formatTimeOfDay(event.start);
    const twoLines = height >= TWO_LINES;
    const due =
        event.type === 'work' ? dueLabel(event.dueDate, t, i18n?.language) : '';

    return (
        <div
            className={`flex min-w-0 [container-type:inline-size] ${twoLines ? 'items-start' : height ? 'h-full items-center' : 'items-center'}`}
        >
            {event.canToggle !== undefined && onComplete && (
                <TaskCheckbox
                    onItem
                    // A phone's month cell has room for the icon only; a tap
                    // there opens the task.
                    className="[@container(max-width:60px)]:hidden"
                    name={event.title}
                    checked={!!event.done}
                    lockedReason={lockedReason(event, t)}
                    onToggle={() => onComplete(event)}
                />
            )}
            <div className="min-w-0 flex-1">
                <div
                    className={`flex min-w-0 gap-1 leading-tight ${twoLines ? 'items-start' : 'items-center'}`}
                >
                    {kind !== 'event' && (
                        <span className="sr-only">{kindLabel(kind, t)}: </span>
                    )}
                    <span
                        className={`min-w-0 flex-1 [@container(max-width:60px)]:hidden ${
                            height >= 60 && !wide
                                ? 'line-clamp-2 break-words'
                                : 'truncate'
                        }`}
                    >
                        {event.title}
                    </span>
                    {showTime && !twoLines && (
                        <span className="shrink-0 text-[12px]">{time}</span>
                    )}
                    {event.repeats && (
                        <ArrowPathIcon
                            // Where it is this narrow, the name needs the room.
                            className="h-3 w-3 shrink-0 self-center [@container(max-width:115px)]:hidden"
                            role="img"
                            aria-label={t('calendar.repeats', 'Repeats')}
                        />
                    )}
                    <KindIcon kind={kind} />
                </div>
                {twoLines && (
                    <div className="mt-0.5 truncate text-[12px]">
                        {[time, due].filter(Boolean).join(', ')}
                    </div>
                )}
            </div>
        </div>
    );
};

// Says what the icons and fills mean.
export const CalendarKey: React.FC<{ events: CalendarEvent[] }> = ({
    events,
}) => {
    const { t } = useTranslation();
    const kinds: ItemKind[] = ['work', 'due'];
    if (events.some((event) => event.deferred)) kinds.push('deferred');

    return (
        <ul
            aria-label={t('calendar.key', 'What the items mean')}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-gray-600 dark:text-gray-300"
        >
            {kinds.map((kind) => {
                const now = new Date(0);
                const look = eventLook({
                    id: kind,
                    title: '',
                    start: now,
                    end: now,
                    type: kind === 'work' ? 'work' : 'task',
                    color: kind === 'deferred' ? DEFERRED_COLOR : DUE_COLOR,
                });
                return (
                    <li key={kind} className="flex items-center gap-1.5">
                        <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded ${look.className}`}
                            style={{ backgroundColor: look.color }}
                        >
                            <KindIcon kind={kind} />
                        </span>
                        {kindLabel(kind, t)}
                    </li>
                );
            })}
            {events.some((event) => event.repeats) && (
                <li className="flex items-center gap-1.5">
                    <ArrowPathIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('calendar.repeats', 'Repeats')}
                </li>
            )}
        </ul>
    );
};

export default CalendarItemLabel;
