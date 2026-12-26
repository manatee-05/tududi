import React from 'react';
import {
    ExclamationCircleIcon,
    ExclamationTriangleIcon,
    InformationCircleIcon,
    LightBulbIcon,
    ShieldExclamationIcon,
} from '@heroicons/react/24/outline';

export type CalloutType = 'NOTE' | 'WARNING' | 'TIP' | 'IMPORTANT' | 'DANGER';

interface CalloutConfig {
    borderClass: string;
    bgClass: string;
    headerClass: string;
    icon: React.ComponentType<{ className?: string }>;
    defaultLabel: string;
}

export const CALLOUT_CONFIG: Record<CalloutType, CalloutConfig> = {
    NOTE: {
        borderClass: 'border-gray-300 dark:border-gray-600',
        bgClass: 'bg-gray-50 dark:bg-gray-800/50',
        headerClass: 'text-gray-800 dark:text-gray-100',
        icon: InformationCircleIcon,
        defaultLabel: 'Note',
    },
    TIP: {
        borderClass: 'border-gray-300 dark:border-gray-600',
        bgClass: 'bg-gray-50 dark:bg-gray-800/50',
        headerClass: 'text-gray-800 dark:text-gray-100',
        icon: LightBulbIcon,
        defaultLabel: 'Tip',
    },
    WARNING: {
        borderClass: 'border-gray-300 dark:border-gray-600',
        bgClass: 'bg-gray-50 dark:bg-gray-800/50',
        headerClass: 'text-gray-800 dark:text-gray-100',
        icon: ExclamationTriangleIcon,
        defaultLabel: 'Warning',
    },
    IMPORTANT: {
        borderClass: 'border-gray-300 dark:border-gray-600',
        bgClass: 'bg-gray-50 dark:bg-gray-800/50',
        headerClass: 'text-gray-800 dark:text-gray-100',
        icon: ExclamationCircleIcon,
        defaultLabel: 'Important',
    },
    DANGER: {
        borderClass: 'border-gray-300 dark:border-gray-600',
        bgClass: 'bg-gray-50 dark:bg-gray-800/50',
        headerClass: 'text-gray-800 dark:text-gray-100',
        icon: ShieldExclamationIcon,
        defaultLabel: 'Danger',
    },
};

interface CalloutBlockProps {
    type: CalloutType;
    title?: string;
    children?: React.ReactNode;
}

const CalloutBlock: React.FC<CalloutBlockProps> = ({
    type,
    title,
    children,
}) => {
    const config = CALLOUT_CONFIG[type] ?? CALLOUT_CONFIG.NOTE;
    const Icon = config.icon;

    return (
        <div
            className={`callout callout-${type.toLowerCase()} rounded-lg border ${config.borderClass} ${config.bgClass} px-4 py-3 my-4 not-prose`}
        >
            <div
                className={`flex items-center gap-1.5 font-semibold text-sm mb-1 ${config.headerClass}`}
            >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{title || config.defaultLabel}</span>
            </div>
            {children && (
                <div className="text-sm text-gray-700 dark:text-gray-200 leading-relaxed [&>p:last-child]:mb-0">
                    {children}
                </div>
            )}
        </div>
    );
};

export default CalloutBlock;
