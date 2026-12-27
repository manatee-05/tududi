import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Person, RelationshipType } from '../../entities/Person';
import { joinBirthday, monthNames, parseBirthday } from '../../utils/birthday';
import ColorPicker from '../Shared/ColorPicker';
import EntitySidePanel from '../SidePanel/EntitySidePanel';
import {
    SidePanelField,
    SidePanelSection,
    sidePanelInputClass,
} from '../SidePanel/SidePanelParts';

interface PersonModalProps {
    person: Person | null;
    onSave: (data: Partial<Person>) => Promise<void>;
    onClose: () => void;
}

const RELATIONSHIP_TYPES: { value: RelationshipType; label: string }[] = [
    { value: 'family', label: 'Family' },
    { value: 'work', label: 'Work' },
    { value: 'friend', label: 'Friend' },
    { value: 'other', label: 'Other' },
];

interface PersonFormState {
    name: string;
    relationshipType: RelationshipType;
    email: string;
    phone: string;
    notes: string;
    color: string;
    birthYear: string;
    birthMonth: string;
    birthDay: string;
}

const toFormState = (person: Person | null): PersonFormState => {
    const { year, month, day } = parseBirthday(person?.birthday);
    return {
        name: person?.name ?? '',
        relationshipType: person?.relationship_type ?? 'other',
        email: person?.email ?? '',
        phone: person?.phone ?? '',
        notes: person?.notes ?? '',
        color: person?.color ?? '',
        birthYear: year,
        birthMonth: month,
        birthDay: day,
    };
};

// Mounted only while open (the people list and the sidebar both do this),
// so the panel is always open here.
const PersonModal: React.FC<PersonModalProps> = ({
    person,
    onSave,
    onClose,
}) => {
    const { t } = useTranslation();
    const [form, setForm] = useState<PersonFormState>(() =>
        toFormState(person)
    );
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setForm(toFormState(person));
        setError(null);
    }, [person]);

    const setField = <K extends keyof PersonFormState>(
        key: K,
        value: PersonFormState[K]
    ) => setForm((prev) => ({ ...prev, [key]: value }));

    const hasUnsavedChanges = () => {
        const original = toFormState(person);
        return (Object.keys(original) as (keyof PersonFormState)[]).some(
            (key) => form[key] !== original[key]
        );
    };

    const handleSubmit = async () => {
        if (!form.name.trim()) {
            setError(t('people.nameRequired', 'Enter a name.'));
            return;
        }
        const birthday = joinBirthday({
            year: form.birthYear.trim(),
            month: form.birthMonth,
            day: form.birthDay,
        });
        if (birthday === null) {
            setError(
                t(
                    'people.birthdayInvalid',
                    'Enter a birthday with a month and a day, or leave it empty.'
                )
            );
            return;
        }
        setSaving(true);
        setError(null);
        try {
            await onSave({
                name: form.name.trim(),
                relationship_type: form.relationshipType,
                email: form.email.trim() || null,
                phone: form.phone.trim() || null,
                notes: form.notes.trim() || null,
                color: form.color || null,
                // Only when it changed: sending it stops the updates from
                // Google Contacts.
                ...(birthday === (person?.birthday ?? '')
                    ? {}
                    : { birthday: birthday || null }),
            });
            onClose();
        } catch (err: unknown) {
            setError(
                err instanceof Error
                    ? err.message
                    : t('errors.savePerson', "Couldn't save person. Try again.")
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <EntitySidePanel
            isOpen
            onClose={onClose}
            title={
                person
                    ? t('actions.editPerson', 'Edit Person')
                    : t('people.newPerson', 'New Person')
            }
            submitLabel={person ? 'Save Changes' : 'Create Person'}
            isSubmitting={saving}
            isDirty={hasUnsavedChanges()}
            error={error}
            onSubmit={handleSubmit}
            testId="person-panel"
        >
            <SidePanelField
                label={t('people.name', 'Name')}
                htmlFor="personName"
            >
                <input
                    id="personName"
                    type="text"
                    value={form.name}
                    onChange={(e) => setField('name', e.target.value)}
                    required
                    className={sidePanelInputClass}
                    placeholder={t(
                        'people.namePlaceholder',
                        'Dad, Partner, Alice'
                    )}
                />
            </SidePanelField>

            <SidePanelField
                label={t('people.relationship', 'Relationship')}
                htmlFor="personRelationship"
            >
                <select
                    id="personRelationship"
                    value={form.relationshipType}
                    onChange={(e) =>
                        setField(
                            'relationshipType',
                            e.target.value as RelationshipType
                        )
                    }
                    className={sidePanelInputClass}
                >
                    {RELATIONSHIP_TYPES.map((rt) => (
                        <option key={rt.value} value={rt.value}>
                            {rt.label}
                        </option>
                    ))}
                </select>
            </SidePanelField>

            <SidePanelField
                label={t('people.email', 'Email')}
                htmlFor="personEmail"
            >
                <input
                    id="personEmail"
                    type="email"
                    value={form.email}
                    onChange={(e) => setField('email', e.target.value)}
                    className={sidePanelInputClass}
                    placeholder="optional@example.com"
                />
            </SidePanelField>

            <SidePanelField
                label={t('people.phone', 'Phone')}
                htmlFor="personPhone"
            >
                <input
                    id="personPhone"
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setField('phone', e.target.value)}
                    className={sidePanelInputClass}
                    placeholder="+1 555 000 0000"
                />
            </SidePanelField>

            <SidePanelField
                label={t('people.birthday', 'Birthday')}
                htmlFor="personBirthMonth"
            >
                <div className="flex gap-2">
                    <select
                        id="personBirthMonth"
                        value={form.birthMonth}
                        onChange={(e) => setField('birthMonth', e.target.value)}
                        className={`${sidePanelInputClass} min-w-0 flex-1`}
                    >
                        <option value="">
                            {t('people.birthMonth', 'Month')}
                        </option>
                        {monthNames().map((name, index) => (
                            <option key={name} value={index + 1}>
                                {name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={form.birthDay}
                        onChange={(e) => setField('birthDay', e.target.value)}
                        aria-label={t('people.birthDay', 'Day')}
                        className={`${sidePanelInputClass} !w-20`}
                    >
                        <option value="">{t('people.birthDay', 'Day')}</option>
                        {Array.from({ length: 31 }, (_, index) => (
                            <option key={index} value={index + 1}>
                                {index + 1}
                            </option>
                        ))}
                    </select>
                    <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={form.birthYear}
                        onChange={(e) => setField('birthYear', e.target.value)}
                        aria-label={t(
                            'people.birthYearLabel',
                            'Year of birth, optional'
                        )}
                        placeholder={t('people.birthYear', 'Year (optional)')}
                        className={`${sidePanelInputClass} !w-32`}
                    />
                </div>
                {person?.birthday_from_google && (
                    <p className="mt-1.5 text-xs text-gray-600 dark:text-gray-400">
                        {t(
                            'people.birthdayFromGoogle',
                            'Comes from Google Contacts. Changing it here stops the daily update.'
                        )}
                    </p>
                )}
            </SidePanelField>

            <SidePanelField
                label={t('people.notes', 'Notes')}
                htmlFor="personNotes"
            >
                <textarea
                    id="personNotes"
                    value={form.notes}
                    onChange={(e) => setField('notes', e.target.value)}
                    rows={3}
                    className={`${sidePanelInputClass} resize-none`}
                    placeholder={t(
                        'people.notesPlaceholder',
                        'Anything worth remembering'
                    )}
                />
            </SidePanelField>

            <SidePanelSection title={t('people.color', 'Color')}>
                <ColorPicker
                    value={form.color}
                    onChange={(color) => setField('color', color)}
                />
            </SidePanelSection>
        </EntitySidePanel>
    );
};

export default PersonModal;
