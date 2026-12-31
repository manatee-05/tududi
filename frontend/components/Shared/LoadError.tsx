import React from 'react';
import { useTranslation } from 'react-i18next';
import Notice, { NOTICE_ACTION } from './Notice';

interface LoadErrorProps {
    children: React.ReactNode;
    // Loads the page again when a component cannot load itself again.
    onRetry?: () => void;
    className?: string;
}

// In place of content that could not be loaded, with the way to try again.
const LoadError: React.FC<LoadErrorProps> = ({
    children,
    onRetry = () => window.location.reload(),
    className,
}) => {
    const { t } = useTranslation();
    return (
        <Notice
            severity="error"
            className={className}
            data-testid="load-error"
            action={
                <button
                    type="button"
                    onClick={onRetry}
                    className={NOTICE_ACTION}
                >
                    {t('common.tryAgain', 'Try Again')}
                </button>
            }
        >
            {children}
        </Notice>
    );
};

export default LoadError;
