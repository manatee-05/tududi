import React from 'react';
import { useTranslation } from 'react-i18next';
import { useHostedMode } from '../../hooks/useHostedMode';
import { CheckIcon, MinusIcon } from '@heroicons/react/24/outline';
import {
    CAPABILITY_IDS,
    RoleId,
    isAdminRole,
    RoleSummary,
} from '../../entities/Role';
import {
    capabilityHint,
    capabilityName,
    roleDescription,
    roleName,
} from './roleLabels';
import { useRoles } from './useRoles';
import { AdminError, AdminPage, AdminSkeleton, CARD, MUTED } from './ui';

const headerCell = `px-4 py-3 text-left text-xs font-medium align-top ${MUTED}`;

const Allowed: React.FC<{ allowed: boolean; label: string }> = ({
    allowed,
    label,
}) => (
    <span
        className="inline-flex"
        role="img"
        aria-label={label}
        data-allowed={allowed}
    >
        {allowed ? (
            <CheckIcon className="h-5 w-5 text-green-600 dark:text-green-400" />
        ) : (
            <MinusIcon className="h-5 w-5 text-gray-300 dark:text-gray-600" />
        )}
    </span>
);

const AdminRolesPanel: React.FC = () => {
    const { t } = useTranslation();
    const hosted = useHostedMode();
    const { overview, loading, error } = useRoles();

    const roles: RoleSummary[] = overview?.roles ?? [];
    const allowedLabel = t('admin.roles.allowed', 'Allowed');
    const notAllowedLabel = t('admin.roles.notAllowed', 'Not allowed');

    const cell = (allowed: boolean) => (
        <Allowed
            allowed={allowed}
            label={allowed ? allowedLabel : notAllowedLabel}
        />
    );

    return (
        <AdminPage
            title={t('adminArea.roles.title', 'Roles')}
            description={t(
                'adminArea.roles.description',
                'Every account has one role, which decides what it can create and manage. The roles are built in. Change who has which by editing the account.'
            )}
            testId="admin-roles-panel"
        >
            {error && <AdminError message={error} />}
            {loading && <AdminSkeleton rows={4} />}

            {roles.length > 0 && (
                <div className={`${CARD} overflow-x-auto`}>
                    <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-800">
                        <thead>
                            <tr>
                                <th className={headerCell}>
                                    {t('admin.roles.permission', 'Permission')}
                                </th>
                                {roles.map((role) => (
                                    <th
                                        key={role.id}
                                        className={headerCell}
                                        data-testid={`role-column-${role.id}`}
                                    >
                                        <div className="text-gray-900 dark:text-gray-100 text-sm font-semibold">
                                            {roleName(t, role.id, hosted)}
                                        </div>
                                        <div
                                            className="mt-1 font-normal text-xs"
                                            data-testid={`role-members-${role.id}`}
                                            data-count={role.member_count}
                                        >
                                            {t(
                                                'admin.roles.memberCount',
                                                '{{count}} accounts',
                                                { count: role.member_count }
                                            )}
                                        </div>
                                        <div className="mt-2 font-normal text-xs max-w-[16rem]">
                                            {roleDescription(
                                                t,
                                                role.id,
                                                hosted
                                            )}
                                        </div>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                            <tr data-testid="role-row-manage_accounts">
                                <td className="px-4 py-3">
                                    <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                        {t(
                                            'admin.roles.manageAccounts',
                                            'Manage users, roles and groups'
                                        )}
                                    </div>
                                    <div className="text-xs text-gray-600 dark:text-gray-400">
                                        {t(
                                            'admin.roles.manageAccountsHint',
                                            'Create and remove accounts, change roles, manage groups'
                                        )}
                                    </div>
                                </td>
                                {roles.map((role) => (
                                    <td key={role.id} className="px-4 py-3">
                                        {cell(isAdminRole(role.id))}
                                    </td>
                                ))}
                            </tr>
                            {CAPABILITY_IDS.map((capability) => (
                                <tr
                                    key={capability}
                                    data-testid={`role-row-${capability}`}
                                >
                                    <td className="px-4 py-3">
                                        <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                            {capabilityName(t, capability)}
                                        </div>
                                        <div className="text-xs text-gray-600 dark:text-gray-400">
                                            {capabilityHint(t, capability)}
                                        </div>
                                    </td>
                                    {roles.map((role) => (
                                        <td
                                            key={role.id}
                                            className="px-4 py-3"
                                            data-testid={`role-cell-${capability}-${role.id as RoleId}`}
                                        >
                                            {cell(
                                                role.capabilities[
                                                    capability
                                                ] === true
                                            )}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </AdminPage>
    );
};

export default AdminRolesPanel;
