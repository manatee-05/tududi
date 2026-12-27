import React, { useId } from 'react';

interface TodaySectionProps {
    title: string;
    count?: number;
    // Marks a list that needs a look, such as Overdue.
    alert?: boolean;
    action?: React.ReactNode;
    testId?: string;
    children: React.ReactNode;
}

const TodaySection: React.FC<TodaySectionProps> = ({
    title,
    count,
    alert = false,
    action,
    testId,
    children,
}) => {
    const id = useId();
    return (
        <section
            aria-labelledby={id}
            className="flex flex-col gap-3"
            data-testid={testId}
        >
            <div className="flex items-baseline justify-between gap-3">
                <h2
                    id={id}
                    className="flex items-baseline gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
                >
                    {title}
                    {count !== undefined && (
                        <span
                            className={`font-sans text-sm font-medium tabular-nums ${
                                alert
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-gray-500 dark:text-gray-400'
                            }`}
                        >
                            {count}
                        </span>
                    )}
                </h2>
                {action}
            </div>
            {children}
        </section>
    );
};

export default TodaySection;
