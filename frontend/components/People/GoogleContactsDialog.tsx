import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { FORM } from '../../constants/formClasses';
import { formatBirthday } from '../../utils/birthday';
import {
    chooseGoogleContacts,
    fetchGoogleContacts,
    GoogleContact,
    GoogleContactsStatus,
    startGoogleLink,
    stopGoogleContacts,
} from '../../utils/googleCalendarService';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';

interface GoogleContactsDialogProps {
    status: GoogleContactsStatus;
    // The people, or the permission, changed.
    onChanged: () => void;
    onClose: () => void;
}

// Reads birthdays from Google Contacts. The person allows it, ticks who to
// bring over, and can stop it again.
const GoogleContactsDialog: React.FC<GoogleContactsDialogProps> = ({
    status,
    onChanged,
    onClose,
}) => {
    const { t } = useTranslation();
    const cancelRef = useRef<HTMLButtonElement>(null);
    const [contacts, setContacts] = useState<GoogleContact[] | null>(null);
    const [chosen, setChosen] = useState<Set<string>>(new Set());
    const [search, setSearch] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const showError = (err: unknown) =>
        setError(
            err instanceof Error
                ? err.message
                : t(
                      'googleContacts.error',
                      "Couldn't reach Google Contacts. Try again."
                  )
        );

    useEffect(() => {
        if (!status.allowed) return;
        let cancelled = false;
        fetchGoogleContacts()
            .then((list) => {
                if (cancelled) return;
                setContacts(list);
                setChosen(
                    new Set(
                        list.filter((row) => row.selected).map((row) => row.id)
                    )
                );
            })
            .catch((err) => {
                if (!cancelled) showError(err);
            });
        return () => {
            cancelled = true;
        };
    }, [status.allowed]);

    const run = async (action: () => Promise<void>) => {
        setBusy(true);
        setError(null);
        try {
            await action();
        } catch (err) {
            showError(err);
            setBusy(false);
        }
    };

    const link = () =>
        run(async () => {
            window.location.assign(await startGoogleLink({ contacts: true }));
        });

    const finish = (action: () => Promise<unknown>) =>
        run(async () => {
            await action();
            onChanged();
            onClose();
        });

    const shown = (contacts ?? []).filter((contact) =>
        contact.name.toLowerCase().includes(search.trim().toLowerCase())
    );
    const allShownChosen =
        shown.length > 0 && shown.every((contact) => chosen.has(contact.id));

    const setAll = (rows: GoogleContact[], on: boolean) =>
        setChosen((current) => {
            const next = new Set(current);
            rows.forEach(({ id }) => (on ? next.add(id) : next.delete(id)));
            return next;
        });

    const errorText = error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
        </p>
    );
    const title = t('googleContacts.title', 'Birthdays from Google Contacts');

    if (!status.linked) {
        return (
            <Dialog
                title={title}
                onClose={onClose}
                showClose
                footer={
                    <Button variant="secondary" onClick={onClose}>
                        {t('common.close', 'Close')}
                    </Button>
                }
            >
                <p>
                    {t(
                        'googleContacts.linkCalendarFirst',
                        'Link your Google account first, then come back here.'
                    )}{' '}
                    <Link
                        to="/profile?section=calendars"
                        className="font-medium text-blue-700 underline dark:text-blue-300"
                    >
                        {t('google.openSettings', 'Open Calendar Settings')}
                    </Link>
                </p>
            </Dialog>
        );
    }

    if (!status.allowed) {
        return (
            <Dialog
                title={title}
                onClose={onClose}
                locked={busy}
                footer={
                    <>
                        <Button
                            variant="secondary"
                            onClick={onClose}
                            disabled={busy}
                        >
                            {t('common.cancel', 'Cancel')}
                        </Button>
                        <Button onClick={() => void link()} disabled={busy}>
                            {t('googleContacts.allow', 'Continue to Google')}
                        </Button>
                    </>
                }
            >
                <div className="space-y-3">
                    <p>
                        {t(
                            'googleContacts.intro',
                            'Google asks if Tasks may see your contacts. You then choose whose birthdays to add. Tasks keeps their names and birthdays, and never changes your contacts.'
                        )}
                    </p>
                    {errorText}
                </div>
            </Dialog>
        );
    }

    return (
        <Dialog
            title={title}
            description={t(
                'googleContacts.help',
                'Tick whose birthdays to use. They are added to People and updated once a day.'
            )}
            onClose={onClose}
            initialFocusRef={cancelRef}
            locked={busy}
            footer={
                <>
                    <Button
                        variant="ghost"
                        className="mr-auto"
                        onClick={() => void finish(stopGoogleContacts)}
                        disabled={busy}
                    >
                        {t('googleContacts.stop', 'Stop Using Contacts')}
                    </Button>
                    <Button
                        ref={cancelRef}
                        variant="secondary"
                        onClick={onClose}
                        disabled={busy}
                    >
                        {t('common.cancel', 'Cancel')}
                    </Button>
                    <Button
                        onClick={() =>
                            void finish(() => chooseGoogleContacts([...chosen]))
                        }
                        disabled={busy || !contacts}
                    >
                        {t('common.save', 'Save Changes')}
                    </Button>
                </>
            }
        >
            <div className="space-y-3">
                {errorText}
                {!contacts && !error && (
                    <p>{t('common.loading', 'Loading…')}</p>
                )}
                {contacts?.length === 0 && (
                    <p>
                        {t(
                            'googleContacts.none',
                            'None of your Google contacts has a birthday.'
                        )}
                    </p>
                )}
                {contacts && contacts.length > 0 && (
                    <>
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={t(
                                'googleContacts.search',
                                'Find a Contact'
                            )}
                            aria-label={t(
                                'googleContacts.search',
                                'Find a Contact'
                            )}
                            className={`${FORM.input} w-full`}
                        />
                        <div className="flex items-center justify-between">
                            <span>
                                {t(
                                    'googleContacts.chosen',
                                    '{{chosen}} of {{total}} chosen',
                                    {
                                        chosen: chosen.size,
                                        total: contacts.length,
                                    }
                                )}
                            </span>
                            <button
                                type="button"
                                onClick={() => setAll(shown, !allShownChosen)}
                                className="font-medium text-blue-700 hover:underline dark:text-blue-300"
                            >
                                {allShownChosen
                                    ? t('googleContacts.clearAll', 'Clear All')
                                    : t(
                                          'googleContacts.chooseAll',
                                          'Choose All'
                                      )}
                            </button>
                        </div>
                        <ul className="max-h-72 overflow-y-auto">
                            {shown.map((contact) => (
                                <li key={contact.id}>
                                    <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-gray-100 dark:hover:bg-gray-700">
                                        <input
                                            type="checkbox"
                                            checked={chosen.has(contact.id)}
                                            onChange={(e) =>
                                                setAll(
                                                    [contact],
                                                    e.target.checked
                                                )
                                            }
                                            className="h-4 w-4"
                                        />
                                        <span className="min-w-0 flex-1 truncate text-gray-900 dark:text-gray-100">
                                            {contact.name}
                                        </span>
                                        <span className="shrink-0">
                                            {formatBirthday(contact.birthday)}
                                        </span>
                                    </label>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>
        </Dialog>
    );
};

export default GoogleContactsDialog;
