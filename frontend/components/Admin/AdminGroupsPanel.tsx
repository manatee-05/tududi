import React, { useEffect, useMemo, useState } from 'react';
import { Skeleton } from '../Shared/Skeleton';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../Shared/ToastContext';
import {
    AdminGroup,
    AdminGroupDetail,
    UserOption,
    addGroupMembers,
    createAdminGroup,
    deleteAdminGroup,
    fetchAdminGroup,
    fetchAdminGroups,
    fetchUserOptions,
    removeGroupMember,
    updateAdminGroup,
} from '../../utils/groupsService';
import { SortHeader, useSortedRows } from './SortableTable';
import {
    AdminConfirm,
    AdminDialog,
    AdminEmpty,
    AdminError,
    AdminPage,
    AdminSkeleton,
    BUTTON,
    CARD,
    INPUT,
    MUTED,
} from './ui';

const MAX_SUGGESTIONS = 8;

const displayName = (user: {
    name?: string | null;
    surname?: string | null;
    email: string | null;
}) => [user.name, user.surname].filter(Boolean).join(' ') || user.email || '';

interface GroupModalProps {
    group: AdminGroup | null;
    onClose: () => void;
    onSaved: (group: AdminGroup, isNew: boolean) => void;
}

const GroupModal: React.FC<GroupModalProps> = ({ group, onClose, onSaved }) => {
    const { t } = useTranslation();
    const [name, setName] = useState(group?.name ?? '');
    const [description, setDescription] = useState(group?.description ?? '');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        if (!name.trim()) {
            setError(t('admin.groups.nameRequired', 'Enter a group name'));
            return;
        }
        setSaving(true);
        try {
            const input = {
                name: name.trim(),
                description: description.trim() || null,
            };
            const saved = group
                ? await updateAdminGroup(group.uid, input)
                : await createAdminGroup(input);
            onSaved(saved, !group);
        } catch (err: any) {
            setError(
                err.message ||
                    t(
                        'admin.groups.failedToSave',
                        "Couldn't save group. Try again."
                    )
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <AdminDialog
            title={
                group
                    ? t('adminArea.groups.edit', 'Edit {{name}}', {
                          name: group.name,
                      })
                    : t('adminArea.groups.add', 'Add Group')
            }
            onClose={onClose}
            testId="group-modal"
        >
            <form onSubmit={submit}>
                <div className="mt-4 space-y-4">
                    <div>
                        <label
                            htmlFor="group-name"
                            className="block text-sm text-gray-700 dark:text-gray-300 mb-1"
                        >
                            {t('admin.groups.name', 'Name')}
                        </label>
                        <input
                            id="group-name"
                            type="text"
                            maxLength={100}
                            data-autofocus
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className={INPUT}
                        />
                    </div>
                    <div>
                        <label
                            htmlFor="group-description"
                            className="block text-sm text-gray-700 dark:text-gray-300 mb-1"
                        >
                            {t('admin.groups.description', 'Description')}
                        </label>
                        <textarea
                            id="group-description"
                            rows={3}
                            maxLength={500}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className={INPUT}
                        />
                    </div>
                    {error && (
                        <div
                            className="text-sm text-red-700 dark:text-red-400"
                            role="alert"
                        >
                            {error}
                        </div>
                    )}
                </div>
                <div className="mt-5 flex flex-wrap justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className={BUTTON.secondary}
                    >
                        {t('common.cancel', 'Cancel')}
                    </button>
                    <button
                        type="submit"
                        disabled={saving}
                        className={BUTTON.primary}
                    >
                        {group
                            ? t('adminArea.saveChanges', 'Save Changes')
                            : t('adminArea.groups.create', 'Create Group')}
                    </button>
                </div>
            </form>
        </AdminDialog>
    );
};

interface MembersModalProps {
    group: AdminGroup;
    onClose: () => void;
    onChanged: () => void;
}

const MembersModal: React.FC<MembersModalProps> = ({
    group,
    onClose,
    onChanged,
}) => {
    const { t } = useTranslation();
    const { showSuccessToast, showErrorToast, showUndoToast } = useToast();
    const [detail, setDetail] = useState<AdminGroupDetail | null>(null);
    const [users, setUsers] = useState<UserOption[]>([]);
    const [query, setQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = async () => {
        try {
            const [groupDetail, userList] = await Promise.all([
                fetchAdminGroup(group.uid),
                fetchUserOptions(),
            ]);
            setDetail(groupDetail);
            setUsers(userList);
        } catch (err: any) {
            setError(
                err.message ||
                    t(
                        'admin.groups.failedToLoad',
                        "Couldn't load group. Try again."
                    )
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, [group.uid]);

    const memberIds = useMemo(
        () => new Set((detail?.members ?? []).map((m) => m.user_id)),
        [detail]
    );

    const suggestions = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return users
            .filter((u) => !memberIds.has(u.id))
            .filter(
                (u) =>
                    !needle ||
                    (u.email ?? '').toLowerCase().includes(needle) ||
                    displayName(u).toLowerCase().includes(needle)
            )
            .slice(0, MAX_SUGGESTIONS);
    }, [users, memberIds, query]);

    const add = async (user: Pick<UserOption, 'id'>, label?: string) => {
        try {
            await addGroupMembers(group.uid, [user.id]);
            showSuccessToast(
                t('admin.groups.memberAdded', '{{name}} added to the group', {
                    name: label ?? displayName(user as UserOption),
                })
            );
            await load();
            onChanged();
        } catch (err: any) {
            showErrorToast(
                err.message ||
                    t(
                        'admin.groups.failedToAddMember',
                        "Couldn't add member. Try again."
                    )
            );
        }
    };

    const remove = async (userId: number, label: string) => {
        try {
            await removeGroupMember(group.uid, userId);
            showUndoToast(
                t(
                    'admin.groups.memberRemoved',
                    '{{name}} removed from the group',
                    { name: label }
                ),
                () => void add({ id: userId }, label)
            );
            await load();
            onChanged();
        } catch (err: any) {
            showErrorToast(
                err.message ||
                    t(
                        'admin.groups.failedToRemoveMember',
                        "Couldn't remove member. Try again."
                    )
            );
        }
    };

    return (
        <AdminDialog
            title={t('admin.groups.membersTitle', 'Members of {{name}}', {
                name: group.name,
            })}
            onClose={onClose}
            testId="group-members-modal"
        >
            <div className="mt-4 space-y-5">
                {error && (
                    <div
                        className="text-sm text-red-700 dark:text-red-400"
                        role="alert"
                    >
                        {error}
                    </div>
                )}
                {loading ? (
                    <Skeleton kind="lines" />
                ) : (
                    <>
                        <div>
                            <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                {t('admin.groups.members', 'Members')} (
                                {detail?.members.length ?? 0})
                            </div>
                            <div className="rounded-lg border border-gray-200 dark:border-gray-700 max-h-48 overflow-auto">
                                {detail && detail.members.length > 0 ? (
                                    <ul className="divide-y divide-gray-200 dark:divide-gray-700">
                                        {detail.members.map((m) => (
                                            <li
                                                key={m.user_id}
                                                className="flex items-center justify-between px-3 py-2"
                                                data-testid={`group-member-${m.user_id}`}
                                            >
                                                <div className="min-w-0">
                                                    <div className="text-sm text-gray-900 dark:text-gray-100 truncate">
                                                        {displayName(m)}
                                                    </div>
                                                    <div className="text-xs text-gray-600 dark:text-gray-400 truncate">
                                                        {m.email ??
                                                            t(
                                                                'admin.noEmail',
                                                                'No email'
                                                            )}
                                                    </div>
                                                </div>
                                                <button
                                                    onClick={() =>
                                                        remove(
                                                            m.user_id,
                                                            displayName(m)
                                                        )
                                                    }
                                                    className={
                                                        BUTTON.quietDanger
                                                    }
                                                >
                                                    {t(
                                                        'admin.groups.removeMember',
                                                        'Remove Member'
                                                    )}
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <div className="p-3 text-sm text-gray-600 dark:text-gray-400">
                                        {t(
                                            'adminArea.groups.noMembers',
                                            'Nobody is in this group'
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div>
                            <label
                                htmlFor="group-member-search"
                                className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
                            >
                                {t('admin.groups.addMembers', 'Add members')}
                            </label>
                            <input
                                id="group-member-search"
                                type="search"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder={t(
                                    'admin.groups.searchUsers',
                                    'Search by name or email'
                                )}
                                className={`${INPUT} mb-2`}
                            />
                            <div className="rounded-lg border border-gray-200 dark:border-gray-700">
                                {suggestions.length > 0 ? (
                                    <ul className="divide-y divide-gray-200 dark:divide-gray-700">
                                        {suggestions.map((u) => (
                                            <li
                                                key={u.id}
                                                className="flex items-center justify-between px-3 py-2"
                                            >
                                                <div className="min-w-0">
                                                    <div className="text-sm text-gray-900 dark:text-gray-100 truncate">
                                                        {displayName(u)}
                                                    </div>
                                                    <div className="text-xs text-gray-600 dark:text-gray-400 truncate">
                                                        {u.email ??
                                                            t(
                                                                'admin.noEmail',
                                                                'No email'
                                                            )}
                                                    </div>
                                                </div>
                                                <button
                                                    onClick={() => add(u)}
                                                    data-testid={`group-add-member-${u.id}`}
                                                    className={BUTTON.secondary}
                                                >
                                                    {t(
                                                        'admin.groups.addMember',
                                                        'Add Member'
                                                    )}
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <div className="p-3 text-sm text-gray-600 dark:text-gray-400">
                                        {t(
                                            'admin.groups.noUsersToAdd',
                                            'No matching users to add'
                                        )}
                                    </div>
                                )}
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                                {t(
                                    'admin.groups.memberInviteHint',
                                    'New members are invited to everything already shared with this group.'
                                )}
                            </p>
                        </div>

                        {detail && detail.shares.length > 0 && (
                            <div>
                                <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                    {t(
                                        'admin.groups.sharedWith',
                                        'Shared with this group'
                                    )}
                                </div>
                                <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
                                    {detail.shares.map((s) => (
                                        <li
                                            key={`${s.resource_type}-${s.resource_uid}`}
                                        >
                                            {`${s.resource_name || s.resource_uid} (${s.resource_type})`}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </>
                )}
            </div>
            <div className="mt-5 flex justify-end">
                <button onClick={onClose} className={BUTTON.secondary}>
                    {t('adminArea.done', 'Done')}
                </button>
            </div>
        </AdminDialog>
    );
};

const AdminGroupsPanel: React.FC = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { showSuccessToast, showErrorToast } = useToast();
    const [groups, setGroups] = useState<AdminGroup[] | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState<AdminGroup | null>(null);
    const [creating, setCreating] = useState(false);
    const [managing, setManaging] = useState<AdminGroup | null>(null);
    const [toDelete, setToDelete] = useState<AdminGroup | null>(null);

    const load = async () => {
        setError(null);
        try {
            setGroups(await fetchAdminGroups());
        } catch (err: any) {
            setError(
                err.message ||
                    t(
                        'admin.groups.failedToLoadList',
                        "Couldn't load groups. Try again."
                    )
            );
            if (err.message === 'Forbidden') navigate('/today');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const handleSaved = async (group: AdminGroup, isNew: boolean) => {
        setCreating(false);
        setEditing(null);
        showSuccessToast(
            isNew
                ? t('admin.groups.created', 'Group created')
                : t('admin.groups.updated', 'Group updated')
        );
        await load();
        if (isNew) setManaging(group);
    };

    const handleDelete = async () => {
        if (!toDelete) return;
        try {
            await deleteAdminGroup(toDelete.uid);
            showSuccessToast(t('admin.groups.deleted', 'Group deleted'));
            // Members lose access that came through the group.
            window.dispatchEvent(new CustomEvent('collaboratorsChanged'));
            await load();
        } catch (err: any) {
            showErrorToast(
                err.message ||
                    t(
                        'admin.groups.failedToDelete',
                        "Couldn't delete group. Try again."
                    )
            );
        } finally {
            setToDelete(null);
        }
    };

    const { sorted, sortKey, sortDir, toggle } = useSortedRows(groups ?? [], {
        name: (g) => g.name,
        members: (g) => g.member_count,
        shares: (g) => g.share_count,
    });

    const headerCell = `px-4 py-2 text-left text-xs font-medium ${MUTED}`;
    const sortProps = { sortKey, sortDir, onSort: toggle };

    return (
        <AdminPage
            title={t('adminArea.groups.title', 'Groups')}
            description={t(
                'adminArea.groups.description',
                'People can share a project, area, goal, note or task with a group instead of one person at a time.'
            )}
            testId="admin-groups-panel"
            actions={
                <button
                    type="button"
                    onClick={() => setCreating(true)}
                    data-testid="add-group-button"
                    className={BUTTON.primary}
                >
                    {t('adminArea.groups.add', 'Add Group')}
                </button>
            }
        >
            {error && <AdminError message={error} onRetry={load} />}
            {loading && <AdminSkeleton rows={3} />}

            {groups && (
                <div className={`${CARD} overflow-x-auto`}>
                    {groups.length === 0 ? (
                        <AdminEmpty testId="groups-empty">
                            {t(
                                'adminArea.groups.empty',
                                'No groups. Add one to share with several people at once.'
                            )}
                        </AdminEmpty>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="border-b border-gray-200 dark:border-gray-800">
                                <tr>
                                    <SortHeader
                                        column="name"
                                        label={t('admin.groups.name', 'Name')}
                                        className={headerCell}
                                        {...sortProps}
                                    />
                                    <SortHeader
                                        column="members"
                                        label={t(
                                            'admin.groups.members',
                                            'Members'
                                        )}
                                        className={headerCell}
                                        {...sortProps}
                                    />
                                    <SortHeader
                                        column="shares"
                                        label={t(
                                            'adminArea.groups.shares',
                                            'Shared Items'
                                        )}
                                        className={`${headerCell} max-sm:hidden`}
                                        {...sortProps}
                                    />
                                    <th className={headerCell}>
                                        <span className="sr-only">
                                            {t('admin.actions', 'Actions')}
                                        </span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                                {sorted.map((g) => (
                                    <tr
                                        key={g.uid}
                                        data-testid={`group-row-${g.uid}`}
                                    >
                                        <td className="px-4 py-3">
                                            <div className="font-medium text-gray-900 dark:text-gray-100">
                                                {g.name}
                                            </div>
                                            {g.description && (
                                                <div
                                                    className={`line-clamp-1 ${MUTED}`}
                                                >
                                                    {g.description}
                                                </div>
                                            )}
                                        </td>
                                        <td className={`px-4 py-3 ${MUTED}`}>
                                            {g.member_count}
                                        </td>
                                        <td
                                            className={`px-4 py-3 max-sm:hidden ${MUTED}`}
                                        >
                                            {g.share_count}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex flex-wrap justify-end gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setManaging(g)
                                                    }
                                                    className={BUTTON.secondary}
                                                >
                                                    {t(
                                                        'admin.groups.members',
                                                        'Members'
                                                    )}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setEditing(g)
                                                    }
                                                    className={BUTTON.secondary}
                                                >
                                                    {t(
                                                        'actions.editGroup',
                                                        'Edit Group'
                                                    )}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setToDelete(g)
                                                    }
                                                    className={
                                                        BUTTON.quietDanger
                                                    }
                                                >
                                                    {t(
                                                        'actions.deleteGroup',
                                                        'Delete Group'
                                                    )}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}

            {(creating || editing) && (
                <GroupModal
                    group={editing}
                    onClose={() => {
                        setCreating(false);
                        setEditing(null);
                    }}
                    onSaved={handleSaved}
                />
            )}

            {managing && (
                <MembersModal
                    group={managing}
                    onClose={() => setManaging(null)}
                    onChanged={load}
                />
            )}

            {toDelete && (
                <AdminConfirm
                    title={t(
                        'adminArea.groups.deleteTitle',
                        'Delete {{name}}?',
                        {
                            name: toDelete.name,
                        }
                    )}
                    message={t(
                        'adminArea.groups.deleteBody',
                        'Members lose the access they got through this group. The items shared with it are kept.'
                    )}
                    confirmLabel={t('adminArea.groups.delete', 'Delete Group')}
                    cancelLabel={t('adminArea.groups.keep', 'Keep Group')}
                    onConfirm={handleDelete}
                    onCancel={() => setToDelete(null)}
                />
            )}
        </AdminPage>
    );
};

export default AdminGroupsPanel;
