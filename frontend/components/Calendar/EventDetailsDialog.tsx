import React from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarRangeEvent } from '../../utils/calendarFeedsService';
import { parseDateString, formatDate } from '../../utils/dateUtils';
import { buttonClass } from '../../constants/formClasses';
import { formatMinute } from '../DailyPlan/planUtils';
import Dialog from '../Shared/Dialog';

interface EventDetailsDialogProps {
    event: CalendarRangeEvent;
    onClose: () => void;
}

// An event that can only be viewed: from a read-only link, a calendar shared
// for viewing, or an invitation its organizer has to change.
const EventDetailsDialog: React.FC<EventDetailsDialogProps> = ({
    event,
    onClose,
}) => {
    const { t } = useTranslation();
    const day = formatDate(parseDateString(event.date) as Date, 'long');
    const time =
        event.all_day || event.start_minute === null
            ? t('calendar.allDay', 'All day')
            : `${formatMinute(event.start_minute)} to ${formatMinute(event.end_minute ?? event.start_minute)}`;
    const link =
        event.link && /^https?:\/\//i.test(event.link) ? event.link : null;

    return (
        <Dialog
            title={event.title || event.feed_name}
            description={event.feed_name}
            onClose={onClose}
            size="sm"
            showClose
            footer={
                link && (
                    <a
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonClass('secondary')}
                    >
                        {t('event.openLink', 'Open link')}
                    </a>
                )
            }
        >
            <p>{day}</p>
            <p>{time}</p>
            {event.location && (
                <p className="mt-2 break-words">{event.location}</p>
            )}
        </Dialog>
    );
};

export default EventDetailsDialog;
