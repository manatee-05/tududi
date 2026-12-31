import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getApiPath } from '../config/paths';
import { PASSWORD_MIN_LENGTH } from '../utils/passwordPolicy';
import AuthPageShell from './Auth/AuthPageShell';
import CaptchaWidget from './Auth/CaptchaWidget';
import OIDCProviderButtons from './Auth/OIDCProviderButtons';
import { fetchCaptchaConfig, CaptchaConfig } from '../utils/captcha';
import AuthField, {
    AUTH_LINK,
    AUTH_PRIMARY,
    AUTH_SECONDARY,
} from './Auth/AuthField';
import AuthMessage from './Auth/AuthMessage';

const Register: React.FC = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const [passwordAuthEnabled, setPasswordAuthEnabled] = useState(true);
    const [registrationEnabled, setRegistrationEnabled] = useState(true);
    const [loading, setLoading] = useState(true);
    const [captcha, setCaptcha] = useState<CaptchaConfig | null>(null);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const [emailFormOpen, setEmailFormOpen] = useState(false);
    const [captchaReset, setCaptchaReset] = useState(0);
    const [oidcProviders, setOidcProviders] = useState<
        { slug: string; name: string }[]
    >([]);

    useEffect(() => {
        fetchCaptchaConfig().then(setCaptcha);
    }, []);

    useEffect(() => {
        fetch(getApiPath('oidc/providers'), { credentials: 'include' })
            .then((response) => (response.ok ? response.json() : null))
            .then((data) => setOidcProviders(data?.providers || []))
            .catch((err) =>
                console.error('Error fetching OIDC providers:', err)
            );
    }, []);
    const { t, i18n } = useTranslation();
    useEffect(() => {
        const checkStatus = async () => {
            try {
                const [passwordAuthRes, registrationRes] = await Promise.all([
                    fetch('/api/password-auth-status', {
                        credentials: 'include',
                    }),
                    fetch('/api/registration-status', {
                        credentials: 'include',
                    }),
                ]);
                if (passwordAuthRes.ok) {
                    const data = await passwordAuthRes.json();
                    setPasswordAuthEnabled(data.enabled);
                }
                if (registrationRes.ok) {
                    const data = await registrationRes.json();
                    setRegistrationEnabled(data.enabled);
                }
            } catch (err) {
                console.error('Error checking registration status:', err);
            } finally {
                setLoading(false);
            }
        };
        checkStatus();
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (password !== confirmPassword) {
            setError(t('auth.passwords_not_match', 'Passwords do not match'));
            return;
        }

        if (password.length < PASSWORD_MIN_LENGTH) {
            setError(
                t('auth.password_too_short', {
                    defaultValue:
                        'Password must be at least {{count}} characters long',
                    count: PASSWORD_MIN_LENGTH,
                })
            );
            return;
        }

        if (captcha && !captchaToken) {
            setError(
                t(
                    'auth.captcha_required',
                    'Complete the verification, then try again.'
                )
            );
            return;
        }

        try {
            const response = await fetch('/api/register', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    email,
                    password,
                    // The first emails go out in the language of this form.
                    language: i18n.language,
                    // Due dates and reminders use this zone (see Profile).
                    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                    ...(captchaToken ? { captcha_token: captchaToken } : {}),
                }),
                credentials: 'include',
            });

            const data = await response.json();

            if (response.ok) {
                setSuccess(true);
            } else {
                setCaptchaReset((k) => k + 1);
                setError(
                    data.error ||
                        t(
                            'auth.registration_failed',
                            'Registration failed. Try again.'
                        )
                );
            }
        } catch (err) {
            setError(t('auth.error_occurred', 'An error occurred. Try again.'));
            console.error('Error during registration:', err);
        }
    };

    if (loading) {
        return (
            <AuthPageShell title={t('auth.sign_up', 'Sign up')}>
                <p className="text-sm text-gray-600 dark:text-gray-300">
                    {t('common.loading', 'Loading...')}
                </p>
            </AuthPageShell>
        );
    }

    if (!passwordAuthEnabled) {
        return (
            <AuthPageShell
                title={t(
                    'auth.password_registration_disabled',
                    'Password Registration Disabled'
                )}
            >
                <p className="mb-6 text-sm text-gray-600 dark:text-gray-300">
                    {t(
                        'auth.password_registration_disabled_message',
                        'Password-based registration is not available. Use SSO to sign in.'
                    )}
                </p>
                <Link to="/login" className={AUTH_LINK}>
                    {t('auth.back_to_login', 'Back to sign in')}
                </Link>
            </AuthPageShell>
        );
    }

    if (!registrationEnabled) {
        return (
            <AuthPageShell
                title={t(
                    'auth.registration_closed_title',
                    'Registration Closed'
                )}
            >
                <p className="mb-6 text-sm text-gray-600 dark:text-gray-300">
                    {t(
                        'auth.registration_closed_message',
                        'New account registration is currently disabled. Contact your administrator for access.'
                    )}
                </p>
                <Link to="/login" className={AUTH_LINK}>
                    {t('auth.back_to_login', 'Back to sign in')}
                </Link>
            </AuthPageShell>
        );
    }

    if (success) {
        return (
            <AuthPageShell
                title={t(
                    'auth.registration_successful',
                    'Verify your email address'
                )}
                titleTestId="register-success-heading"
            >
                <p
                    className="mb-6 text-sm text-gray-600 dark:text-gray-300"
                    data-testid="register-success-message"
                >
                    {t(
                        'auth.registration_email_sent',
                        'Verify your email address to activate your account. We have sent you a link, check your inbox.'
                    )}
                </p>
                <Link
                    to="/login"
                    className={AUTH_LINK}
                    data-testid="register-success-back-link"
                >
                    {t('auth.back_to_login', 'Back to sign in')}
                </Link>
            </AuthPageShell>
        );
    }

    return (
        <AuthPageShell
            title={t('auth.sign_up', 'Sign up')}
            titleTestId="register-heading"
        >
            {error && (
                <AuthMessage tone="error" testId="register-error">
                    {error}
                </AuthMessage>
            )}
            <OIDCProviderButtons providers={oidcProviders} mode="signUp" />
            {oidcProviders.length > 0 && !emailFormOpen ? (
                <button
                    type="button"
                    onClick={() => setEmailFormOpen(true)}
                    className={`mt-3 ${AUTH_SECONDARY}`}
                    data-testid="register-use-email"
                >
                    {t('auth.use_email_password', 'Use email and password')}
                </button>
            ) : (
                <div
                    className={
                        oidcProviders.length > 0
                            ? 'mt-6 border-t border-gray-200 pt-6 dark:border-gray-700'
                            : undefined
                    }
                >
                    <form onSubmit={handleSubmit}>
                        <AuthField
                            id="email"
                            label={t('auth.email', 'Email')}
                            type="email"
                            autoComplete="username"
                            name="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            data-testid="register-email"
                            required
                        />
                        <AuthField
                            id="password"
                            label={t('auth.password', 'Password')}
                            type="password"
                            autoComplete="new-password"
                            name="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            data-testid="register-password"
                            required
                            minLength={PASSWORD_MIN_LENGTH}
                        />
                        <AuthField
                            id="confirmPassword"
                            label={t(
                                'auth.confirm_password',
                                'Confirm Password'
                            )}
                            type="password"
                            autoComplete="new-password"
                            name="confirmPassword"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            data-testid="register-confirm-password"
                            required
                            minLength={PASSWORD_MIN_LENGTH}
                        />
                        {captcha && (
                            <CaptchaWidget
                                siteKey={captcha.site_key}
                                onToken={setCaptchaToken}
                                resetKey={captchaReset}
                            />
                        )}
                        <button
                            type="submit"
                            disabled={!!captcha && !captchaToken}
                            className={AUTH_PRIMARY}
                            data-testid="register-submit"
                        >
                            {t('auth.sign_up', 'Sign up')}
                        </button>
                    </form>
                </div>
            )}
            <p className="mt-6 text-sm text-gray-600 dark:text-gray-300">
                {t('auth.already_have_account', 'Already have an account?')}{' '}
                <Link
                    to="/login"
                    className={AUTH_LINK}
                    data-testid="register-login-link"
                >
                    {t('auth.login', 'Sign in')}
                </Link>
            </p>
        </AuthPageShell>
    );
};

export default Register;
