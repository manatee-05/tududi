import React from 'react';
import { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useHostedMode } from '../../hooks/useHostedMode';
import { ActivityEvent, ActivityPerson } from '../../utils/adminService';
import { roleName } from './roleLabels';
import { describeBrowser, formatDateTime, formatWhen } from './format';
import { LINK, MUTED } from './ui';

const EMAILS: Record<string, string> = {
    verification: 'verification',
    verificationReminder: 'verification',
    memberInvite: 'invitation',
    passwordReset: 'password reset',
};

// What happened, as the end of a sentence that starts with a person.
const describeEvent = (
    t: TFunction,
    event: ActivityEvent,
    hosted: boolean
): string => {
    const { details } = event;
    const name = details.name ?? '';
    switch (event.type) {
        case 'login_success':
            if (event.method === 'oidc') {
                return t(
                    'adminArea.activity.signedInWith',
                    'Signed in with {{provider}}',
                    { provider: event.provider ?? 'SSO' }
                );
            }
            return t('adminArea.activity.signedIn', 'Signed in');
        case 'login_failed':
            return t('adminArea.activity.signInFailed', 'Sign-in failed');
        case 'logout':
            return t('adminArea.activity.signedOut', 'Signed out');
        case 'password_reset':
            return t('adminArea.activity.passwordReset', 'Password reset');
        case 'oidc_linked':
            return t('adminArea.activity.ssoLinked', 'Single sign-on linked');
        case 'oidc_unlinked':
            return t(
                'adminArea.activity.ssoUnlinked',
                'Single sign-on unlinked'
            );
        case 'oidc_provision':
            return t(
                'adminArea.activity.ssoProvisioned',
                'Account created through single sign-on'
            );
        case 'sign_in_link_created':
            return t('adminArea.activity.linkCreated', 'Sign-in link created');
        case 'sign_in_link_revoked':
            return t('adminArea.activity.linkRevoked', 'Sign-in link revoked');
        case 'mfa_enabled':
            return t(
                'adminArea.activity.mfaEnabled',
                'Two-factor sign-in turned on'
            );
        case 'mfa_disabled':
            return t(
                'adminArea.activity.mfaDisabled',
                'Two-factor sign-in turned off'
            );
        case 'mfa_failed':
            return t('adminArea.activity.mfaFailed', 'Wrong two-factor code');
        case 'mfa_reset':
            return t('adminArea.activity.mfaReset', 'Two-factor sign-in reset');
        case 'mfa_recovery_code_used':
            return t(
                'adminArea.activity.recoveryUsed',
                'Signed in with a recovery code'
            );
        case 'mfa_recovery_codes_regenerated':
            return t(
                'adminArea.activity.recoveryRenewed',
                'Recovery codes replaced'
            );
        case 'admin_user_created':
            return t('adminArea.activity.userCreated', 'Account created');
        case 'admin_user_updated': {
            const changes = (details.fields ?? []).map((field) =>
                field === 'role' && details.role
                    ? t(
                          'adminArea.activity.field.role',
                          'role is now {{role}}',
                          {
                              role: roleName(t, details.role, hosted),
                          }
                      )
                    : field === 'email'
                      ? t('adminArea.activity.field.email', 'email')
                      : field === 'password'
                        ? t('adminArea.activity.field.password', 'password')
                        : field === 'permissions'
                          ? t(
                                'adminArea.activity.field.permissions',
                                'permissions'
                            )
                          : t('adminArea.activity.field.name', 'name')
            );
            return t(
                'adminArea.activity.userUpdated',
                'Account changed: {{changes}}',
                { changes: changes.join(', ') }
            );
        }
        case 'admin_user_deleted':
            return t('adminArea.activity.userDeleted', 'Account deleted');
        case 'admin_user_suspended':
            return t('adminArea.activity.userSuspended', 'Account suspended');
        case 'admin_user_reactivated':
            return t(
                'adminArea.activity.userReactivated',
                'Account reactivated'
            );
        case 'admin_user_signed_out':
            return t(
                'adminArea.activity.userSignedOut',
                'Signed out on every browser'
            );
        case 'admin_key_revoked':
            return t(
                'adminArea.activity.keyRevoked',
                'API key {{name}} revoked',
                { name }
            );
        case 'admin_app_disconnected':
            return t(
                'adminArea.activity.appDisconnected',
                'App {{name}} disconnected',
                { name }
            );
        case 'admin_email_sent':
            return t(
                'adminArea.activity.emailSent',
                'Account email sent: {{name}}',
                { name: EMAILS[name] ?? name }
            );
        case 'admin_registration_changed':
            return details.enabled
                ? t(
                      'adminArea.activity.registrationOn',
                      'Registration turned on'
                  )
                : t(
                      'adminArea.activity.registrationOff',
                      'Registration turned off'
                  );
        case 'admin_sso_changed':
            return t(
                'adminArea.activity.ssoChanged',
                'Single sign-on settings saved'
            );
        case 'app_api_call':
            return t(
                'adminArea.activity.appApiCall',
                'Used by app {{name}}: {{action}}',
                { name, action: details.action ?? '' }
            );
        case 'app_api_refused':
            return t(
                'adminArea.activity.appApiRefused',
                'App {{name}} refused: {{action}}',
                { name, action: details.action ?? '' }
            );
        default:
            return event.type.replace(/_/g, ' ');
    }
};

const Person: React.FC<{ person: ActivityPerson }> = ({ person }) => (
    <Link to={`/admin/users/${person.id}`} className={LINK}>
        {person.label}
    </Link>
);

// Events, newest first. `about` hides whose account it is where the page
// already says so.
const ActivityList: React.FC<{
    events: ActivityEvent[];
    about?: 'everyone' | 'one';
}> = ({ events, about = 'everyone' }) => {
    const { t } = useTranslation();
    const hosted = useHostedMode();
    return (
        <ul className="divide-y divide-gray-200 dark:divide-gray-800">
            {events.map((event) => {
                const failed =
                    event.type === 'login_failed' ||
                    event.type === 'mfa_failed';
                const name = event.details.label ?? event.details.email;
                const browser = describeBrowser(event.user_agent);
                return (
                    <li
                        key={event.id}
                        className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3 text-sm"
                        data-testid={`activity-${event.id}`}
                    >
                        <div className="min-w-0 flex-1 basis-64">
                            <div className="break-words">
                                <span
                                    className={
                                        failed
                                            ? 'text-red-700 dark:text-red-400'
                                            : 'text-gray-900 dark:text-gray-100'
                                    }
                                >
                                    {describeEvent(t, event, hosted)}
                                </span>
                                {about === 'everyone' && event.user && (
                                    <>
                                        {': '}
                                        <Person person={event.user} />
                                    </>
                                )}
                                {!event.user && name && (
                                    <span className="text-gray-900 dark:text-gray-100">
                                        {`: ${name}`}
                                    </span>
                                )}
                            </div>
                            <div className={`mt-0.5 break-words ${MUTED}`}>
                                {event.actor && (
                                    <span>
                                        {t(
                                            'adminArea.activity.by',
                                            'By {{name}}',
                                            { name: event.actor.label }
                                        )}
                                        {(browser || event.ip) && ', '}
                                    </span>
                                )}
                                {[browser, event.ip].filter(Boolean).join(', ')}
                            </div>
                        </div>
                        <time
                            dateTime={event.at}
                            title={formatDateTime(event.at)}
                            className={`shrink-0 ${MUTED}`}
                        >
                            {formatWhen(event.at)}
                        </time>
                    </li>
                );
            })}
        </ul>
    );
};

export default ActivityList;
