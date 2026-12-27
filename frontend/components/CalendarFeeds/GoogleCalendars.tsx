import React, { useEffect, useState } from 'react';
import Notice, { NOTICE_ACTION } from '../Shared/Notice';
import { useTranslation } from 'react-i18next';
import { FORM } from '../../constants/formClasses';
import { deleteCalendarFeed } from '../../utils/calendarFeedsService';
import {
    GoogleCalendar,
    GoogleOverview,
    startGoogleLink,
    syncGoogle,
    unlinkGoogle,
    updateGoogleCalendar,
} from '../../utils/googleCalendarService';
import Button from '../Shared/Button';
import ConfirmDialog from '../Shared/ConfirmDialog';
import { useToast } from '../Shared/ToastContext';

interface GoogleCalendarsProps {
    overview: GoogleOverview;
    onChange: (overview: GoogleOverview) => void;
    // Tells the page that a read-only link was removed.
    onFeedRemoved: (uid: string) => void;
}

// Links a Google account and chooses which of its calendars Tasks uses.
// Shown in Profile > Calendars and behind the Calendars button.
const GoogleCalendars: React.FC<GoogleCalendarsProps> = ({
    overview,
    onChange,
    onFeedRemoved,
}) => {
    const { t } = useTranslation();
    const { showErrorToast } = useToast();
    const [busy, setBusy] = useState(false);
    const [confirmUnlink, setConfirmUnlink] = useState(false);
    const { account, calendars } = overview;
    const linked = !!account && !account.needs_relink;

    // Picks up calendars that were added or renamed in Google.
    useEffect(() => {
        if (!linked) return;
        let cancelled = false;
        syncGoogle({ list: true })
            .then((next) => {
                if (!cancelled) onChange(next);
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [linked]);

    const run = async (action: () => Promise<void>) => {
        setBusy(true);
        try {
            await action();
        } catch (err) {
            showErrorToast(
                err instanceof Error
                    ? err.message
                    : t(
                          'google.error',
                          "Couldn't reach Google Calendar. Try again."
                      )
            );
        } finally {
            setBusy(false);
        }
    };

    const link = () =>
        run(async () => {
            window.location.assign(await startGoogleLink());
        });

    const change = (
        calendar: GoogleCalendar,
        changes: Parameters<typeof updateGoogleCalendar>[1]
    ) =>
        run(async () => {
            onChange(await updateGoogleCalendar(calendar.uid, changes));
        });

    const removeDuplicate = (calendar: GoogleCalendar) =>
        run(async () => {
            const uid = calendar.duplicate_feed_uid as string;
            await deleteCalendarFeed(uid);
            onFeedRemoved(uid);
            onChange({
                ...overview,
                calendars: calendars.map((row) =>
                    row.duplicate_feed_uid === uid
                        ? { ...row, duplicate_feed_uid: null }
                        : row
                ),
            });
        });

    if (!overview.configured) return null;

    const usable = calendars.filter((row) => row.selected && row.can_edit);
    const defaultCalendar = usable.find((row) => row.is_default);

    return (
        <section className="mb-8" aria-labelledby="google-calendars-title">
            <h4
                id="google-calendars-title"
                className="text-base font-medium text-gray-900 dark:text-white"
            >
                {t('google.title', 'Google Calendar')}
            </h4>

            {!account && (
                <div className="mt-2 space-y-3">
                    <p className="text-sm text-gray-600 dark:text-gray-300">
                        {t(
                            'google.linkHelp',
                            'See your Google events here, and add, change or delete them. Your tasks are not sent to Google.'
                        )}
                    </p>
                    <Button onClick={() => void link()} disabled={busy}>
                        {t('google.link', 'Link Google Calendar')}
                    </Button>
                </div>
            )}

            {account && (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 break-words text-sm text-gray-600 dark:text-gray-300">
                        {account.email}
                    </p>
                    <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => setConfirmUnlink(true)}
                    >
                        {t('google.unlink', 'Unlink Google')}
                    </Button>
                </div>
            )}

            {account?.needs_relink && (
                <Notice
                    severity="warning"
                    className="mt-2"
                    action={
                        <button
                            type="button"
                            className={NOTICE_ACTION}
                            onClick={() => void link()}
                            disabled={busy}
                        >
                            {t('google.relink', 'Link Again')}
                        </button>
                    }
                >
                    {t(
                        'google.relinkHelp',
                        'Google stopped accepting this link. Events here may be out of date.'
                    )}
                </Notice>
            )}

            {linked && (
                <>
                    <ul className="mt-3 divide-y divide-gray-200 rounded-lg border border-gray-200 dark:divide-gray-700 dark:border-gray-700">
                        {calendars.map((calendar) => (
                            <li key={calendar.uid} className="px-4 py-3">
                                <label className="flex cursor-pointer items-center gap-3 text-sm">
                                    <input
                                        type="checkbox"
                                        checked={calendar.selected}
                                        disabled={busy}
                                        onChange={(e) =>
                                            void change(calendar, {
                                                selected: e.target.checked,
                                            })
                                        }
                                        className="h-4 w-4 shrink-0 accent-blue-600"
                                    />
                                    <span
                                        className="h-3 w-3 shrink-0 rounded-full"
                                        style={{
                                            backgroundColor:
                                                calendar.color || '#525a69',
                                        }}
                                    />
                                    <span className="min-w-0 flex-1 break-words font-medium text-gray-900 dark:text-white">
                                        {calendar.name}
                                    </span>
                                    {!calendar.can_edit && (
                                        <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">
                                            {t('google.viewOnly', 'View only')}
                                        </span>
                                    )}
                                </label>
                                {calendar.selected && (
                                    <div className="ml-7 mt-2 space-y-2 text-sm text-gray-600 dark:text-gray-300">
                                        <label className="flex cursor-pointer items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={
                                                    calendar.counts_as_busy
                                                }
                                                disabled={busy}
                                                onChange={(e) =>
                                                    void change(calendar, {
                                                        counts_as_busy:
                                                            e.target.checked,
                                                    })
                                                }
                                                className="h-4 w-4 accent-blue-600"
                                            />
                                            {t(
                                                'google.countsAsBusy',
                                                'Counts as busy time'
                                            )}
                                        </label>
                                        {calendar.last_error && (
                                            <p className="text-red-600 dark:text-red-400">
                                                {t(
                                                    'google.syncError',
                                                    'Last update failed: {{message}}. It runs again in a few minutes.',
                                                    {
                                                        message:
                                                            calendar.last_error,
                                                    }
                                                )}
                                            </p>
                                        )}
                                        {calendar.duplicate_feed_uid && (
                                            <p>
                                                {t(
                                                    'google.duplicate',
                                                    'This calendar is also connected by a read-only link, so its events show twice.'
                                                )}{' '}
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() =>
                                                        void removeDuplicate(
                                                            calendar
                                                        )
                                                    }
                                                    className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                                                >
                                                    {t(
                                                        'google.removeDuplicate',
                                                        'Remove the Link'
                                                    )}
                                                </button>
                                            </p>
                                        )}
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                    {usable.length > 1 && (
                        <div className="mt-4">
                            <label
                                htmlFor="google-default-calendar"
                                className={`${FORM.label} mb-1.5`}
                            >
                                {t('google.default', 'New events go to')}
                            </label>
                            <select
                                id="google-default-calendar"
                                value={defaultCalendar?.uid ?? ''}
                                disabled={busy}
                                onChange={(e) => {
                                    const next = usable.find(
                                        (row) => row.uid === e.target.value
                                    );
                                    if (next) {
                                        void change(next, {
                                            is_default: true,
                                        });
                                    }
                                }}
                                className={`${FORM.select} w-full max-w-xs`}
                            >
                                {!defaultCalendar && <option value="" />}
                                {usable.map((calendar) => (
                                    <option
                                        key={calendar.uid}
                                        value={calendar.uid}
                                    >
                                        {calendar.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                </>
            )}

            {confirmUnlink && (
                <ConfirmDialog
                    title={t('google.unlinkTitle', 'Unlink Google Calendar?')}
                    message={t(
                        'google.unlinkMessage',
                        'Your Google events will no longer show here. Nothing in Google Calendar changes.'
                    )}
                    confirmButtonText={t(
                        'confirm.unlinkGoogle',
                        'Unlink Google Calendar'
                    )}
                    keepButtonText={t('confirm.keepLinked', 'Keep It Linked')}
                    onConfirm={() => {
                        setConfirmUnlink(false);
                        void run(async () => {
                            await unlinkGoogle();
                            onChange({
                                ...overview,
                                account: null,
                                calendars: [],
                            });
                        });
                    }}
                    onCancel={() => setConfirmUnlink(false)}
                />
            )}
        </section>
    );
};

export default GoogleCalendars;
