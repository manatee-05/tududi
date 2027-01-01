import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
    fetchSystemStatus,
    setRegistrationEnabled,
    SystemInfo,
} from '../../utils/adminService';
import { useToast } from '../Shared/ToastContext';
import AdminSsoSettings from './AdminSsoSettings';
import {
    AdminError,
    AdminPage,
    AdminRow,
    AdminSection,
    AdminSkeleton,
    AdminSwitch,
    LINK,
} from './ui';

// Who can get in, and how.
const AdminSignInPage: React.FC = () => {
    const { t } = useTranslation();
    const { showSuccessToast, showErrorToast } = useToast();
    const [system, setSystem] = useState<SystemInfo | null>(null);
    const [registration, setRegistration] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            const { system: found } = await fetchSystemStatus();
            setSystem(found);
            setRegistration(found.sign_in.registration_enabled);
        } catch (err: any) {
            setError(err.message);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const changeRegistration = async (enabled: boolean) => {
        setSaving(true);
        try {
            const result = await setRegistrationEnabled(enabled);
            setRegistration(result.enabled);
            showSuccessToast(
                result.enabled
                    ? t(
                          'adminArea.signIn.registrationOn',
                          'Registration turned on'
                      )
                    : t(
                          'adminArea.signIn.registrationOff',
                          'Registration turned off'
                      )
            );
        } catch (err: any) {
            showErrorToast(err.message);
        } finally {
            setSaving(false);
        }
    };

    const canEmail = !!system?.email.enabled && system.email.configured;

    return (
        <AdminPage
            title={t('adminArea.signIn.title', 'Sign-In')}
            description={t(
                'adminArea.signIn.description',
                'Who can create an account, and how people sign in.'
            )}
            testId="admin-sign-in-page"
        >
            {error && <AdminError message={error} onRetry={load} />}
            {!system && !error && <AdminSkeleton rows={2} />}
            {system && (
                <AdminSection
                    title={t('adminArea.signIn.accounts', 'Accounts')}
                >
                    <AdminRow
                        label={t(
                            'adminArea.signIn.registration',
                            'Let anyone create an account'
                        )}
                        hint={
                            registration && !canEmail ? (
                                <span className="text-amber-700 dark:text-amber-400">
                                    {t(
                                        'adminArea.signIn.registrationNoEmail',
                                        "Email is not set up, so nobody can confirm their address after signing up with a password, and invitations can't be sent."
                                    )}{' '}
                                    <Link to="/admin/email" className={LINK}>
                                        {t(
                                            'adminArea.attention.openEmail',
                                            'Open Email'
                                        )}
                                    </Link>
                                </span>
                            ) : (
                                t(
                                    'adminArea.signIn.registrationHint',
                                    'When off, new people need an invitation, also with single sign-on. People who have an account keep signing in.'
                                )
                            )
                        }
                    >
                        <AdminSwitch
                            checked={registration}
                            onChange={changeRegistration}
                            disabled={saving}
                            label={t(
                                'adminArea.signIn.registration',
                                'Let anyone create an account'
                            )}
                            testId="registration-switch"
                        />
                    </AdminRow>
                    <AdminRow
                        label={t(
                            'adminArea.signIn.passwords',
                            'Password sign-in'
                        )}
                        hint={t(
                            'adminArea.signIn.passwordsHint',
                            'Set with PASSWORD_AUTH_ENABLED on the server.'
                        )}
                    >
                        {system.sign_in.password_enabled
                            ? t('adminArea.on', 'On')
                            : t('adminArea.off', 'Off')}
                    </AdminRow>
                </AdminSection>
            )}
            <AdminSsoSettings />
        </AdminPage>
    );
};

export default AdminSignInPage;
