import React from 'react';
import { useTranslation } from 'react-i18next';

const BLOCK = 'rounded bg-gray-200 dark:bg-gray-700/60';
const WIDTHS = ['w-3/5', 'w-2/5', 'w-1/2', 'w-1/3', 'w-2/3'];

// Placeholder rows in the shape of a task list, shown while one loads. They
// hold still: only things that change are animated.
export const ListSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => {
    const { t } = useTranslation();
    return (
        <div
            role="status"
            aria-label={t('common.loading', 'Loading...')}
            className="flex flex-col gap-2 animate-fade-in"
            data-testid="list-skeleton"
        >
            {Array.from({ length: rows }, (_, index) => (
                <div
                    key={index}
                    aria-hidden="true"
                    className="flex h-12 items-center gap-3 rounded-lg bg-white px-4 dark:bg-gray-900"
                >
                    <span className={`h-4 w-4 shrink-0 ${BLOCK}`} />
                    <span
                        className={`h-3 ${BLOCK} ${WIDTHS[index % WIDTHS.length]}`}
                    />
                </div>
            ))}
        </div>
    );
};
