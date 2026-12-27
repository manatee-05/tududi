import React, { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExclamationCircleIcon } from '@heroicons/react/24/outline';
import { useStore } from '../../store/useStore';
import { FORM } from '../../constants/formClasses';
import {
    DEFAULT_EISENHOWER,
    DEFAULT_QUADRANT_COLORS,
    EisenhowerSettings,
    QUADRANT_KEYS,
    QuadrantKey,
} from '../../utils/eisenhower';
import Button from '../Shared/Button';
import ColorPicker from '../Shared/ColorPicker';
import Dialog from '../Shared/Dialog';
import TagInput from '../Tag/TagInput';

const DUE_CHOICES = [0, 1, 2, 3, 5, 7, 14, 30];
// The same characters the server refuses in tag names.
const BAD_TAG = /[#%&{}\\<>*?/$!'"@+`|=]/;

interface EisenhowerSettingsDialogProps {
    settings: EisenhowerSettings;
    labels: Record<QuadrantKey, { name: string; position: string }>;
    onSave: (settings: EisenhowerSettings) => Promise<void>;
    onClose: () => void;
}

const withPending = (tags: string[], pending: string): string[] => {
    const name = pending.trim();
    if (!name || tags.some((tag) => tag.toLowerCase() === name.toLowerCase())) {
        return tags;
    }
    return [...tags, name];
};

const EisenhowerSettingsDialog: React.FC<EisenhowerSettingsDialogProps> = ({
    settings,
    labels,
    onSave,
    onClose,
}) => {
    const { t } = useTranslation();
    const id = useId();
    const { tags, hasLoaded, isLoading, isError, loadTags } = useStore(
        (state) => state.tagsStore
    );

    const [quadrants, setQuadrants] = useState(settings.quadrants);
    const [urgentTags, setUrgentTags] = useState(settings.urgent.tags);
    const [urgentPending, setUrgentPending] = useState('');
    const [dueDays, setDueDays] = useState(settings.urgent.due_within_days);
    const [importantTags, setImportantTags] = useState(settings.important.tags);
    const [importantPending, setImportantPending] = useState('');
    const [minPriority, setMinPriority] = useState(
        settings.important.min_priority
    );
    const [showErrors, setShowErrors] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        if (!hasLoaded && !isLoading && !isError) loadTags();
    }, [hasLoaded, isLoading, isError, loadTags]);

    // Text typed without pressing Enter still counts as a tag.
    const allUrgentTags = withPending(urgentTags, urgentPending);
    const allImportantTags = withPending(importantTags, importantPending);

    const badTagError = (names: string[]) => {
        const bad = names.find(
            (name) => BAD_TAG.test(name) || name.trim().length > 50
        );
        return bad
            ? t('tasks.eisenhower.badTag', {
                  name: bad,
                  defaultValue:
                      '"{{name}}" can\'t be a tag. Use up to 50 letters, numbers, spaces or dashes.',
              })
            : null;
    };
    const shared = allImportantTags.find((name) =>
        allUrgentTags.some(
            (other) => other.toLowerCase() === name.toLowerCase()
        )
    );
    const urgentError =
        badTagError(allUrgentTags) ??
        (allUrgentTags.length === 0 && dueDays === null
            ? t(
                  'tasks.eisenhower.urgentRuleMissing',
                  'Add a tag or choose a due date'
              )
            : null);
    const importantError =
        badTagError(allImportantTags) ??
        (shared
            ? t('tasks.eisenhower.sharedTag', {
                  name: shared,
                  defaultValue:
                      '"{{name}}" already marks tasks as urgent. Use a different tag here.',
              })
            : allImportantTags.length === 0 && minPriority === null
              ? t(
                    'tasks.eisenhower.importantRuleMissing',
                    'Add a tag or choose a priority'
                )
              : null);
    const hasErrors = Boolean(urgentError || importantError);

    const save = async (next: EisenhowerSettings) => {
        if (saving) return;
        setSaving(true);
        setSaveError(null);
        try {
            await onSave(next);
        } catch (error) {
            console.error('Failed to save the Eisenhower settings:', error);
            setSaveError(
                t(
                    'tasks.eisenhower.saveError',
                    "Couldn't save the categories. Try again."
                )
            );
            setSaving(false);
        }
    };

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (hasErrors) {
            setShowErrors(true);
            document
                .getElementById(
                    urgentError ? `${id}-urgent-tags` : `${id}-important-tags`
                )
                ?.focus();
            return;
        }
        save({
            quadrants,
            urgent: { tags: allUrgentTags, due_within_days: dueDays },
            important: { tags: allImportantTags, min_priority: minPriority },
        });
    };

    // Only fills the form in, so Cancel still brings the saved setup back.
    const fillDefaults = () => {
        setQuadrants(DEFAULT_EISENHOWER.quadrants);
        setUrgentTags(DEFAULT_EISENHOWER.urgent.tags);
        setDueDays(DEFAULT_EISENHOWER.urgent.due_within_days);
        setImportantTags(DEFAULT_EISENHOWER.important.tags);
        setMinPriority(DEFAULT_EISENHOWER.important.min_priority);
    };

    const setQuadrant = (
        key: QuadrantKey,
        change: { name?: string; color?: string }
    ) =>
        setQuadrants((prev) => ({
            ...prev,
            [key]: { ...prev[key], ...change },
        }));

    const renderError = (errorId: string, message: string | null) =>
        showErrors &&
        message && (
            <p
                id={errorId}
                className="mt-1.5 flex items-center gap-1.5 text-sm text-red-700 dark:text-red-400"
            >
                <ExclamationCircleIcon className="h-4 w-4 flex-shrink-0" />
                {message}
            </p>
        );

    const heading =
        'text-sm font-semibold text-gray-900 dark:text-gray-100 mb-1';
    const hint = 'text-sm text-gray-500 dark:text-gray-400 mb-3';

    return (
        <Dialog
            title={t('tasks.eisenhower.editTitle', 'Edit Categories')}
            onClose={onClose}
            locked={saving}
            size="lg"
            showClose
            onSubmit={handleSubmit}
            testId="eisenhower-settings"
            footer={
                <>
                    <Button
                        variant="ghost"
                        className="mr-auto"
                        disabled={saving}
                        onClick={fillDefaults}
                    >
                        {t('tasks.eisenhower.reset', 'Reset to Defaults')}
                    </Button>
                    <Button
                        variant="secondary"
                        disabled={saving}
                        onClick={onClose}
                    >
                        {t('common.cancel', 'Cancel')}
                    </Button>
                    <Button
                        type="submit"
                        disabled={saving}
                        aria-disabled={hasErrors || undefined}
                        className={hasErrors ? 'opacity-50' : ''}
                    >
                        {saving
                            ? t('common.saving', 'Saving...')
                            : t('tasks.eisenhower.save', 'Save Categories')}
                    </Button>
                </>
            }
        >
            {saveError && (
                <div
                    role="alert"
                    className="mb-4 flex items-center gap-1.5 text-sm text-red-700 dark:text-red-400"
                >
                    <ExclamationCircleIcon className="h-4 w-4 flex-shrink-0" />
                    {saveError}
                </div>
            )}

            <div className="grid gap-x-8 gap-y-5 pt-1 sm:grid-cols-2">
                {QUADRANT_KEYS.map((key) => (
                    <div
                        key={key}
                        role="group"
                        aria-label={labels[key].position}
                    >
                        <label
                            htmlFor={`${id}-${key}`}
                            className={`${FORM.label} mb-1.5`}
                        >
                            {labels[key].position}
                        </label>
                        <input
                            id={`${id}-${key}`}
                            type="text"
                            maxLength={40}
                            value={quadrants[key]?.name ?? ''}
                            placeholder={labels[key].name}
                            onChange={(event) =>
                                setQuadrant(key, { name: event.target.value })
                            }
                            className={`${FORM.input} mb-3 w-full`}
                        />
                        <ColorPicker
                            value={
                                quadrants[key]?.color ||
                                DEFAULT_QUADRANT_COLORS[key]
                            }
                            allowNone={false}
                            onChange={(color) => setQuadrant(key, { color })}
                        />
                    </div>
                ))}
            </div>

            <section className="mt-8">
                <h3 className={heading}>
                    {t('tasks.eisenhower.urgentTitle', 'What Counts as Urgent')}
                </h3>
                <p className={hint}>
                    {t(
                        'tasks.eisenhower.urgentHelp',
                        'A task is urgent when it has one of these tags or is due soon.'
                    )}
                </p>
                <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                    <div>
                        <label
                            htmlFor={`${id}-urgent-tags`}
                            className={`${FORM.label} mb-1.5`}
                        >
                            {t('tasks.eisenhower.tags', 'Tags')}
                        </label>
                        <TagInput
                            inputId={`${id}-urgent-tags`}
                            initialTags={urgentTags}
                            onTagsChange={setUrgentTags}
                            onPendingChange={setUrgentPending}
                            availableTags={tags}
                            invalid={showErrors && Boolean(urgentError)}
                            describedBy={`${id}-urgent-error`}
                        />
                        {renderError(`${id}-urgent-error`, urgentError)}
                    </div>
                    <div>
                        <label
                            htmlFor={`${id}-due`}
                            className={`${FORM.label} mb-1.5`}
                        >
                            {t('tasks.eisenhower.dueDate', 'Due date')}
                        </label>
                        <select
                            id={`${id}-due`}
                            value={dueDays ?? ''}
                            onChange={(event) =>
                                setDueDays(
                                    event.target.value === ''
                                        ? null
                                        : Number(event.target.value)
                                )
                            }
                            className={`${FORM.select} w-full`}
                        >
                            <option value="">
                                {t(
                                    'tasks.eisenhower.dueIgnored',
                                    "Doesn't count"
                                )}
                            </option>
                            {[
                                ...new Set([
                                    ...DUE_CHOICES,
                                    ...(dueDays === null ? [] : [dueDays]),
                                ]),
                            ]
                                .sort((a, b) => a - b)
                                .map((days) => (
                                    <option key={days} value={days}>
                                        {days === 0
                                            ? t(
                                                  'tasks.eisenhower.dueToday',
                                                  'Due today or overdue'
                                              )
                                            : days === 1
                                              ? t(
                                                    'tasks.eisenhower.dueTomorrow',
                                                    'Due by tomorrow'
                                                )
                                              : t(
                                                    'tasks.eisenhower.dueWithin',
                                                    {
                                                        days,
                                                        defaultValue:
                                                            'Due within {{days}} days',
                                                    }
                                                )}
                                    </option>
                                ))}
                        </select>
                    </div>
                </div>
            </section>

            <section className="mt-8">
                <h3 className={heading}>
                    {t(
                        'tasks.eisenhower.importantTitle',
                        'What Counts as Important'
                    )}
                </h3>
                <p className={hint}>
                    {t(
                        'tasks.eisenhower.importantHelp',
                        'A task is important when it has one of these tags or a high enough priority.'
                    )}
                </p>
                <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                    <div>
                        <label
                            htmlFor={`${id}-important-tags`}
                            className={`${FORM.label} mb-1.5`}
                        >
                            {t('tasks.eisenhower.tags', 'Tags')}
                        </label>
                        <TagInput
                            inputId={`${id}-important-tags`}
                            initialTags={importantTags}
                            onTagsChange={setImportantTags}
                            onPendingChange={setImportantPending}
                            availableTags={tags}
                            invalid={showErrors && Boolean(importantError)}
                            describedBy={`${id}-important-error`}
                        />
                        {renderError(`${id}-important-error`, importantError)}
                    </div>
                    <div>
                        <label
                            htmlFor={`${id}-priority`}
                            className={`${FORM.label} mb-1.5`}
                        >
                            {t('tasks.eisenhower.priority', 'Priority')}
                        </label>
                        <select
                            id={`${id}-priority`}
                            value={minPriority ?? ''}
                            onChange={(event) =>
                                setMinPriority(
                                    event.target.value === ''
                                        ? null
                                        : Number(event.target.value)
                                )
                            }
                            className={`${FORM.select} w-full`}
                        >
                            <option value="">
                                {t(
                                    'tasks.eisenhower.priorityIgnored',
                                    "Doesn't count"
                                )}
                            </option>
                            <option value={0}>
                                {t(
                                    'tasks.eisenhower.priorityLow',
                                    'Low or higher'
                                )}
                            </option>
                            <option value={1}>
                                {t(
                                    'tasks.eisenhower.priorityMedium',
                                    'Medium or higher'
                                )}
                            </option>
                            <option value={2}>
                                {t('tasks.eisenhower.priorityHigh', 'High')}
                            </option>
                        </select>
                    </div>
                </div>
            </section>
        </Dialog>
    );
};

export default EisenhowerSettingsDialog;
