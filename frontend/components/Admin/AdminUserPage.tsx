import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useHostedMode } from '../../hooks/useHostedMode';
import { useStore } from '../../store/useStore';
import { getCurrentUser } from '../../utils/userUtils';
import {
    AdminUser,
    deleteAdminUser,
    disconnectUserApp,
    fetchAdminUsers,
    fetchUserAccess,
    reactivateUser,
    resetUserMfa,
    revokeUserKey,
    signOutUser,
    suspendUser,
    UserAccess,
} from '../../utils/adminService';
import SignInLinkModal from '../People/SignInLinkModal';
import { useToast } from '../Shared/ToastContext';
import ActivityList from './ActivityList';
import AdminUserEmails from './AdminUserEmails';
import AdminUserForm from './AdminUserForm';
import { formatDate, formatDateTime, formatWhen, personName } from './format';
import { roleName } from './roleLabels';
import { stateColor, stateLabel, stateOf } from './userState';
import { useRoles } from './useRoles';
import {
    AdminConfirm,
    AdminEmpty,
    AdminError,
    AdminPage,
    AdminRow,
    AdminSection,
    AdminSkeleton,
    BUTTON,
    LINK,
    MUTED,
} from './ui';

// What the open dialog is asking about.
type Asking =
    | { kind: 'suspend' | 'delete' | 'signOut' | 'mfa' }
    | { kind: 'key'; id: number; name: string }
    | { kind: 'app'; uid: string; name: string }
    | null;

// One account: who it is, how it signs in, and everything an admin can do
// about it.
const AdminUserPage: React.FC = () => {
    const { t } = useTranslation();
    const hosted = useHostedMode();
    const navigate = useNavigate();
    const { showSuccessToast, showErrorToast } = useToast();
    const { defaults } = useRoles();
    const id = Number(useParams<{ id: string }>().id);
    // An admin of a customer account manages people, not how they sign in.
    const runsServer =
        useStore((state) => state.userSettingsStore.role) === 'admin' ||
        getCurrentUser()?.is_admin === true;

    const [user, setUser] = useState<AdminUser | null>(null);
    const [missing, setMissing] = useState(false);
    const [access, setAccess] = useState<UserAccess | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [accessError, setAccessError] = useState<string | null>(null);
    const [asking, setAsking] = useState<Asking>(null);
    const [open, setOpen] = useState<'edit' | 'emails' | 'link' | null>(null);

    const loadAccess = useCallback(async () => {
        if (!runsServer) return;
        setAccessError(null);
        try {
            setAccess(await fetchUserAccess(id));
        } catch (err: any) {
            setAccessError(err.message);
        }
    }, [id, runsServer]);

    const load = useCallback(async () => {
        setError(null);
        try {
            const found = (await fetchAdminUsers()).find((u) => u.id === id);
            setUser(found ?? null);
            setMissing(!found);
            if (found) loadAccess();
        } catch (err: any) {
            setError(err.message);
        }
    }, [id, loadAccess]);

    useEffect(() => {
        setUser(null);
        setAccess(null);
        load();
    }, [load]);

    // Runs a change, says so, and reads the account again so the page shows
    // what the server has.
    const run = async (change: () => Promise<unknown>, done: string) => {
        try {
            await change();
            showSuccessToast(done);
            await load();
        } catch (err: any) {
            showErrorToast(err.message);
        } finally {
            setAsking(null);
        }
    };

    const back = (
        <Link
            to="/admin/users"
            className={`mb-4 inline-flex items-center gap-1.5 text-sm ${LINK}`}
        >
            <ArrowLeftIcon className="h-4 w-4" />
            {t('adminArea.users.title', 'Users')}
        </Link>
    );

    if (missing || error || !user) {
        return (
            <AdminPage
                title={
                    missing
                        ? t('adminArea.user.missing', 'Account Not Found')
                        : t('adminArea.user.title', 'Account')
                }
                before={back}
            >
                {error && <AdminError message={error} onRetry={load} />}
                {missing && (
                    <p className={`text-sm ${MUTED}`}>
                        {t(
                            'adminArea.user.missingBody',
                            'It may have been deleted.'
                        )}
                    </p>
                )}
                {!missing && !error && <AdminSkeleton rows={6} />}
            </AdminPage>
        );
    }

    const name = personName(user);
    const state = stateOf(user);
    const isSelf = !!user.email && user.email === getCurrentUser()?.email;
    const suspended = !!user.suspended_at;
    const mayDelete = !isSelf && (runsServer || !user.is_account_owner);

    const signInMethods = [
        user.has_password && t('adminArea.signIn.password', 'Password'),
        ...(access
            ? access.identities.map((i) => i.provider)
            : [user.has_sso && t('adminArea.signIn.sso', 'Single sign-on')]),
    ].filter(Boolean);

    const confirm = (() => {
        const cancel = t('common.cancel', 'Cancel');
        switch (asking?.kind) {
            case 'suspend':
                return {
                    title: t('adminArea.suspend.title', 'Suspend {{name}}?', {
                        name,
                    }),
                    message: t(
                        'adminArea.suspend.body',
                        'They are signed out and cannot sign in. Their API keys, connected apps and notifications stop. Nothing is deleted, and you can reactivate the account.'
                    ),
                    confirmLabel: t(
                        'adminArea.suspend.action',
                        'Suspend Account'
                    ),
                    cancelLabel: t('adminArea.suspend.keep', 'Keep Active'),
                    onConfirm: () =>
                        run(
                            () => suspendUser(id),
                            t('adminArea.suspend.done', 'Account suspended')
                        ),
                };
            case 'signOut':
                return {
                    title: t(
                        'adminArea.signOutAll.title',
                        'Sign {{name}} out everywhere?',
                        { name }
                    ),
                    message: isSelf
                        ? t(
                              'adminArea.signOutAll.bodySelf',
                              'Every browser but this one is signed out. Work that is not saved there is lost.'
                          )
                        : t(
                              'adminArea.signOutAll.body',
                              'Every browser is signed out, and work that is not saved there is lost. They can sign in again. API keys keep working.'
                          ),
                    confirmLabel: t('adminArea.signOutAll.action', 'Sign Out'),
                    cancelLabel: cancel,
                    onConfirm: () =>
                        run(
                            () => signOutUser(id),
                            t('adminArea.signOutAll.done', 'Signed out')
                        ),
                };
            case 'mfa':
                return {
                    title: t(
                        'adminArea.mfa.title',
                        'Reset two-factor sign-in for {{name}}?',
                        { name }
                    ),
                    message: t(
                        'adminArea.mfa.body',
                        'Do this only when you know the request came from them. They are signed out everywhere, told by email, and can then sign in with their password alone.'
                    ),
                    confirmLabel: t(
                        'adminArea.mfa.action',
                        'Reset Two-Factor Sign-In'
                    ),
                    cancelLabel: cancel,
                    onConfirm: () =>
                        run(
                            () => resetUserMfa(id),
                            t('adminArea.mfa.done', 'Two-factor sign-in reset')
                        ),
                };
            case 'key':
                return {
                    title: t('adminArea.key.title', 'Revoke {{name}}?', {
                        name: asking.name,
                    }),
                    message: t(
                        'adminArea.key.body',
                        'Whatever uses this API key stops working at once. A revoked key cannot be restored.'
                    ),
                    confirmLabel: t('adminArea.key.action', 'Revoke Key'),
                    cancelLabel: t('adminArea.key.keep', 'Keep Key'),
                    onConfirm: () =>
                        run(
                            () => revokeUserKey(id, asking.id),
                            t('adminArea.key.done', 'API key revoked')
                        ),
                };
            case 'app':
                return {
                    title: t('adminArea.app.title', 'Disconnect {{name}}?', {
                        name: asking.name,
                    }),
                    message: t(
                        'adminArea.app.body',
                        'The app loses access to this account at once. They can connect it again.'
                    ),
                    confirmLabel: t('adminArea.app.action', 'Disconnect App'),
                    cancelLabel: t('adminArea.app.keep', 'Keep App'),
                    onConfirm: () =>
                        run(
                            () => disconnectUserApp(id, asking.uid),
                            t('adminArea.app.done', 'App disconnected')
                        ),
                };
            case 'delete':
                return {
                    title: t('adminArea.delete.title', 'Delete {{name}}?', {
                        name,
                    }),
                    message: t(
                        'adminArea.delete.body',
                        'Their tasks, projects, notes, files and settings are deleted with the account. To block sign-in and keep the data, suspend the account instead.'
                    ),
                    confirmLabel: t(
                        'adminArea.delete.action',
                        'Delete Account'
                    ),
                    cancelLabel: t('adminArea.delete.keep', 'Keep Account'),
                    acknowledge: true,
                    onConfirm: async () => {
                        try {
                            await deleteAdminUser(id);
                            showSuccessToast(
                                t('adminArea.delete.done', 'Account deleted')
                            );
                            navigate('/admin/users');
                        } catch (err: any) {
                            showErrorToast(err.message);
                            setAsking(null);
                        }
                    },
                };
            default:
                return null;
        }
    })();

    return (
        <AdminPage
            title={name}
            description={
                <>
                    {name !== user.email && user.email && (
                        <span className="break-all">{`${user.email}, `}</span>
                    )}
                    <span
                        className={stateColor(state)}
                        data-testid="user-state"
                    >
                        {stateLabel(t, state)}
                    </span>
                </>
            }
            before={back}
            testId="admin-user-page"
            actions={
                <>
                    {suspended && runsServer && (
                        <button
                            type="button"
                            className={BUTTON.primary}
                            onClick={() =>
                                run(
                                    () => reactivateUser(id),
                                    t(
                                        'adminArea.suspend.undone',
                                        'Account reactivated'
                                    )
                                )
                            }
                            data-testid="user-reactivate"
                        >
                            {t('adminArea.suspend.undo', 'Reactivate Account')}
                        </button>
                    )}
                    <button
                        type="button"
                        className={BUTTON.secondary}
                        onClick={() => setOpen('edit')}
                        data-testid="user-edit"
                    >
                        {t('adminArea.user.edit', 'Edit Account')}
                    </button>
                </>
            }
        >
            {suspended && (
                <p
                    className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-900/20 dark:text-red-300"
                    data-testid="user-suspended-note"
                >
                    {t(
                        'adminArea.suspend.note',
                        'Suspended on {{date}}. Sign-in, API keys and notifications are blocked.',
                        { date: formatDateTime(user.suspended_at as string) }
                    )}
                </p>
            )}

            <AdminSection title={t('adminArea.user.account', 'Account')}>
                <AdminRow label={t('admin.role', 'Role')}>
                    {roleName(t, user.role, hosted)}
                </AdminRow>
                <AdminRow label={t('admin.email', 'Email')}>
                    {!user.email
                        ? t('adminArea.none', 'None')
                        : user.email_verified
                          ? t('adminArea.user.verified', 'Verified')
                          : t('adminArea.user.notVerified', 'Not verified')}
                </AdminRow>
                <AdminRow label={t('adminArea.users.addedOn', 'Added')}>
                    {formatDate(user.created_at)}
                </AdminRow>
                {runsServer && user.email && (
                    <AdminRow
                        label={t('adminArea.user.emails', 'Account emails')}
                        hint={t(
                            'adminArea.user.emailsHint',
                            'Send an invitation, a verification or a password reset, and see what was sent before.'
                        )}
                    >
                        <button
                            type="button"
                            className={BUTTON.secondary}
                            onClick={() => setOpen('emails')}
                            data-testid="user-emails"
                        >
                            {t('adminArea.user.openEmails', 'Open Emails')}
                        </button>
                    </AdminRow>
                )}
            </AdminSection>

            <AdminSection
                title={t('adminArea.user.signIn', 'Sign-In')}
                testId="user-sign-in"
            >
                <AdminRow label={t('adminArea.user.methods', 'Signs in with')}>
                    {signInMethods.join(', ') || t('adminArea.none', 'None')}
                </AdminRow>
                {!user.email && user.role !== 'admin' && (
                    <AdminRow
                        label={t('adminArea.user.link', 'Sign-in link')}
                        hint={t(
                            'adminArea.user.linkHint',
                            'For someone without an email address.'
                        )}
                    >
                        <button
                            type="button"
                            className={BUTTON.secondary}
                            onClick={() => setOpen('link')}
                            disabled={suspended}
                            data-testid={`sign-in-link-${user.id}`}
                        >
                            {t('adminArea.user.openLink', 'Manage Link')}
                        </button>
                    </AdminRow>
                )}
                <AdminRow
                    label={t('adminArea.user.mfa', 'Two-factor sign-in')}
                    hint={
                        user.mfa_enabled && isSelf
                            ? t(
                                  'adminArea.user.mfaSelf',
                                  'Turn off your own from your profile.'
                              )
                            : undefined
                    }
                >
                    <div className="flex items-center gap-3">
                        <span>
                            {user.mfa_enabled
                                ? t('adminArea.on', 'On')
                                : t('adminArea.off', 'Off')}
                        </span>
                        {user.mfa_enabled && !isSelf && (
                            <button
                                type="button"
                                className={BUTTON.secondary}
                                onClick={() => setAsking({ kind: 'mfa' })}
                                data-testid={`mfa-reset-${user.id}`}
                            >
                                {t('adminArea.user.reset', 'Reset Two-Factor')}
                            </button>
                        )}
                    </div>
                </AdminRow>
                <AdminRow
                    label={t('adminArea.user.lastSignIn', 'Last sign-in')}
                >
                    {user.last_sign_in_at
                        ? formatWhen(user.last_sign_in_at)
                        : t('adminArea.never', 'Never')}
                </AdminRow>
                {access && (
                    <AdminRow
                        label={t('adminArea.user.sessions', 'Open sessions')}
                        hint={t(
                            'adminArea.user.sessionsHint',
                            'Browsers this account is signed in on.'
                        )}
                    >
                        <div className="flex items-center gap-3">
                            <span data-testid="user-sessions">
                                {access.sessions}
                            </span>
                            {access.sessions > (isSelf ? 1 : 0) && (
                                <button
                                    type="button"
                                    className={BUTTON.secondary}
                                    onClick={() =>
                                        setAsking({ kind: 'signOut' })
                                    }
                                    data-testid="user-sign-out"
                                >
                                    {t(
                                        'adminArea.signOutAll.button',
                                        'Sign Out Everywhere'
                                    )}
                                </button>
                            )}
                        </div>
                    </AdminRow>
                )}
            </AdminSection>

            {accessError && (
                <AdminError message={accessError} onRetry={loadAccess} />
            )}

            {access && (
                <AdminSection
                    title={t('adminArea.user.keys', 'API Keys and Apps')}
                    testId="user-keys"
                >
                    {access.api_keys.length + access.apps.length === 0 && (
                        <AdminEmpty>
                            {t(
                                'adminArea.user.noKeys',
                                'No API key or connected app can reach this account.'
                            )}
                        </AdminEmpty>
                    )}
                    {access.api_keys.map((key) => (
                        <AdminRow
                            key={`key-${key.id}`}
                            label={key.name}
                            hint={
                                key.last_used_at
                                    ? t(
                                          'adminArea.user.keyUsed',
                                          'API key, last used {{when}}',
                                          {
                                              when: formatWhen(
                                                  key.last_used_at
                                              ),
                                          }
                                      )
                                    : t(
                                          'adminArea.user.keyUnused',
                                          'API key, never used'
                                      )
                            }
                        >
                            <button
                                type="button"
                                className={BUTTON.quietDanger}
                                onClick={() =>
                                    setAsking({
                                        kind: 'key',
                                        id: key.id,
                                        name: key.name,
                                    })
                                }
                                data-testid={`revoke-key-${key.id}`}
                            >
                                {t('adminArea.key.button', 'Revoke Key')}
                            </button>
                        </AdminRow>
                    ))}
                    {access.apps.map((app) => {
                        const appName =
                            app.client_name ||
                            app.redirect_host ||
                            t('adminArea.app.unnamed', 'Unnamed app');
                        return (
                            <AdminRow
                                key={app.uid}
                                label={appName}
                                hint={t('adminArea.app.hint', 'Connected app')}
                            >
                                <button
                                    type="button"
                                    className={BUTTON.quietDanger}
                                    onClick={() =>
                                        setAsking({
                                            kind: 'app',
                                            uid: app.uid,
                                            name: appName,
                                        })
                                    }
                                >
                                    {t(
                                        'adminArea.app.button',
                                        'Disconnect App'
                                    )}
                                </button>
                            </AdminRow>
                        );
                    })}
                </AdminSection>
            )}

            {access && (
                <AdminSection
                    title={t('adminArea.user.activity', 'Recent Activity')}
                >
                    {access.recent.length === 0 ? (
                        <AdminEmpty>
                            {t(
                                'adminArea.user.noActivity',
                                'Sign-ins and changes to this account are listed here.'
                            )}
                        </AdminEmpty>
                    ) : (
                        <ActivityList events={access.recent} about="one" />
                    )}
                </AdminSection>
            )}

            {(mayDelete || (runsServer && !isSelf && !suspended)) && (
                <AdminSection
                    title={t('adminArea.user.remove', 'Remove Access')}
                >
                    {runsServer && !isSelf && !suspended && (
                        <AdminRow
                            label={t(
                                'adminArea.suspend.action',
                                'Suspend Account'
                            )}
                            hint={t(
                                'adminArea.suspend.hint',
                                'Blocks sign-in and keeps everything.'
                            )}
                        >
                            <button
                                type="button"
                                className={BUTTON.secondary}
                                onClick={() => setAsking({ kind: 'suspend' })}
                                data-testid="user-suspend"
                            >
                                {t(
                                    'adminArea.suspend.button',
                                    'Suspend Account'
                                )}
                            </button>
                        </AdminRow>
                    )}
                    {mayDelete && (
                        <AdminRow
                            label={t(
                                'adminArea.delete.action',
                                'Delete Account'
                            )}
                            hint={t(
                                'adminArea.delete.hint',
                                'Deletes the account and everything in it.'
                            )}
                        >
                            <button
                                type="button"
                                className={BUTTON.quietDanger}
                                onClick={() => setAsking({ kind: 'delete' })}
                                data-testid="user-delete"
                            >
                                {t('actions.deleteAccount', 'Delete Account')}
                            </button>
                        </AdminRow>
                    )}
                </AdminSection>
            )}

            {open === 'edit' && (
                <AdminUserForm
                    editingUser={user}
                    roleDefaults={defaults}
                    onClose={() => setOpen(null)}
                    onCreated={() => undefined}
                    onUpdated={() => {
                        showSuccessToast(
                            t('adminArea.user.saved', 'Account saved')
                        );
                        load();
                    }}
                />
            )}
            {open === 'emails' && (
                <AdminUserEmails userId={id} onClose={() => setOpen(null)} />
            )}
            {open === 'link' && (
                <SignInLinkModal
                    memberId={id}
                    memberName={name}
                    onClose={() => setOpen(null)}
                />
            )}
            {confirm && (
                <AdminConfirm {...confirm} onCancel={() => setAsking(null)} />
            )}
        </AdminPage>
    );
};

export default AdminUserPage;
