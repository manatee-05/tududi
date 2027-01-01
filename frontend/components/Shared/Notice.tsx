import React from 'react';
import { useTranslation } from 'react-i18next';
import {
    ExclamationCircleIcon,
    ExclamationTriangleIcon,
    InformationCircleIcon,
    XMarkIcon,
} from '@heroicons/react/24/outline';

type Severity = 'info' | 'warning' | 'error';

interface NoticeProps {
    severity: Severity;
    children: React.ReactNode;
    // At most one button or link, the one that fixes it.
    action?: React.ReactNode;
    // Only for info. Warnings and errors stay until the state clears.
    onClose?: () => void;
    className?: string;
    'data-testid'?: string;
}

const LOOK: Record<Severity, { box: string; icon: string }> = {
    info: {
        box: 'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-100',
        icon: 'text-blue-600 dark:text-blue-300',
    },
    warning: {
        box: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-100',
        icon: 'text-amber-600 dark:text-amber-300',
    },
    error: {
        box: 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-900/30 dark:text-red-200',
        icon: 'text-red-600 dark:text-red-300',
    },
};

const ICON = {
    info: InformationCircleIcon,
    warning: ExclamationTriangleIcon,
    error: ExclamationCircleIcon,
};

export const NOTICE_ACTION =
    'shrink-0 rounded-item border border-current px-3 py-1.5 text-sm font-medium transition-colors hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-current disabled:opacity-50 dark:hover:bg-white/10';

// Says that something about the page or the account is in a state that still
// matters: offline, read-only, a failed payment. The result of what someone
// just did is a toast instead, and a wrong field says so at the field.
const Notice: React.FC<NoticeProps> = ({
    severity,
    children,
    action,
    onClose,
    className = '',
    'data-testid': testId,
}) => {
    const { t } = useTranslation();
    const Icon = ICON[severity];
    return (
        <div
            role={severity === 'error' ? 'alert' : 'status'}
            className={`grid animate-notice-in ${className}`}
            data-testid={testId}
        >
            <div className="min-h-0 overflow-hidden">
                <div
                    className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-item border px-4 py-2.5 text-sm sm:flex-nowrap ${LOOK[severity].box}`}
                >
                    <Icon
                        aria-hidden="true"
                        className={`h-5 w-5 shrink-0 ${LOOK[severity].icon}`}
                    />
                    <div className="min-w-0 flex-1 break-words">{children}</div>
                    {action}
                    {severity === 'info' && onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label={t('common.close', 'Close')}
                            className="hit-area shrink-0 rounded-item p-1 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                        >
                            <XMarkIcon className="h-5 w-5" />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Notice;
