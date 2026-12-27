import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ExclamationCircleIcon } from '@heroicons/react/24/outline';

// The parts every admin page is built from.

const button =
    'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium max-sm:min-h-[44px] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900 disabled:cursor-not-allowed disabled:opacity-50';

export const BUTTON = {
    primary: `${button} bg-blue-600 text-white hover:bg-blue-700`,
    secondary: `${button} border border-gray-300 bg-white text-gray-800 hover:bg-gray-100 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700`,
    danger: `${button} bg-red-600 text-white hover:bg-red-700`,
    quietDanger: `${button} border border-gray-300 bg-white text-red-700 hover:bg-red-50 dark:border-gray-600 dark:bg-gray-800 dark:text-red-400 dark:hover:bg-red-900/30`,
};

const FIELD =
    'rounded-lg border border-gray-300 bg-white py-2 text-sm text-gray-900 placeholder-gray-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-400';

export const INPUT = `${FIELD} w-full px-3`;

// A filter beside a page title or a search box: as wide as its longest option.
export const SELECT = `${FIELD} w-auto pl-3 pr-9`;

export const CARD =
    'overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900';

export const MUTED = 'text-gray-600 dark:text-gray-400';

export const LINK =
    'rounded font-medium text-blue-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-blue-400';

export const AdminPage: React.FC<{
    title: React.ReactNode;
    description?: React.ReactNode;
    actions?: React.ReactNode;
    before?: React.ReactNode;
    testId?: string;
    children: React.ReactNode;
}> = ({ title, description, actions, before, testId, children }) => (
    <div
        className="w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-8"
        data-testid={testId}
    >
        {before}
        <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
                <h1 className="break-words text-xl font-semibold text-gray-900 dark:text-gray-100">
                    {title}
                </h1>
                {description && (
                    <p className={`mt-1 max-w-2xl text-sm ${MUTED}`}>
                        {description}
                    </p>
                )}
            </div>
            {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
        <div className="space-y-8">{children}</div>
    </div>
);

export const AdminSection: React.FC<{
    title: React.ReactNode;
    description?: React.ReactNode;
    action?: React.ReactNode;
    testId?: string;
    children: React.ReactNode;
}> = ({ title, description, action, testId, children }) => {
    const id = useId();
    return (
        <section aria-labelledby={id} data-testid={testId}>
            <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
                <div>
                    <h2
                        id={id}
                        className="text-sm font-semibold text-gray-900 dark:text-gray-100"
                    >
                        {title}
                    </h2>
                    {description && (
                        <p className={`mt-0.5 max-w-2xl text-sm ${MUTED}`}>
                            {description}
                        </p>
                    )}
                </div>
                {action}
            </div>
            <div
                className={`${CARD} divide-y divide-gray-200 dark:divide-gray-800`}
            >
                {children}
            </div>
        </section>
    );
};

// One line of a section: what it is on the left, its value or control on the
// right.
export const AdminRow: React.FC<{
    label: React.ReactNode;
    hint?: React.ReactNode;
    testId?: string;
    children?: React.ReactNode;
}> = ({ label, hint, testId, children }) => (
    <div
        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3"
        data-testid={testId}
    >
        <div className="min-w-0 flex-1 basis-56">
            <div className="break-words text-sm text-gray-900 dark:text-gray-100">
                {label}
            </div>
            {hint && (
                <div className={`mt-0.5 break-words text-sm ${MUTED}`}>
                    {hint}
                </div>
            )}
        </div>
        {children !== undefined && children !== null && (
            <div className="min-w-0 break-words text-sm text-gray-900 dark:text-gray-100">
                {children}
            </div>
        )}
    </div>
);

export const AdminEmpty: React.FC<{
    testId?: string;
    children: React.ReactNode;
}> = ({ testId, children }) => (
    <p className={`px-4 py-5 text-sm ${MUTED}`} data-testid={testId}>
        {children}
    </p>
);

export const AdminSkeleton: React.FC<{ rows?: number }> = ({ rows = 4 }) => {
    const { t } = useTranslation();
    return (
        <div
            role="status"
            aria-label={t('common.loading', 'Loading…')}
            className={`${CARD} divide-y divide-gray-200 dark:divide-gray-800`}
        >
            {Array.from({ length: rows }, (_, i) => (
                <div key={i} className="px-4 py-4">
                    <div className="h-3.5 w-1/3 rounded bg-gray-200 dark:bg-gray-800" />
                    <div className="mt-2 h-3 w-1/2 rounded bg-gray-100 dark:bg-gray-800/60" />
                </div>
            ))}
        </div>
    );
};

export const AdminError: React.FC<{
    message: string;
    onRetry?: () => void;
}> = ({ message, onRetry }) => {
    const { t } = useTranslation();
    return (
        <div
            role="alert"
            className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-900/20 dark:text-red-300"
        >
            <ExclamationCircleIcon className="h-5 w-5 shrink-0" />
            <span className="min-w-0 flex-1">{message}</span>
            {onRetry && (
                <button
                    type="button"
                    className={BUTTON.secondary}
                    onClick={onRetry}
                >
                    {t('adminArea.tryAgain', 'Try Again')}
                </button>
            )}
        </div>
    );
};

export const AdminSwitch: React.FC<{
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: string;
    disabled?: boolean;
    testId?: string;
}> = ({ checked, onChange, label, disabled, testId }) => (
    <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        data-testid={testId}
        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-gray-900 ${
            checked ? 'bg-blue-600' : 'bg-gray-400 dark:bg-gray-600'
        }`}
    >
        <span
            className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                checked ? 'translate-x-5' : 'translate-x-0'
            }`}
        />
    </button>
);

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// The frame every admin dialog shares: Escape and the backdrop close it, Tab
// stays inside it, and focus goes back to what opened it.
export const AdminDialog: React.FC<{
    title: React.ReactNode;
    role?: 'dialog' | 'alertdialog';
    onClose: () => void;
    testId?: string;
    children: React.ReactNode;
}> = ({ title, role = 'dialog', onClose, testId, children }) => {
    const titleId = useId();
    const panel = useRef<HTMLDivElement>(null);
    const close = useRef(onClose);
    close.current = onClose;

    useEffect(() => {
        const opener = document.activeElement as HTMLElement | null;
        const first =
            panel.current?.querySelector<HTMLElement>('[data-autofocus]') ??
            panel.current?.querySelector<HTMLElement>(FOCUSABLE);
        first?.focus();

        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                close.current();
                return;
            }
            if (e.key !== 'Tab' || !panel.current) return;
            const items = Array.from(
                panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)
            );
            if (items.length === 0) return;
            const last = items[items.length - 1];
            if (e.shiftKey && document.activeElement === items[0]) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                items[0].focus();
            }
        };
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('keydown', onKey);
            opener?.focus?.();
        };
    }, []);

    return createPortal(
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                ref={panel}
                role={role}
                aria-modal="true"
                aria-labelledby={titleId}
                data-testid={testId}
                className="flex max-h-[90vh] w-full max-w-md flex-col overflow-y-auto rounded-xl bg-white p-5 shadow-xl dark:bg-gray-900 dark:ring-1 dark:ring-gray-700"
            >
                <h2
                    id={titleId}
                    className="break-words text-base font-semibold text-gray-900 dark:text-gray-100"
                >
                    {title}
                </h2>
                {children}
            </div>
        </div>,
        document.body
    );
};

// Asks before something that affects someone else. `acknowledge` adds the
// checkbox for what can't be undone.
export const AdminConfirm: React.FC<{
    title: string;
    message: React.ReactNode;
    confirmLabel: string;
    cancelLabel: string;
    acknowledge?: boolean;
    danger?: boolean;
    onConfirm: () => Promise<void> | void;
    onCancel: () => void;
}> = ({
    title,
    message,
    confirmLabel,
    cancelLabel,
    acknowledge = false,
    danger = true,
    onConfirm,
    onCancel,
}) => {
    const { t } = useTranslation();
    const [accepted, setAccepted] = useState(false);
    const [reminded, setReminded] = useState(false);
    const [busy, setBusy] = useState(false);
    const blocked = acknowledge && !accepted;

    const confirm = async () => {
        if (blocked) {
            setReminded(true);
            return;
        }
        setBusy(true);
        try {
            await onConfirm();
        } finally {
            setBusy(false);
        }
    };

    return (
        <AdminDialog
            title={title}
            role="alertdialog"
            onClose={onCancel}
            testId="admin-confirm"
        >
            <div className="mt-2 text-sm text-gray-700 dark:text-gray-300">
                {message}
            </div>
            {acknowledge && (
                <div className="mt-4">
                    <label className="flex items-start gap-2 text-sm text-gray-900 dark:text-gray-100">
                        <input
                            type="checkbox"
                            checked={accepted}
                            onChange={(e) => {
                                setAccepted(e.target.checked);
                                setReminded(false);
                            }}
                            className="mt-0.5 h-4 w-4"
                            data-testid="admin-confirm-acknowledge"
                        />
                        {t(
                            'adminArea.confirm.acknowledge',
                            "I understand this can't be undone"
                        )}
                    </label>
                    {reminded && (
                        <p
                            role="alert"
                            className="mt-1 text-sm text-red-700 dark:text-red-400"
                        >
                            {t(
                                'adminArea.confirm.acknowledgeFirst',
                                'Check the box to continue.'
                            )}
                        </p>
                    )}
                </div>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
                <button
                    type="button"
                    className={BUTTON.secondary}
                    onClick={onCancel}
                    data-autofocus
                >
                    {cancelLabel}
                </button>
                <button
                    type="button"
                    aria-disabled={blocked || busy}
                    disabled={busy}
                    className={`${danger ? BUTTON.danger : BUTTON.primary} ${blocked ? 'opacity-50' : ''}`}
                    onClick={confirm}
                    data-testid="admin-confirm-action"
                >
                    {confirmLabel}
                </button>
            </div>
        </AdminDialog>
    );
};
