import React, { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FORM } from '../../constants/formClasses';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';
import {
    ReauthMethod,
    ReauthRequiredError,
    reverify,
} from '../../utils/mfaService';

interface Pending {
    method: ReauthMethod;
    resolve: (ok: boolean) => void;
}

// Runs an action that may need the password or a 2FA code typed again
// (the server answers 403 reauth_required). Shows one prompt, confirms it,
// then runs the action once more. Render `reverifyModal` somewhere in the
// component that uses it.
export function useReverify() {
    const { t } = useTranslation();
    const [pending, setPending] = useState<Pending | null>(null);
    const [value, setValue] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const pendingRef = useRef<Pending | null>(null);

    const ask = (method: ReauthMethod) =>
        new Promise<boolean>((resolve) => {
            const next = { method, resolve };
            pendingRef.current = next;
            setValue('');
            setError(null);
            setPending(next);
        });

    const close = (ok: boolean) => {
        pendingRef.current?.resolve(ok);
        pendingRef.current = null;
        setPending(null);
    };

    const runWithReverify = useCallback(
        async <T,>(action: () => Promise<T>): Promise<T | undefined> => {
            try {
                return await action();
            } catch (err) {
                if (!(err instanceof ReauthRequiredError)) throw err;
                if (!(await ask(err.method))) return undefined;
                return action();
            }
        },
        []
    );

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!pending) return;
        setSubmitting(true);
        setError(null);
        try {
            await reverify(
                pending.method === 'code'
                    ? /^\d{6}$/.test(value.replace(/\s/g, ''))
                        ? { code: value }
                        : { recovery_code: value }
                    : { password: value }
            );
            close(true);
        } catch (err: any) {
            setValue('');
            setError(
                err?.status === 429
                    ? t(
                          'mfa.tooManyAttempts',
                          'Too many incorrect codes. Try again in 15 minutes.'
                      )
                    : pending.method === 'code'
                      ? t('mfa.wrongCode', 'That code is not right. Try again.')
                      : t('mfa.wrongPassword', 'That password is not right.')
            );
        } finally {
            setSubmitting(false);
        }
    };

    const reverifyModal = pending ? (
        <Dialog
            title={t('mfa.reverifyTitle', 'Confirm It Is You')}
            description={
                pending.method === 'code'
                    ? t(
                          'mfa.reverifyCode',
                          'Enter a code from your authenticator app to continue.'
                      )
                    : t(
                          'mfa.reverifyPassword',
                          'Enter your password to continue.'
                      )
            }
            onClose={() => close(false)}
            size="sm"
            raised
            testId="reverify-modal"
            onSubmit={handleSubmit}
            footer={
                <>
                    <Button variant="secondary" onClick={() => close(false)}>
                        {t('common.cancel', 'Cancel')}
                    </Button>
                    <Button
                        type="submit"
                        disabled={submitting || !value}
                        data-testid="reverify-submit"
                    >
                        {t('mfa.confirm', 'Confirm Code')}
                    </Button>
                </>
            }
        >
            <input
                type={pending.method === 'code' ? 'text' : 'password'}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                autoComplete={
                    pending.method === 'code'
                        ? 'one-time-code'
                        : 'current-password'
                }
                inputMode={pending.method === 'code' ? 'numeric' : undefined}
                aria-label={
                    pending.method === 'code'
                        ? t('mfa.code', 'Code')
                        : t('auth.password', 'Password')
                }
                required
                className={`${FORM.input} mt-1 block w-full`}
                data-testid="reverify-input"
            />
            {error && (
                <p
                    role="alert"
                    className="mt-2 text-sm text-red-600 dark:text-red-400"
                >
                    {error}
                </p>
            )}
        </Dialog>
    ) : null;

    return { runWithReverify, reverifyModal };
}
