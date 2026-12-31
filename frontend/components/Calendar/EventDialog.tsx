import React, { useEffect, useState } from 'react';
import { Skeleton } from '../Shared/Skeleton';
import { useTranslation } from 'react-i18next';
import { CalendarRangeEvent } from '../../utils/calendarFeedsService';
import {
    EventInput,
    EventScope,
    GoogleEventDetails,
    deleteGoogleEvent,
    fetchEventDetails,
    updateGoogleEvent,
} from '../../utils/googleCalendarService';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';
import EventForm, { EventDraft, isValidRange, splitGuests } from './EventForm';
import EventScopeDialog from './EventScopeDialog';
import { targetOf, timesOf } from './googleEvents';

interface EventDialogProps {
    event: CalendarRangeEvent;
    onSaved: () => void;
    // Shows what went wrong and loads the newer version.
    onError: (error: unknown) => void;
    onClose: () => void;
}

const guestLine = (details: GoogleEventDetails) =>
    details.guests
        .filter((guest) => !guest.organizer)
        .map((guest) => guest.email)
        .join(', ');

// Only what the person changed is sent, so a field this form does not show
// or that Google formats its own way is never overwritten.
const changesBetween = (before: EventDraft, after: EventDraft): EventInput => {
    const changes: EventInput = {};
    if (after.title !== before.title) changes.title = after.title;
    if (after.location !== before.location) changes.location = after.location;
    if (after.description !== before.description) {
        changes.description = after.description;
    }
    if (after.guests !== before.guests) {
        changes.guests = splitGuests(after.guests);
    }
    if (
        after.start !== before.start ||
        after.end !== before.end ||
        after.all_day !== before.all_day
    ) {
        changes.all_day = after.all_day;
        changes.start = after.start;
        changes.end = after.end;
    }
    if (
        after.repeat &&
        after.repeat !== 'custom' &&
        JSON.stringify(after.repeat) !== JSON.stringify(before.repeat)
    ) {
        changes.repeat = after.repeat;
    }
    return changes;
};

const EventDialog: React.FC<EventDialogProps> = ({
    event,
    onSaved,
    onError,
    onClose,
}) => {
    const { t } = useTranslation();
    const [saved, setSaved] = useState<EventDraft | null>(null);
    const [draft, setDraft] = useState<EventDraft | null>(null);
    const [details, setDetails] = useState<GoogleEventDetails | null>(null);
    const [asking, setAsking] = useState<'save' | 'delete' | null>(null);
    const [busy, setBusy] = useState(false);
    const target = targetOf(event);

    useEffect(() => {
        let cancelled = false;
        fetchEventDetails(target)
            .then((loaded) => {
                if (cancelled) return;
                const initial: EventDraft = {
                    ...timesOf(event),
                    title: loaded.title,
                    calendarUid: event.feed_uid,
                    location: loaded.location,
                    description: loaded.description,
                    guests: guestLine(loaded),
                    repeat:
                        loaded.repeat?.frequency === 'custom'
                            ? 'custom'
                            : (loaded.repeat as EventDraft['repeat']),
                };
                setDetails(loaded);
                setSaved(initial);
                setDraft(initial);
            })
            .catch((error) => {
                if (cancelled) return;
                onError(error);
                onClose();
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const changes = saved && draft ? changesBetween(saved, draft) : {};
    const repeats = !!event.series_id;
    const hasGuests =
        (details?.guests.length ?? 0) > 0 || (changes.guests?.length ?? 0) > 0;
    const ready =
        !!draft &&
        !busy &&
        Object.keys(changes).length > 0 &&
        isValidRange(draft);

    const save = async (scope: EventScope, notify: boolean) => {
        setBusy(true);
        try {
            await updateGoogleEvent(target, changes, scope, notify);
            onSaved();
        } catch (error) {
            onError(error);
        }
        onClose();
    };
    const remove = async (scope: EventScope, notify: boolean) => {
        try {
            await deleteGoogleEvent(target, scope, notify);
            onSaved();
        } catch (error) {
            onError(error);
        }
        onClose();
    };

    return (
        <>
            <Dialog
                title={t('event.edit', 'Edit Event')}
                description={event.feed_name}
                onClose={onClose}
                showClose
                locked={busy}
                onSubmit={(e) => {
                    e.preventDefault();
                    if (!ready) return;
                    if (repeats || hasGuests) setAsking('save');
                    else void save('one', false);
                }}
                footer={
                    <>
                        <Button
                            variant="ghost"
                            className="mr-auto !px-2"
                            disabled={busy || !draft}
                            onClick={() => setAsking('delete')}
                        >
                            {t('actions.deleteEvent', 'Delete Event')}
                        </Button>
                        <Button
                            variant="secondary"
                            disabled={busy}
                            onClick={onClose}
                        >
                            {t('common.cancel', 'Cancel')}
                        </Button>
                        <Button type="submit" disabled={!ready}>
                            {t('common.save', 'Save Changes')}
                        </Button>
                    </>
                }
            >
                {draft ? (
                    <EventForm
                        draft={draft}
                        onChange={setDraft}
                        alreadyRepeats={repeats}
                    />
                ) : (
                    <Skeleton kind="lines" />
                )}
            </Dialog>
            {asking && (
                <EventScopeDialog
                    action={asking}
                    title={draft?.title || event.title}
                    repeats={repeats}
                    allOnly={asking === 'save' && !!changes.repeat}
                    hasGuests={hasGuests}
                    onConfirm={asking === 'save' ? save : remove}
                    onClose={() => setAsking(null)}
                />
            )}
        </>
    );
};

export default EventDialog;
