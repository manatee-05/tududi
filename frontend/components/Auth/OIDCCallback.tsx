import React, { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import AuthPageShell from './AuthPageShell';

const OIDCCallback: React.FC = () => {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const [searchParams] = useSearchParams();
    useEffect(() => {
        const error = searchParams.get('error');
        if (error) {
            setTimeout(() => {
                navigate(`/login?error=${encodeURIComponent(error)}`);
            }, 2000);
        }
    }, [searchParams, navigate]);

    return (
        <AuthPageShell
            title={t('auth.oidc.completing_signin', 'Signing in...')}
        >
            <div
                className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-blue-600 dark:border-gray-700 dark:border-t-blue-400"
                role="status"
                aria-label={t('auth.oidc.completing_signin', 'Signing in...')}
            />
        </AuthPageShell>
    );
};

export default OIDCCallback;
