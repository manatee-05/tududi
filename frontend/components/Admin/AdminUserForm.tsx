import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    ChevronDownIcon,
    CheckIcon,
    ClipboardDocumentIcon,
    EyeIcon,
    EyeSlashIcon,
    KeyIcon,
    MinusIcon,
} from '@heroicons/react/24/outline';
import { useHostedMode } from '../../hooks/useHostedMode';
import { PlanLimitError } from '../../utils/planLimits';
import { fetchPeople } from '../../utils/peopleService';
import { Person } from '../../entities/Person';
import { generatePassword } from '../../utils/passwordPolicy';
import {
    AdminUser,
    createAdminUser,
    updateAdminUser,
} from '../../utils/adminService';
import { capabilityHint, capabilityName, roleName } from './roleLabels';
import {
    Capabilities,
    CAPABILITY_IDS,
    ROLE_IDS,
    RoleId,
} from '../../entities/Role';
import { AdminDialog, BUTTON, INPUT } from './ui';
import { personName } from './format';

// Adds an account, or changes one.
const AdminUserForm: React.FC<{
    onClose: () => void;
    onCreated: (user: AdminUser) => void;
    onUpdated: (user: AdminUser) => void;
    editingUser?: AdminUser | null;
    roleDefaults?: Partial<Record<RoleId, Capabilities>> | null;
}> = ({ onClose, onCreated, onUpdated, editingUser, roleDefaults }) => {
    const { t } = useTranslation();
    const hosted = useHostedMode();
    const [email, setEmail] = useState(editingUser?.email ?? '');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [passwordCopied, setPasswordCopied] = useState(false);
    const [name, setName] = useState(editingUser?.name ?? '');
    const [surname, setSurname] = useState(editingUser?.surname ?? '');
    const [role, setRole] = useState<RoleId>(editingUser?.role ?? 'user');
    const [requireVerification, setRequireVerification] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isRoleDropdownOpen, setIsRoleDropdownOpen] = useState(false);
    const roleDropdownRef = useRef<HTMLDivElement>(null);
    const [unlinkedPeople, setUnlinkedPeople] = useState<Person[]>([]);
    const [selectedPersonUid, setSelectedPersonUid] = useState<string>('');

    const isValidEmail = (value: string) => {
        return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
    };

    // A member can be added without an email. There is then nothing to sign
    // in with, so no password or invitation.
    const hasEmail = email.trim() !== '';

    // What the chosen role allows. An account that is being edited and keeps
    // its role shows what it really has, otherwise the role's defaults.
    const permissions: Capabilities | null =
        editingUser && role === editingUser.role && editingUser.capabilities
            ? editingUser.capabilities
            : (roleDefaults?.[role] ?? null);

    // The roles the server offers (an account admin gets only its account's).
    // On tududi Cloud nobody is made superadmin here, and an account owner
    // always stays an admin of its account.
    const offeredRoles: RoleId[] = roleDefaults
        ? (Object.keys(roleDefaults) as RoleId[])
        : ROLE_IDS;
    const roleOptions: RoleId[] =
        editingUser?.is_account_owner ||
        (hosted && editingUser?.role === 'admin')
            ? [editingUser.role]
            : offeredRoles.filter((id) => !(hosted && id === 'admin'));
    const roleLocked = roleOptions.length <= 1;

    useEffect(() => {
        if (editingUser) return;
        fetchPeople({ unlinked: true })
            .then(setUnlinkedPeople)
            .catch(() => setUnlinkedPeople([]));
    }, [editingUser]);

    const handleGeneratePassword = () => {
        setPassword(generatePassword());
        // Shown in the clear so the admin can see and hand it over.
        setShowPassword(true);
        setPasswordCopied(false);
    };

    const handleCopyPassword = async () => {
        try {
            await navigator.clipboard.writeText(password);
            setPasswordCopied(true);
            setTimeout(() => setPasswordCopied(false), 2000);
        } catch {
            setError(
                t(
                    'admin.failedToCopyPassword',
                    "Couldn't copy to clipboard. Try again."
                )
            );
        }
    };

    const handlePersonSelect = (uid: string) => {
        setSelectedPersonUid(uid);
        if (!uid) return;
        const person = unlinkedPeople.find((p) => p.uid === uid);
        if (!person) return;
        const parts = person.name.trim().split(' ');
        setName(parts[0] || '');
        setSurname(parts.slice(1).join(' ') || '');
        if (person.email) setEmail(person.email);
    };

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                roleDropdownRef.current &&
                !roleDropdownRef.current.contains(event.target as Node)
            ) {
                setIsRoleDropdownOpen(false);
            }
        };

        if (isRoleDropdownOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isRoleDropdownOpen]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        if (hasEmail && !isValidEmail(email)) {
            setError(t('errors.invalidEmail', 'Enter a valid email address.'));
            return;
        }
        if (!hasEmail && !name.trim() && !surname.trim()) {
            setError(
                t(
                    'admin.nameRequiredWithoutEmail',
                    'Enter a name when there is no email'
                )
            );
            return;
        }
        const passwordToSend = hasEmail ? password : '';
        // Password is optional for new users: leaving it blank sends an
        // invitation email so the member sets their own.
        setSubmitting(true);
        try {
            if (editingUser) {
                const user = await updateAdminUser(editingUser.id, {
                    email: email || undefined,
                    name,
                    surname,
                    role,
                    password: passwordToSend || undefined,
                });
                onUpdated(user);
            } else {
                const user = await createAdminUser({
                    email: email.trim() || undefined,
                    name,
                    surname,
                    role,
                    password: passwordToSend || undefined,
                    person_uid: selectedPersonUid || undefined,
                    require_verification:
                        requireVerification && !!passwordToSend,
                });
                onCreated(user);
            }
            onClose();
        } catch (err: any) {
            if (err instanceof PlanLimitError) {
                onClose();
                return;
            }
            setError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AdminDialog
            title={
                editingUser
                    ? t('adminArea.users.editTitle', 'Edit {{name}}', {
                          name: personName(editingUser),
                      })
                    : t('adminArea.users.add', 'Add User')
            }
            onClose={onClose}
            testId="admin-user-form"
        >
            <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
                {!editingUser && unlinkedPeople.length > 0 && (
                    <div>
                        <label
                            htmlFor="admin-user-contact"
                            className="block text-sm text-gray-700 dark:text-gray-300 mb-1"
                        >
                            {t(
                                'admin.turnContactIntoAccount',
                                'Turn one of your contacts into this account (optional)'
                            )}
                        </label>
                        <select
                            id="admin-user-contact"
                            data-testid="admin-user-contact"
                            className={INPUT}
                            value={selectedPersonUid}
                            onChange={(e) => handlePersonSelect(e.target.value)}
                        >
                            <option value="">
                                {t('adminArea.users.noContact', 'None')}
                            </option>
                            {unlinkedPeople.map((p) => (
                                <option key={p.uid} value={p.uid}>
                                    {p.name}
                                    {p.email ? ` (${p.email})` : ''}
                                </option>
                            ))}
                        </select>
                        {selectedPersonUid && (
                            <p
                                className="mt-1 text-xs text-gray-500 dark:text-gray-400"
                                data-testid="admin-user-contact-note"
                            >
                                {t(
                                    'admin.turnContactNote',
                                    'The contact keeps its history, so tasks assigned to it stay assigned. Your private notes on it are not carried over.'
                                )}
                            </p>
                        )}
                    </div>
                )}
                <div>
                    <label
                        htmlFor="admin-user-email"
                        className="block text-sm text-gray-700 dark:text-gray-300 mb-1"
                    >
                        {t('admin.email', 'Email')}
                        <span className="text-xs text-gray-500 dark:text-gray-400 ml-2">
                            ({t('admin.emailOptional', 'optional')})
                        </span>
                    </label>
                    <input
                        id="admin-user-email"
                        type="email"
                        className={INPUT}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        data-testid="admin-user-email"
                    />
                    {!hasEmail && (
                        <p
                            className="mt-1 text-xs text-gray-500 dark:text-gray-400"
                            data-testid="no-email-hint"
                        >
                            {editingUser
                                ? t(
                                      'admin.noEmailHintEdit',
                                      'This member has no email. Add one to invite them, or give them a sign-in link.'
                                  )
                                : t(
                                      'admin.noEmailHint',
                                      'Without an email this member has no password, but can still be in groups and be assigned tasks. You can give them a sign-in link or add an email later.'
                                  )}
                        </p>
                    )}
                </div>
                <div>
                    <label
                        htmlFor="admin-user-name"
                        className="block text-sm text-gray-700 dark:text-gray-300 mb-1"
                    >
                        {t('admin.name', 'Name')}
                    </label>
                    <input
                        id="admin-user-name"
                        type="text"
                        className={INPUT}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </div>
                <div>
                    <label
                        htmlFor="admin-user-surname"
                        className="block text-sm text-gray-700 dark:text-gray-300 mb-1"
                    >
                        {t('admin.surname', 'Surname')}
                    </label>
                    <input
                        id="admin-user-surname"
                        type="text"
                        className={INPUT}
                        value={surname}
                        onChange={(e) => setSurname(e.target.value)}
                    />
                </div>
                {hasEmail && (
                    <div>
                        <label
                            htmlFor="admin-user-password"
                            className="block text-sm text-gray-700 dark:text-gray-300 mb-1"
                        >
                            {t('admin.password', 'Password')}
                            <span className="text-xs text-gray-500 dark:text-gray-400 ml-2">
                                (
                                {editingUser
                                    ? t(
                                          'admin.passwordOptional',
                                          'Leave blank to keep current'
                                      )
                                    : t(
                                          'admin.passwordInviteHint',
                                          'Leave blank to send an invitation email'
                                      )}
                                )
                            </span>
                        </label>
                        <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                                <input
                                    id="admin-user-password"
                                    type={showPassword ? 'text' : 'password'}
                                    className={`${INPUT} pr-16`}
                                    value={password}
                                    onChange={(e) => {
                                        setPassword(e.target.value);
                                        setPasswordCopied(false);
                                    }}
                                    minLength={8}
                                    autoComplete="new-password"
                                    data-testid="admin-user-password"
                                />
                                <div className="absolute inset-y-0 right-2 flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setShowPassword(!showPassword)
                                        }
                                        aria-label={
                                            showPassword
                                                ? t(
                                                      'admin.hidePassword',
                                                      'Hide Password'
                                                  )
                                                : t(
                                                      'admin.showPassword',
                                                      'Show Password'
                                                  )
                                        }
                                        aria-pressed={showPassword}
                                        data-testid="toggle-password-visibility"
                                        className="hit-area p-1 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 focus:outline-none"
                                    >
                                        {showPassword ? (
                                            <EyeSlashIcon className="h-4 w-4" />
                                        ) : (
                                            <EyeIcon className="h-4 w-4" />
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleCopyPassword}
                                        disabled={!password}
                                        aria-label={t(
                                            'admin.copyPassword',
                                            'Copy Password'
                                        )}
                                        data-testid="copy-password"
                                        className="hit-area p-1 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                        {passwordCopied ? (
                                            <CheckIcon className="h-4 w-4 text-green-600 dark:text-green-400" />
                                        ) : (
                                            <ClipboardDocumentIcon className="h-4 w-4" />
                                        )}
                                    </button>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleGeneratePassword}
                                title={t(
                                    'admin.generatePasswordTitle',
                                    'Generate a Secure Random Password'
                                )}
                                data-testid="generate-password"
                                className="inline-flex items-center gap-1 px-3 py-2 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors whitespace-nowrap"
                            >
                                <KeyIcon className="h-4 w-4" />
                                {t(
                                    'admin.generatePassword',
                                    'Generate Password'
                                )}
                            </button>
                        </div>
                    </div>
                )}
                <div>
                    <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                        {t('admin.role', 'Role')}
                    </label>
                    <div className="relative" ref={roleDropdownRef}>
                        <button
                            type="button"
                            data-testid="role-trigger"
                            className="w-full inline-flex justify-between items-center rounded border border-gray-300 dark:border-gray-600 shadow-sm px-3 py-2 bg-white dark:bg-gray-700 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                            disabled={roleLocked}
                            onClick={() =>
                                setIsRoleDropdownOpen(!isRoleDropdownOpen)
                            }
                        >
                            <span>{roleName(t, role, hosted)}</span>
                            <ChevronDownIcon
                                className={`h-4 w-4 text-gray-500 dark:text-gray-300 transition-transform ${
                                    isRoleDropdownOpen ? 'rotate-180' : ''
                                }`}
                            />
                        </button>
                        {isRoleDropdownOpen && !roleLocked && (
                            <div className="absolute animate-menu-in mt-1 w-full rounded-md shadow-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 focus:outline-none z-50">
                                <div className="p-1">
                                    {roleOptions.map((id) => (
                                        <button
                                            key={id}
                                            type="button"
                                            data-testid={`role-option-${id}`}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setRole(id);
                                                setIsRoleDropdownOpen(false);
                                            }}
                                            className="block w-full text-left px-4 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="text-gray-900 dark:text-gray-100">
                                                    {roleName(t, id, hosted)}
                                                </span>
                                                {role === id && (
                                                    <CheckIcon className="h-4 w-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                                                )}
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
                {permissions && (
                    <div data-testid="permissions-section">
                        <div className="text-sm text-gray-700 dark:text-gray-300">
                            {t('admin.roles.permissions', 'Permissions')}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                            {t(
                                'admin.roles.permissionsFromRole',
                                'What this role allows.'
                            )}
                        </p>
                        <ul className="space-y-2">
                            {CAPABILITY_IDS.map((capability) => {
                                const allowed =
                                    permissions[capability] === true;
                                return (
                                    <li
                                        key={capability}
                                        data-testid={`permission-${capability}`}
                                        data-allowed={allowed}
                                        className="flex items-start gap-2"
                                    >
                                        {allowed ? (
                                            <CheckIcon className="h-4 w-4 mt-0.5 flex-shrink-0 text-green-600 dark:text-green-400" />
                                        ) : (
                                            <MinusIcon className="h-4 w-4 mt-0.5 flex-shrink-0 text-gray-300 dark:text-gray-600" />
                                        )}
                                        <div
                                            className={
                                                allowed
                                                    ? ''
                                                    : 'text-gray-400 dark:text-gray-500'
                                            }
                                        >
                                            <div className="text-sm text-gray-700 dark:text-gray-300">
                                                {capabilityName(t, capability)}
                                                <span className="sr-only">
                                                    {allowed
                                                        ? t(
                                                              'admin.roles.allowed',
                                                              'Allowed'
                                                          )
                                                        : t(
                                                              'admin.roles.notAllowed',
                                                              'Not allowed'
                                                          )}
                                                </span>
                                            </div>
                                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                                {capabilityHint(t, capability)}
                                            </p>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                )}
                {!editingUser && hasEmail && (
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <label
                                id="require-verification-label"
                                className="block text-sm text-gray-700 dark:text-gray-300"
                            >
                                {t(
                                    'admin.requireVerification',
                                    'Request email verification'
                                )}
                            </label>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {password
                                    ? t(
                                          'admin.requireVerificationHint',
                                          'The user must confirm their email before signing in'
                                      )
                                    : t(
                                          'admin.requireVerificationInviteHint',
                                          'Not needed without a password: the invitation link already verifies the email'
                                      )}
                            </p>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={requireVerification && !!password}
                            aria-labelledby="require-verification-label"
                            data-testid="require-verification-switch"
                            disabled={!password}
                            onClick={() =>
                                setRequireVerification(!requireVerification)
                            }
                            className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                                requireVerification && password
                                    ? 'bg-blue-600'
                                    : 'bg-gray-200 dark:bg-gray-600'
                            }`}
                        >
                            <span
                                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                    requireVerification && password
                                        ? 'translate-x-5'
                                        : 'translate-x-0'
                                }`}
                            />
                        </button>
                    </div>
                )}
                {error && (
                    <div className="text-sm text-red-600 dark:text-red-400">
                        {error}
                    </div>
                )}
                <div className="flex flex-wrap justify-end gap-2 pt-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className={BUTTON.secondary}
                    >
                        {t('common.cancel', 'Cancel')}
                    </button>
                    <button
                        type="submit"
                        disabled={submitting}
                        className={BUTTON.primary}
                    >
                        {submitting
                            ? t('common.saving', 'Saving…')
                            : editingUser
                              ? t('adminArea.saveChanges', 'Save Changes')
                              : t('adminArea.users.create', 'Create Account')}
                    </button>
                </div>
            </form>
        </AdminDialog>
    );
};

export default AdminUserForm;
