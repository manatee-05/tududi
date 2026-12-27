import React, { useEffect } from 'react';
import { Skeleton } from '../Shared/Skeleton';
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
        <AuthPageShell title={t('auth.oidc.completing_signin', 'Signing in…')}>
            <Skeleton kind="lines" />
        </AuthPageShell>
    );
};

export default OIDCCallback;
