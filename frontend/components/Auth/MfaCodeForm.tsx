import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getApiPath } from '../../config/paths';
import AuthField, { AUTH_LINK, AUTH_PRIMARY } from './AuthField';
import AuthMessage from './AuthMessage';

interface MfaCodeFormProps {
    onSuccess: (data: any) => void;
    onExpired: () => void;
}

// The second step of a sign-in on an account with two-factor sign-in: a
// code from the authenticator app, or one of the recovery codes.
const MfaCodeForm: React.FC<MfaCodeFormProps> = ({ onSuccess, onExpired }) => {
    const { t } = useTranslation();
    const [useRecovery, setUseRecovery] = useState(false);
    const [value, setValue] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setError(null);
        try {
            const response = await fetch(getApiPath('login/mfa'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(
                    useRecovery ? { recovery_code: value } : { code: value }
                ),
                credentials: 'include',
            });
            const data = await response.json().catch(() => ({}));
            if (response.ok) {
                onSuccess(data);
                return;
            }
            if (data.mfa_expired) {
                onExpired();
                return;
            }
            setValue('');
            setError(
                response.status === 429
                    ? t(
                          'mfa.tooManyAttempts',
                          'Too many incorrect codes. Try again in 15 minutes.'
                      )
                    : t('mfa.wrongCode', 'That code is not right. Try again.')
            );
        } catch (err) {
            console.error('Error during two-factor sign-in:', err);
            setError(t('errors.generalError'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} data-testid="mfa-form">
            <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">
                {useRecovery
                    ? t(
                          'mfa.recoveryPrompt',
                          'Enter one of your recovery codes. Each code works once.'
                      )
                    : t(
                          'mfa.codePrompt',
                          'Enter the 6-digit code from your authenticator app.'
                      )}
            </p>
            {error && <AuthMessage tone="error">{error}</AuthMessage>}
            <AuthField
                id="mfa-code"
                label={
                    useRecovery
                        ? t('mfa.recoveryCode', 'Recovery code')
                        : t('mfa.code', 'Code')
                }
                name="code"
                type="text"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                autoComplete="one-time-code"
                inputMode={useRecovery ? 'text' : 'numeric'}
                pattern={useRecovery ? undefined : '[0-9 ]*'}
                maxLength={useRecovery ? 16 : 7}
                autoFocus
                required
                data-testid="mfa-code"
            />
            <button
                type="submit"
                disabled={submitting}
                className={AUTH_PRIMARY}
                data-testid="mfa-submit"
            >
                {t('mfa.verify', 'Verify Code')}
            </button>
            <div className="mt-4">
                <button
                    type="button"
                    onClick={() => {
                        setUseRecovery(!useRecovery);
                        setValue('');
                        setError(null);
                    }}
                    className={AUTH_LINK}
                    data-testid="mfa-toggle-recovery"
                >
                    {useRecovery
                        ? t('mfa.useApp', 'Use Your Authenticator App')
                        : t('mfa.useRecovery', 'Use a Recovery Code')}
                </button>
            </div>
        </form>
    );
};

export default MfaCodeForm;
