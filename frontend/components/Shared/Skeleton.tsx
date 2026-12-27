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
            aria-label={t('common.loading', 'Loading…')}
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

export type SkeletonKind =
    'lines' | 'list' | 'cards' | 'columns' | 'matrix' | 'page';

const Block: React.FC<{ className: string }> = ({ className }) => (
    <span className={`block ${BLOCK} ${className}`} />
);

const Lines: React.FC<{ rows: number }> = ({ rows }) => (
    <div className="flex flex-col gap-3 py-2">
        {Array.from({ length: rows }, (_, index) => (
            <Block
                key={index}
                className={`h-3 ${WIDTHS[index % WIDTHS.length]}`}
            />
        ))}
    </div>
);

const Boxes: React.FC<{ rows: number; className: string; box: string }> = ({
    rows,
    className,
    box,
}) => (
    <div className={`grid gap-4 ${className}`}>
        {Array.from({ length: rows }, (_, index) => (
            <div
                key={index}
                className={`flex flex-col gap-3 rounded-lg bg-white p-4 dark:bg-gray-900 ${box}`}
            >
                <Block className="h-4 w-1/2" />
                <Block className="h-3 w-4/5" />
                <Block className="h-3 w-2/3" />
            </div>
        ))}
    </div>
);

// Holds the place of content that is loading, in the shape it will have. The
// shapes stand still, and screen readers hear "Loading" once.
export const Skeleton: React.FC<{
    kind?: SkeletonKind;
    rows?: number;
    // Alone on a page, it brings the page's margins and a title.
    page?: boolean;
}> = ({ kind = 'lines', rows, page = false }) => {
    const { t } = useTranslation();
    if (page) {
        return (
            <div className="mx-auto w-full max-w-7xl px-4 pb-8 pt-4 sm:px-6 lg:px-8">
                <Block className="mb-8 h-7 w-40" />
                <Skeleton kind={kind} rows={rows} />
            </div>
        );
    }
    if (kind === 'list') return <ListSkeleton rows={rows} />;

    return (
        <div
            role="status"
            aria-label={t('common.loading', 'Loading…')}
            className="w-full animate-fade-in"
            data-testid={`${kind}-skeleton`}
        >
            <div aria-hidden="true">
                {kind === 'lines' && <Lines rows={rows ?? 3} />}
                {kind === 'cards' && (
                    <Boxes
                        rows={rows ?? 6}
                        className="sm:grid-cols-2 lg:grid-cols-3"
                        box="h-32"
                    />
                )}
                {kind === 'columns' && (
                    <Boxes
                        rows={rows ?? 4}
                        className="sm:grid-cols-2 lg:grid-cols-4"
                        box="h-72"
                    />
                )}
                {kind === 'matrix' && (
                    <Boxes rows={4} className="md:grid-cols-2" box="h-56" />
                )}
                {kind === 'page' && (
                    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6">
                        <Block className="h-7 w-1/3" />
                        <Lines rows={rows ?? 5} />
                        <div className="h-48 rounded-lg bg-white dark:bg-gray-900" />
                    </div>
                )}
            </div>
        </div>
    );
};
