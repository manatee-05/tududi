import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getApiPath } from '../../config/paths';
import { getPostHeadersWithCsrf } from '../../utils/authUtils';
import AuthPageShell from './AuthPageShell';
import CaptchaWidget from './CaptchaWidget';
import { fetchCaptchaConfig, CaptchaConfig } from '../../utils/captcha';
import AuthField, { AUTH_LINK, AUTH_PRIMARY } from './AuthField';
import AuthMessage from './AuthMessage';

const ForgotPassword: React.FC = () => {
    const { t } = useTranslation();
    const [email, setEmail] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [captcha, setCaptcha] = useState<CaptchaConfig | null>(null);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const [captchaReset, setCaptchaReset] = useState(0);

    useEffect(() => {
        fetchCaptchaConfig().then(setCaptcha);
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        if (captcha && !captchaToken) {
            setError(
                t(
                    'auth.captcha_required',
                    'Complete the verification, then try again.'
                )
            );
            return;
        }
        setSubmitting(true);
        try {
            const response = await fetch(getApiPath('forgot-password'), {
                method: 'POST',
                // A signed-in session (e.g. the admin who sent the invite,
                // in the same browser) makes the server require a CSRF token.
                headers: await getPostHeadersWithCsrf(),
                body: JSON.stringify({
                    email,
                    ...(captchaToken ? { captcha_token: captchaToken } : {}),
                }),
                credentials: 'include',
            });
            if (response.ok) {
                setSent(true);
            } else {
                setCaptchaReset((k) => k + 1);
                const data = await response.json().catch(() => ({}));
                setError(
                    data.error ||
                        t(
                            'auth.error_occurred',
                            'An error occurred. Try again.'
                        )
                );
            }
        } catch (err) {
            setError(t('auth.error_occurred', 'An error occurred. Try again.'));
            console.error('Error requesting password reset:', err);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AuthPageShell
            title={t('auth.forgot_password_title', 'Forgot your password?')}
        >
            {sent ? (
                <div data-testid="forgot-sent">
                    <p className="text-sm text-gray-600 dark:text-gray-300 mb-6">
                        {t(
                            'auth.forgot_password_sent',
                            'If an account exists for that email, we have sent a link to choose a new password. Check your inbox.'
                        )}
                    </p>
                    <Link to="/login" className={AUTH_LINK}>
                        {t('auth.back_to_login', 'Back to sign in')}
                    </Link>
                </div>
            ) : (
                <form onSubmit={handleSubmit}>
                    <p className="text-sm text-gray-600 dark:text-gray-300 mb-6">
                        {t(
                            'auth.forgot_password_intro',
                            'Enter the email address of your account and we will send you a link to choose a new password.'
                        )}
                    </p>
                    {error && (
                        <AuthMessage tone="error" testId="forgot-error">
                            {error}
                        </AuthMessage>
                    )}
                    <AuthField
                        id="email"
                        label={t('auth.email', 'Email')}
                        type="email"
                        name="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        data-testid="forgot-email"
                        required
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
                        disabled={submitting || (!!captcha && !captchaToken)}
                        className={AUTH_PRIMARY}
                        data-testid="forgot-submit"
                    >
                        {t('auth.send_reset_link', 'Send reset link')}
                    </button>
                    <div className="mt-6 text-sm text-gray-600 dark:text-gray-300">
                        <Link to="/login" className={AUTH_LINK}>
                            {t('auth.back_to_login', 'Back to sign in')}
                        </Link>
                    </div>
                </form>
            )}
        </AuthPageShell>
    );
};

export default ForgotPassword;
