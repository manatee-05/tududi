import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';
import { useToast } from '../Shared/ToastContext';
import ColorPicker from '../Shared/ColorPicker';
import { PALETTE } from '../../constants/colorPalette';
import { updateCalendar, type CalDAVCalendar } from '../../utils/caldavService';
import { FORM } from '../../constants/formClasses';

interface EditCalendarModalProps {
    isOpen: boolean;
    calendar: CalDAVCalendar;
    onClose: () => void;
    onSaved: () => void;
}

const DEFAULT_CALENDAR_COLOR = PALETTE.find((c) => c.key === 'blue')!.value;

const EditCalendarModal: React.FC<EditCalendarModalProps> = ({
    isOpen,
    calendar,
    onClose,
    onSaved,
}) => {
    const { t } = useTranslation();
    const { showSuccessToast, showErrorToast } = useToast();

    const [formData, setFormData] = useState({
        name: calendar.name,
        description: calendar.description || '',
        color: calendar.color || DEFAULT_CALENDAR_COLOR,
        enabled: calendar.enabled,
        sync_direction: calendar.sync_direction,
        sync_interval_minutes: calendar.sync_interval_minutes,
        conflict_resolution: calendar.conflict_resolution,
    });
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (isOpen) {
            setFormData({
                name: calendar.name,
                description: calendar.description || '',
                color: calendar.color || DEFAULT_CALENDAR_COLOR,
                enabled: calendar.enabled,
                sync_direction: calendar.sync_direction,
                sync_interval_minutes: calendar.sync_interval_minutes,
                conflict_resolution: calendar.conflict_resolution,
            });
            setError('');
        }
    }, [isOpen, calendar]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!formData.name.trim()) {
            setError(
                t(
                    'profile.caldavWizard.calendarNameRequired',
                    'Calendar name is required'
                )
            );
            return;
        }

        if (
            formData.sync_interval_minutes < 1 ||
            formData.sync_interval_minutes > 1440
        ) {
            setError(
                t(
                    'profile.editCalendar.intervalError',
                    'Sync interval must be between 1 and 1440 minutes'
                )
            );
            return;
        }

        setIsSubmitting(true);

        try {
            await updateCalendar(calendar.id, {
                name: formData.name,
                description: formData.description || null,
                color: formData.color,
                enabled: formData.enabled,
                sync_direction: formData.sync_direction,
                sync_interval_minutes: formData.sync_interval_minutes,
                conflict_resolution: formData.conflict_resolution,
            });

            showSuccessToast(
                t('profile.editCalendar.updateSuccess', 'Calendar updated')
            );
            onSaved();
        } catch (err: any) {
            const errorMessage =
                err.message ||
                t(
                    'profile.editCalendar.updateError',
                    "Couldn't update calendar. Try again."
                );
            setError(errorMessage);
            showErrorToast(errorMessage);
        } finally {
            setIsSubmitting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <Dialog
            title={t('profile.editCalendar.title', 'Edit Calendar')}
            onClose={onClose}
            size="lg"
            showClose
            locked={isSubmitting}
            onSubmit={handleSubmit}
            footer={
                <>
                    <Button
                        variant="secondary"
                        onClick={onClose}
                        disabled={isSubmitting}
                    >
                        {t('common.cancel', 'Cancel')}
                    </Button>
                    <Button type="submit" disabled={isSubmitting}>
                        {isSubmitting
                            ? t('common.saving', 'Saving…')
                            : t('common.save', 'Save Changes')}
                    </Button>
                </>
            }
        >
            <div className="space-y-4 pt-1">
                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t(
                            'profile.caldavWizard.calendarName',
                            'Calendar name'
                        )}{' '}
                        <span className="text-red-500">*</span>
                    </label>
                    <input
                        type="text"
                        value={formData.name}
                        onChange={(e) =>
                            setFormData({ ...formData, name: e.target.value })
                        }
                        disabled={isSubmitting}
                        className={`${FORM.input} w-full block`}
                    />
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('profile.caldavWizard.description', 'Description')}
                    </label>
                    <textarea
                        value={formData.description}
                        onChange={(e) =>
                            setFormData({
                                ...formData,
                                description: e.target.value,
                            })
                        }
                        disabled={isSubmitting}
                        rows={3}
                        className={`${FORM.textarea} w-full block resize-none`}
                    />
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        {t('profile.caldavWizard.color', 'Color')}
                    </label>
                    <ColorPicker
                        allowNone={false}
                        disabled={isSubmitting}
                        value={formData.color}
                        onChange={(color) =>
                            setFormData({ ...formData, color })
                        }
                    />
                </div>

                <div>
                    <label className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            checked={formData.enabled}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    enabled: e.target.checked,
                                })
                            }
                            disabled={isSubmitting}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 disabled:opacity-50"
                        />
                        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                            {t(
                                'profile.editCalendar.enableSync',
                                'Enable synchronization'
                            )}
                        </span>
                    </label>
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t(
                            'profile.caldavWizard.syncDirection',
                            'Sync direction'
                        )}
                    </label>
                    <select
                        value={formData.sync_direction}
                        onChange={(e) =>
                            setFormData({
                                ...formData,
                                sync_direction: e.target.value as
                                    'bidirectional' | 'pull_only' | 'push_only',
                            })
                        }
                        disabled={isSubmitting}
                        className={`${FORM.select} block w-full`}
                    >
                        <option value="bidirectional">
                            {t(
                                'profile.caldavWizard.bidirectional',
                                'Bidirectional (sync both ways)'
                            )}
                        </option>
                        <option value="pull_only">
                            {t(
                                'profile.caldavWizard.pullOnly',
                                'Pull only (from server to Tasks)'
                            )}
                        </option>
                        <option value="push_only">
                            {t(
                                'profile.caldavWizard.pushOnly',
                                'Push only (from Tasks to server)'
                            )}
                        </option>
                    </select>
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t(
                            'profile.caldavWizard.syncInterval',
                            'Sync interval (minutes)'
                        )}
                    </label>
                    <input
                        type="number"
                        min="1"
                        max="1440"
                        value={formData.sync_interval_minutes}
                        onChange={(e) =>
                            setFormData({
                                ...formData,
                                sync_interval_minutes: parseInt(e.target.value),
                            })
                        }
                        disabled={isSubmitting}
                        className={`${FORM.input} w-full block`}
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        {t(
                            'profile.caldavWizard.syncIntervalHelp',
                            'How often to automatically sync (5-1440 minutes)'
                        )}
                    </p>
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t(
                            'profile.caldavWizard.conflictPolicy',
                            'Conflict resolution'
                        )}
                    </label>
                    <select
                        value={formData.conflict_resolution}
                        onChange={(e) =>
                            setFormData({
                                ...formData,
                                conflict_resolution: e.target.value as
                                    | 'last_write_wins'
                                    | 'local_wins'
                                    | 'remote_wins'
                                    | 'manual',
                            })
                        }
                        disabled={isSubmitting}
                        className={`${FORM.select} block w-full`}
                    >
                        <option value="manual">
                            {t(
                                'profile.caldavWizard.manual',
                                'Ask me (manual resolution)'
                            )}
                        </option>
                        <option value="last_write_wins">
                            {t(
                                'profile.caldavWizard.lastWriteWins',
                                'Last modified wins (automatic)'
                            )}
                        </option>
                        <option value="local_wins">
                            {t(
                                'profile.caldavWizard.localWins',
                                'Local always wins'
                            )}
                        </option>
                        <option value="remote_wins">
                            {t(
                                'profile.caldavWizard.remoteWins',
                                'Remote always wins'
                            )}
                        </option>
                    </select>
                </div>

                {error && (
                    <div className="p-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 rounded-md">
                        <p className="text-sm text-red-800 dark:text-red-200">
                            {error}
                        </p>
                    </div>
                )}
            </div>
        </Dialog>
    );
};

export default EditCalendarModal;
