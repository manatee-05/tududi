import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EventScope } from '../../utils/googleCalendarService';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';

interface EventScopeDialogProps {
    action: 'save' | 'delete';
    title: string;
    repeats: boolean;
    // The change can only apply to the whole series.
    allOnly?: boolean;
    hasGuests: boolean;
    onConfirm: (scope: EventScope, notifyGuests: boolean) => Promise<void>;
    onClose: () => void;
}

// Asks what a change to an event is about before it goes to Google: one
// occurrence or the series, and whether Google should email the guests.
const EventScopeDialog: React.FC<EventScopeDialogProps> = ({
    action,
    title,
    repeats,
    allOnly = false,
    hasGuests,
    onConfirm,
    onClose,
}) => {
    const { t } = useTranslation();
    const [scope, setScope] = useState<EventScope>(allOnly ? 'all' : 'one');
    const [notify, setNotify] = useState(false);
    const [busy, setBusy] = useState(false);
    const isDelete = action === 'delete';

    const confirm = async () => {
        setBusy(true);
        await onConfirm(scope, notify);
        setBusy(false);
    };

    return (
        <Dialog
            title={
                isDelete
                    ? t('google.deleteTitle', 'Delete “{{title}}”?', { title })
                    : t('google.saveTitle', 'Save “{{title}}”?', { title })
            }
            description={
                isDelete
                    ? t(
                          'google.deleteHelp',
                          'It is deleted from Google Calendar too.'
                      )
                    : undefined
            }
            onClose={onClose}
            size="sm"
            raised
            locked={busy}
            footer={
                <>
                    <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={onClose}
                    >
                        {t('common.cancel', 'Cancel')}
                    </Button>
                    <Button
                        variant={isDelete ? 'danger' : 'primary'}
                        disabled={busy}
                        onClick={() => void confirm()}
                    >
                        {isDelete
                            ? t('actions.deleteEvent', 'Delete Event')
                            : t('common.save', 'Save Changes')}
                    </Button>
                </>
            }
        >
            {(repeats || hasGuests) && (
                <div className="space-y-4">
                    {repeats && !allOnly && (
                        <div role="radiogroup" className="space-y-2">
                            {(
                                [
                                    [
                                        'one',
                                        t('google.onlyThis', 'Only this event'),
                                    ],
                                    [
                                        'all',
                                        t(
                                            'google.wholeSeries',
                                            'Every event in the series'
                                        ),
                                    ],
                                ] as const
                            ).map(([value, label]) => (
                                <label
                                    key={value}
                                    className="flex cursor-pointer items-center gap-2"
                                >
                                    <input
                                        type="radio"
                                        name="event-scope"
                                        checked={scope === value}
                                        onChange={() => setScope(value)}
                                        className="h-4 w-4 accent-blue-600"
                                    />
                                    {label}
                                </label>
                            ))}
                        </div>
                    )}
                    {repeats && allOnly && (
                        <p>
                            {t(
                                'google.seriesOnly',
                                'This changes every event in the series.'
                            )}
                        </p>
                    )}
                    {hasGuests && (
                        <label className="flex cursor-pointer items-center gap-2">
                            <input
                                type="checkbox"
                                checked={notify}
                                onChange={(e) => setNotify(e.target.checked)}
                                className="h-4 w-4 accent-blue-600"
                            />
                            {t(
                                'google.notifyGuests',
                                'Have Google email the guests about this'
                            )}
                        </label>
                    )}
                </div>
            )}
        </Dialog>
    );
};

export default EventScopeDialog;
