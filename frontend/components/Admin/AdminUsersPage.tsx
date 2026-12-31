import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useHostedMode } from '../../hooks/useHostedMode';
import { AdminUser, fetchAdminUsers } from '../../utils/adminService';
import { isAdminRole } from '../../entities/Role';
import { useToast } from '../Shared/ToastContext';
import AdminUserForm from './AdminUserForm';
import { SortHeader, useSortedRows } from './SortableTable';
import { formatDate, formatDateTime, formatWhen, personName } from './format';
import { roleName } from './roleLabels';
import { stateColor, stateLabel, stateOf } from './userState';
import { useRoles } from './useRoles';
import {
    AdminEmpty,
    AdminError,
    AdminPage,
    AdminSkeleton,
    BUTTON,
    CARD,
    INPUT,
    SELECT,
    LINK,
    MUTED,
} from './ui';

type Filter = 'admins' | 'invited' | 'suspended' | 'unverified' | 'no_mfa';

const MATCHES: Record<Filter, (user: AdminUser) => boolean> = {
    admins: (u) => isAdminRole(u.role),
    invited: (u) => stateOf(u) === 'invited',
    suspended: (u) => stateOf(u) === 'suspended',
    unverified: (u) => stateOf(u) === 'unverified',
    no_mfa: (u) => !!u.has_password && !u.mfa_enabled,
};

const headerCell = `px-4 py-2 text-left text-xs font-medium ${MUTED}`;

// Everyone with an account. A row opens the account, which is where it is
// changed.
const AdminUsersPage: React.FC = () => {
    const { t } = useTranslation();
    const hosted = useHostedMode();
    const navigate = useNavigate();
    const { showSuccessToast, showErrorToast } = useToast();
    const [params, setParams] = useSearchParams();
    const { defaults } = useRoles();

    const [users, setUsers] = useState<AdminUser[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const show = params.get('show');
    const filter =
        show && Object.keys(MATCHES).includes(show) ? (show as Filter) : null;
    const adding = params.get('add') === '1';

    const load = useCallback(async () => {
        setError(null);
        try {
            setUsers(await fetchAdminUsers());
        } catch (err: any) {
            setError(err.message);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const setParam = (key: string, value: string | null) => {
        const next = new URLSearchParams(params);
        if (value) next.set(key, value);
        else next.delete(key);
        setParams(next, { replace: true });
    };

    const matching = useMemo(() => {
        const words = query.trim().toLowerCase();
        return (users ?? []).filter(
            (u) =>
                (!filter || MATCHES[filter](u)) &&
                (!words ||
                    [u.name, u.surname, u.email]
                        .filter(Boolean)
                        .join(' ')
                        .toLowerCase()
                        .includes(words))
        );
    }, [users, filter, query]);

    const { sorted, sortKey, sortDir, toggle } = useSortedRows(
        matching,
        {
            name: (u) => personName(u),
            role: (u) => u.role,
            state: (u) => stateOf(u),
            lastSignIn: (u) =>
                u.last_sign_in_at
                    ? new Date(u.last_sign_in_at).getTime()
                    : null,
            created: (u) => new Date(u.created_at).getTime(),
        },
        { key: 'name', dir: 'asc' }
    );

    const handleCreated = (user: AdminUser) => {
        setUsers((prev) => (prev ? [user, ...prev] : prev));
        if (user.invited && user.email_sent) {
            showSuccessToast(
                t(
                    'admin.invitationSent',
                    'Invitation email sent to {{email}}',
                    { email: user.email }
                )
            );
        } else if (user.verification_requested && user.email_sent) {
            showSuccessToast(
                t(
                    'admin.verificationSent',
                    'Verification email sent to {{email}}',
                    { email: user.email }
                )
            );
        } else if (user.verification_requested) {
            showErrorToast(
                t(
                    'adminArea.users.verificationNotSent',
                    'Account created, but the verification email was not sent. Verify their email address yourself so they can sign in.'
                )
            );
        } else if (user.invited) {
            showErrorToast(
                t(
                    'adminArea.users.invitationNotSent',
                    'Account created, but the invitation was not sent. Set a password for them instead.'
                )
            );
        } else {
            showSuccessToast(t('adminArea.users.created', 'Account created'));
        }
    };

    // The Groups and Roles tabs of this page became pages.
    const tab = params.get('tab');
    if (tab === 'groups' || tab === 'roles') {
        return <Navigate to={`/admin/${tab}`} replace />;
    }

    const sortProps = { sortKey, sortDir, onSort: toggle };

    return (
        <AdminPage
            title={t('adminArea.users.title', 'Users')}
            testId="admin-users-panel"
            actions={
                <button
                    type="button"
                    className={BUTTON.primary}
                    onClick={() => setParam('add', '1')}
                    data-testid="add-user"
                >
                    {t('adminArea.users.add', 'Add User')}
                </button>
            }
        >
            {error && <AdminError message={error} onRetry={load} />}
            {!users && !error && <AdminSkeleton rows={6} />}

            {users && (
                <div>
                    <div className="mb-3 flex flex-wrap gap-2">
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={t(
                                'adminArea.users.search',
                                'Search by name or email'
                            )}
                            aria-label={t(
                                'adminArea.users.search',
                                'Search by name or email'
                            )}
                            className={`${INPUT} min-w-0 flex-1 basis-56 sm:max-w-xs`}
                            data-testid="users-search"
                        />
                        <select
                            aria-label={t('adminArea.users.filter', 'Show')}
                            value={filter ?? ''}
                            onChange={(e) => setParam('show', e.target.value)}
                            className={SELECT}
                            data-testid="users-filter"
                        >
                            <option value="">
                                {t('adminArea.users.everyone', 'Everyone')}
                            </option>
                            <option value="admins">
                                {t('adminArea.users.admins', 'Admins')}
                            </option>
                            <option value="invited">
                                {t('adminArea.state.invited', 'Invited')}
                            </option>
                            <option value="unverified">
                                {t(
                                    'adminArea.state.unverified',
                                    'Email not verified'
                                )}
                            </option>
                            <option value="suspended">
                                {t('adminArea.state.suspended', 'Suspended')}
                            </option>
                            <option value="no_mfa">
                                {t('adminArea.users.noMfa', 'Password only')}
                            </option>
                        </select>
                    </div>

                    <div className={`${CARD} overflow-x-auto`}>
                        {sorted.length === 0 ? (
                            <AdminEmpty testId="users-empty">
                                {t(
                                    'adminArea.users.noMatch',
                                    'No accounts match this search and filter.'
                                )}
                            </AdminEmpty>
                        ) : (
                            <table className="w-full text-sm">
                                <thead className="border-b border-gray-200 dark:border-gray-800">
                                    <tr>
                                        <SortHeader
                                            column="name"
                                            label={t(
                                                'adminArea.users.person',
                                                'Person'
                                            )}
                                            className={headerCell}
                                            {...sortProps}
                                        />
                                        <SortHeader
                                            column="role"
                                            label={t('admin.role', 'Role')}
                                            className={`${headerCell} max-sm:hidden`}
                                            {...sortProps}
                                        />
                                        <SortHeader
                                            column="state"
                                            label={t(
                                                'adminArea.users.state',
                                                'Status'
                                            )}
                                            className={headerCell}
                                            {...sortProps}
                                        />
                                        <SortHeader
                                            column="lastSignIn"
                                            label={t(
                                                'adminArea.users.lastSignIn',
                                                'Last Sign-In'
                                            )}
                                            className={`${headerCell} max-md:hidden`}
                                            {...sortProps}
                                        />
                                        <SortHeader
                                            column="created"
                                            label={t(
                                                'adminArea.users.addedOn',
                                                'Added'
                                            )}
                                            className={`${headerCell} max-lg:hidden`}
                                            {...sortProps}
                                        />
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                                    {sorted.map((u) => {
                                        const state = stateOf(u);
                                        const name = personName(u);
                                        return (
                                            <tr
                                                key={u.id}
                                                onClick={() =>
                                                    navigate(
                                                        `/admin/users/${u.id}`
                                                    )
                                                }
                                                className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/60"
                                                data-testid={`user-row-${u.id}`}
                                            >
                                                <td className="px-4 py-3">
                                                    <Link
                                                        to={`/admin/users/${u.id}`}
                                                        onClick={(e) =>
                                                            e.stopPropagation()
                                                        }
                                                        className={`${LINK} break-words`}
                                                    >
                                                        {name}
                                                    </Link>
                                                    {name !== u.email && (
                                                        <div
                                                            className={`break-all ${MUTED}`}
                                                        >
                                                            {u.email}
                                                        </div>
                                                    )}
                                                </td>
                                                <td
                                                    className="px-4 py-3 text-gray-900 dark:text-gray-100 max-sm:hidden"
                                                    data-testid={`user-role-${u.id}`}
                                                >
                                                    {roleName(
                                                        t,
                                                        u.role,
                                                        hosted
                                                    )}
                                                </td>
                                                <td
                                                    className={`px-4 py-3 ${stateColor(state)}`}
                                                    data-testid={`user-status-${u.id}`}
                                                >
                                                    {stateLabel(t, state)}
                                                </td>
                                                <td
                                                    className={`whitespace-nowrap px-4 py-3 max-md:hidden ${MUTED}`}
                                                    title={
                                                        u.last_sign_in_at
                                                            ? formatDateTime(
                                                                  u.last_sign_in_at
                                                              )
                                                            : undefined
                                                    }
                                                >
                                                    {u.last_sign_in_at
                                                        ? formatWhen(
                                                              u.last_sign_in_at
                                                          )
                                                        : t(
                                                              'adminArea.never',
                                                              'Never'
                                                          )}
                                                </td>
                                                <td
                                                    className={`whitespace-nowrap px-4 py-3 max-lg:hidden ${MUTED}`}
                                                >
                                                    {formatDate(u.created_at)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            )}

            {adding && (
                <AdminUserForm
                    onClose={() => setParam('add', null)}
                    onCreated={handleCreated}
                    onUpdated={() => undefined}
                    roleDefaults={defaults}
                />
            )}
        </AdminPage>
    );
};

export default AdminUsersPage;
