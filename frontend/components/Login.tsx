import React, { useState, useEffect, useCallback } from 'react';
import { useToast } from './Shared/ToastContext';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import i18n from 'i18next';
import { useTranslation } from 'react-i18next';
import { getApiPath } from '../config/paths';
import OIDCProviderButtons, { OIDCProvider } from './Auth/OIDCProviderButtons';
import CaptchaWidget from './Auth/CaptchaWidget';
import { fetchCaptchaConfig, CaptchaConfig } from '../utils/captcha';
import { clearCsrfToken } from '../utils/csrfService';
import MfaCodeForm from './Auth/MfaCodeForm';
import AuthPageShell from './Auth/AuthPageShell';
import AuthField, {
    AUTH_LINK,
    AUTH_PRIMARY,
    AUTH_SECONDARY,
} from './Auth/AuthField';
import AuthMessage from './Auth/AuthMessage';

const Login: React.FC = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    // Unknown until the server answers, so neither line about new accounts
    // shows by mistake.
    const [registrationEnabled, setRegistrationEnabled] = useState<
        boolean | null
    >(null);
    const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
    const [resendState, setResendState] = useState<'idle' | 'sent'>('idle');
    const [captcha, setCaptcha] = useState<CaptchaConfig | null>(null);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const [passwordAuthEnabled, setPasswordAuthEnabled] = useState(true);
    const [authMethods, setAuthMethods] = useState<
        'loading' | 'ready' | 'unavailable'
    >('loading');
    // Password (or SSO) accepted, the 2FA code still to come.
    const [mfaStep, setMfaStep] = useState(false);
    const [oidcProviders, setOidcProviders] = useState<OIDCProvider[]>([]);
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { showErrorToast } = useToast();
    const [searchParams] = useSearchParams();
    const [emailFormOpen, setEmailFormOpen] = useState(false);

    // Check for verification status and OIDC errors in URL params
    useEffect(() => {
        const verified = searchParams.get('verified');
        const verifyError = searchParams.get('error');
        const oidcError = searchParams.get('error');

        if (oidcError && !verified) {
            setError(oidcError);
        } else if (verified === 'true') {
            setSuccessMessage(
                t('auth.email_verified', 'Email verified. Sign in to continue.')
            );
        } else if (verified === 'false') {
            if (verifyError === 'expired') {
                setError(
                    t(
                        'auth.verification_expired',
                        'Verification link has expired. Register again.'
                    )
                );
            } else if (verifyError === 'already_verified') {
                setSuccessMessage(
                    t(
                        'auth.already_verified',
                        'Your email is already verified. Sign in to continue.'
                    )
                );
            } else {
                setError(
                    t(
                        'auth.verification_failed',
                        'Email verification failed. Try again.'
                    )
                );
            }
        }
    }, [searchParams, t]);

    // Back from SSO on an account with 2FA (?mfa=1), or a reload halfway
    // through a sign-in: pick up at the code prompt.
    useEffect(() => {
        if (searchParams.get('mfa') === '1') {
            setMfaStep(true);
            return;
        }
        fetch(getApiPath('current_user'), { credentials: 'include' })
            .then((response) => (response.ok ? response.json() : null))
            .then((data) => {
                if (data?.mfa_pending) setMfaStep(true);
            })
            .catch(() => {});
    }, [searchParams]);

    // Check if registration is enabled
    useEffect(() => {
        const checkRegistration = async () => {
            try {
                const response = await fetch(
                    getApiPath('registration-status'),
                    {
                        credentials: 'include',
                    }
                );
                if (response.ok) {
                    const data = await response.json();
                    setRegistrationEnabled(data.enabled);
                }
            } catch (err) {
                console.error('Error checking registration status:', err);
            }
        };
        checkRegistration();
    }, []);

    // Which ways of signing in the server offers. Until both answers are in
    // nothing is drawn: guessing "password" on a failed request would show a
    // form the server has turned off.
    const loadAuthMethods = useCallback(async () => {
        setAuthMethods('loading');
        const readJson = async (path: string) => {
            const response = await fetch(getApiPath(path), {
                credentials: 'include',
            });
            if (!response.ok) throw new Error(`${path}: ${response.status}`);
            return response.json();
        };
        const [passwordAuth, providers] = await Promise.allSettled([
            readJson('password-auth-status'),
            readJson('oidc/providers'),
        ]);
        const passwordEnabled =
            passwordAuth.status === 'fulfilled' &&
            typeof passwordAuth.value?.enabled === 'boolean'
                ? passwordAuth.value.enabled
                : null;
        const providerList =
            providers.status === 'fulfilled' &&
            Array.isArray(providers.value?.providers)
                ? providers.value.providers
                : null;
        [passwordAuth, providers].forEach((result) => {
            if (result.status === 'rejected') {
                console.error('Error loading sign-in methods:', result.reason);
            }
        });

        // The password answer decides whether the form may show, and with
        // password off the provider list is the only way in.
        if (passwordEnabled === null || (!passwordEnabled && !providerList)) {
            setAuthMethods('unavailable');
            return;
        }
        setPasswordAuthEnabled(passwordEnabled);
        setOidcProviders(providerList || []);
        setAuthMethods('ready');
    }, []);

    useEffect(() => {
        loadAuthMethods();
    }, [loadAuthMethods]);

    useEffect(() => {
        fetchCaptchaConfig().then(setCaptcha);
    }, []);

    const handleResendVerification = async () => {
        if (!unverifiedEmail) return;
        if (captcha && !captchaToken) return;
        try {
            await fetch(getApiPath('resend-verification'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: unverifiedEmail,
                    ...(captchaToken ? { captcha_token: captchaToken } : {}),
                }),
                credentials: 'include',
            });
        } catch (err) {
            console.error('Error resending verification email:', err);
            showErrorToast(
                t(
                    'errors.changeNotSaved',
                    "Couldn't save your change. Try again."
                ),
                err
            );
        }
        setResendState('sent');
    };

    const completeSignIn = async (data: any) => {
        // A token fetched before signing in belongs to another session.
        clearCsrfToken();
        if (data.user && data.user.language) {
            await i18n.changeLanguage(data.user.language);
        }

        window.dispatchEvent(
            new CustomEvent('userLoggedIn', { detail: data.user })
        );

        navigate('/today');
    };

    const handleMfaExpired = () => {
        setMfaStep(false);
        setError(
            t(
                'mfa.expired',
                'Sign-in timed out or had too many wrong codes. Sign in again.'
            )
        );
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setUnverifiedEmail(null);
        setResendState('idle');

        try {
            const response = await fetch(getApiPath('login'), {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ email, password }),
                credentials: 'include',
            });

            const data = await response.json();

            if (response.ok && data.mfa_required) {
                setError(null);
                setPassword('');
                setMfaStep(true);
            } else if (response.ok) {
                await completeSignIn(data);
            } else {
                if (data.email_not_verified) {
                    setUnverifiedEmail(email);
                    setError(
                        t(
                            'auth.email_not_verified',
                            'Verify your email address before signing in.'
                        )
                    );
                } else {
                    setError(
                        data.error ||
                            data.errors?.[0] ||
                            t('errors.loginFailed')
                    );
                }
            }
        } catch (err) {
            setError(t('errors.generalError'));
            console.error('Error during login:', err);
        }
    };

    // With a provider on offer the email form waits behind its own button.
    const showChoice = oidcProviders.length > 0;
    const canSignUp =
        registrationEnabled === true &&
        (passwordAuthEnabled || oidcProviders.some((p) => p.sign_up));
    const showEmailForm = passwordAuthEnabled && (!showChoice || emailFormOpen);

    return (
        <AuthPageShell
            title={
                mfaStep
                    ? t('mfa.enterCode', 'Enter Your Code')
                    : t('auth.login', 'Sign In')
            }
        >
            {successMessage && (
                <AuthMessage tone="success">{successMessage}</AuthMessage>
            )}
            {error && <AuthMessage tone="error">{error}</AuthMessage>}
            {unverifiedEmail && (
                <div className="mb-4 text-sm">
                    {resendState === 'sent' ? (
                        <span className="text-sm text-gray-600 dark:text-gray-300">
                            {t(
                                'auth.verification_resent',
                                'If that address belongs to an unverified account, a new verification email is on its way.'
                            )}
                        </span>
                    ) : (
                        <>
                            {captcha && (
                                <CaptchaWidget
                                    siteKey={captcha.site_key}
                                    onToken={setCaptchaToken}
                                />
                            )}
                            <button
                                type="button"
                                onClick={handleResendVerification}
                                disabled={!!captcha && !captchaToken}
                                className={`${AUTH_LINK} disabled:opacity-60`}
                                data-testid="login-resend-verification"
                            >
                                {t(
                                    'auth.resend_verification',
                                    'Resend Verification Email'
                                )}
                            </button>
                        </>
                    )}
                </div>
            )}

            {mfaStep && (
                <MfaCodeForm
                    onSuccess={completeSignIn}
                    onExpired={handleMfaExpired}
                />
            )}

            {!mfaStep && authMethods === 'unavailable' && (
                <div data-testid="login-unavailable">
                    <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">
                        {t(
                            'auth.sign_in_unavailable',
                            "Couldn't load the sign-in options. Check your connection and try again."
                        )}
                    </p>
                    <button
                        type="button"
                        onClick={loadAuthMethods}
                        className={AUTH_PRIMARY}
                        data-testid="login-retry"
                    >
                        {t('common.retry', 'Try Again')}
                    </button>
                </div>
            )}

            {!mfaStep && authMethods === 'ready' && (
                <>
                    <OIDCProviderButtons providers={oidcProviders} />
                    {showChoice && passwordAuthEnabled && !emailFormOpen && (
                        <button
                            type="button"
                            onClick={() => setEmailFormOpen(true)}
                            className={`mt-3 ${AUTH_SECONDARY}`}
                            data-testid="login-use-email"
                        >
                            {t(
                                'auth.use_email_password',
                                'Use Email and Password'
                            )}
                        </button>
                    )}
                    {showEmailForm && (
                        <div
                            className={
                                showChoice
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
                                    autoFocus={showChoice}
                                    name="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    data-testid="login-email"
                                    required
                                />
                                <AuthField
                                    id="password"
                                    label={t('auth.password', 'Password')}
                                    type="password"
                                    autoComplete="current-password"
                                    name="password"
                                    value={password}
                                    onChange={(e) =>
                                        setPassword(e.target.value)
                                    }
                                    data-testid="login-password"
                                    required
                                />
                                <button
                                    type="submit"
                                    className={AUTH_PRIMARY}
                                    data-testid="login-submit"
                                >
                                    {t('auth.login', 'Sign In')}
                                </button>
                                <div className="mt-4">
                                    <Link
                                        to="/forgot-password"
                                        className={AUTH_LINK}
                                        data-testid="login-forgot-link"
                                    >
                                        {t(
                                            'auth.forgot_password_link',
                                            'Forgot your password?'
                                        )}
                                    </Link>
                                </div>
                            </form>
                        </div>
                    )}
                    {!passwordAuthEnabled && !showChoice && (
                        <p className="text-sm text-gray-600 dark:text-gray-300">
                            {t(
                                'auth.no_auth_methods',
                                'No authentication methods available. Contact your administrator.'
                            )}
                        </p>
                    )}
                    {canSignUp && (
                        <p className="mt-6 text-sm text-gray-600 dark:text-gray-300">
                            {t('auth.no_account', "Don't have an account?")}{' '}
                            <Link to="/register" className={AUTH_LINK}>
                                {t('auth.sign_up', 'Sign Up')}
                            </Link>
                        </p>
                    )}
                    {registrationEnabled === false && (
                        <p
                            className="mt-6 text-sm text-gray-600 dark:text-gray-300"
                            data-testid="login-invitation-only"
                        >
                            {t(
                                'auth.invitation_only',
                                'New here? You need an invitation to join.'
                            )}
                        </p>
                    )}
                </>
            )}
        </AuthPageShell>
    );
};

export default Login;
