import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { OfflineQueuedError } from '../../utils/authUtils';
import { errorText } from '../../utils/errorText';
import {
    CheckCircleIcon,
    ExclamationCircleIcon,
    XMarkIcon,
} from '@heroicons/react/24/outline';

type ToastMessage = string | React.ReactNode;

interface Toast {
    id: number;
    message: ToastMessage;
    type: 'success' | 'error';
    onUndo?: () => void;
    // Goes up when the same message comes again, which restarts the timer.
    repeats: number;
}

interface ToastContextProps {
    showSuccessToast: (message: ToastMessage) => void;
    // With the error itself, a change that waits for a connection is told apart
    // from one that failed.
    showErrorToast: (message: ToastMessage, error?: unknown) => void;
    showUndoToast: (message: ToastMessage, onUndo: () => void) => void;
}

// Shared values of the Manatee Labs standard (tokens/shared.json, feedback).
export const TOAST_SUCCESS_MS = 4000;
export const TOAST_ACTION_MS = 6000;
export const TOAST_ERROR_MS = 8000;
const TOAST_MAX_STACK = 3;
const TOAST_EXIT_MS = 150;

const lifetime = (toast: Toast): number => {
    if (toast.type === 'error') return TOAST_ERROR_MS;
    return toast.onUndo ? TOAST_ACTION_MS : TOAST_SUCCESS_MS;
};

const ToastContext = createContext<ToastContextProps | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({
    children,
}) => {
    const { t } = useTranslation();
    const [toasts, setToasts] = useState<Toast[]>([]);
    const nextId = useRef(0);

    const removeToast = useCallback((id: number) => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
    }, []);

    const add = useCallback(
        (
            type: Toast['type'],
            message: ToastMessage,
            onUndo?: () => void
        ): void => {
            const id = ++nextId.current;
            setToasts((current) => {
                const same =
                    !onUndo && typeof message === 'string'
                        ? current.find(
                              (toast) =>
                                  toast.type === type &&
                                  toast.message === message &&
                                  !toast.onUndo
                          )
                        : undefined;
                if (same) {
                    return current.map((toast) =>
                        toast === same
                            ? { ...toast, repeats: toast.repeats + 1 }
                            : toast
                    );
                }
                return [
                    { id, type, message, onUndo, repeats: 0 },
                    ...current,
                ].slice(0, TOAST_MAX_STACK);
            });
        },
        []
    );

    const value = useMemo<ToastContextProps>(
        () => ({
            showSuccessToast: (message) => add('success', message),
            showErrorToast: (message, error) =>
                error instanceof OfflineQueuedError
                    ? add(
                          'success',
                          t(
                              'offline.queued',
                              'Saved on this device. It is sent when you are back online.'
                          )
                      )
                    : add(
                          'error',
                          typeof message === 'string'
                              ? errorText(message)
                              : message
                      ),
            showUndoToast: (message, onUndo) => add('success', message, onUndo),
        }),
        [add, t]
    );

    return (
        <ToastContext.Provider value={value}>
            {children}
            <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4.5rem)] z-[10060] flex flex-col items-center gap-2 px-1.5">
                {toasts.map((toast) => (
                    <ToastItem
                        key={toast.id}
                        toast={toast}
                        onRemove={removeToast}
                    />
                ))}
            </div>
        </ToastContext.Provider>
    );
};

export const useToast = () => {
    const context = useContext(ToastContext);
    if (context === undefined) {
        throw new Error('useToast must be used within a ToastProvider');
    }
    return context;
};

const TOAST_BUTTON =
    'shrink-0 rounded-lg transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white';

const ToastItem: React.FC<{
    toast: Toast;
    onRemove: (id: number) => void;
}> = ({ toast, onRemove }) => {
    const { t } = useTranslation();
    const { id, message, type, onUndo, repeats } = toast;
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const isError = type === 'error';
    const hasButtons = isError || !!onUndo;
    const held = hovered || focused;
    const duration = lifetime(toast);

    // The timer stops while someone is reading or using the toast, and starts
    // again when they leave it.
    useEffect(() => {
        if (held) return;
        const timer = setTimeout(() => setLeaving(true), duration);
        return () => clearTimeout(timer);
    }, [held, duration, repeats]);

    useEffect(() => {
        if (!leaving) return;
        const timer = setTimeout(() => onRemove(id), TOAST_EXIT_MS);
        return () => clearTimeout(timer);
    }, [leaving, id, onRemove]);

    const close = () => setLeaving(true);
    const Icon = isError ? ExclamationCircleIcon : CheckCircleIcon;

    return (
        <div
            role={isError ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-max max-w-full items-center gap-3 rounded-nav bg-gray-900 py-2 pl-4 text-sm text-white shadow-lg sm:max-w-[480px] dark:bg-gray-700 dark:ring-1 dark:ring-white/10 ${
                hasButtons ? 'pr-2' : 'cursor-pointer pr-4'
            } ${leaving ? 'animate-toast-out' : 'animate-toast-in'}`}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            // A plain result can be tapped away; the others have a button.
            onClick={hasButtons ? undefined : close}
            data-testid={`toast-${type}`}
        >
            <Icon
                aria-hidden="true"
                className={`h-5 w-5 shrink-0 ${
                    isError ? 'text-red-400' : 'text-green-400'
                }`}
            />
            <div className="min-w-0 flex-1 break-words py-1">{message}</div>
            {onUndo && (
                <button
                    type="button"
                    onClick={() => {
                        onRemove(id);
                        onUndo();
                    }}
                    className={`${TOAST_BUTTON} px-3 py-1.5 font-semibold`}
                >
                    {t('common.undo', 'Undo')}
                </button>
            )}
            {hasButtons && (
                <button
                    type="button"
                    onClick={close}
                    aria-label={t('common.close', 'Close')}
                    className={`hit-area ${TOAST_BUTTON} p-1.5 text-white/70 hover:text-white`}
                >
                    <XMarkIcon className="h-5 w-5" />
                </button>
            )}
        </div>
    );
};
