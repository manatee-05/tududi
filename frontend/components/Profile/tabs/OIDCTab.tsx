import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { LinkIcon } from '@heroicons/react/24/outline';
import ConnectedAccounts from './ConnectedAccounts';

interface OIDCTabProps {
    isActive: boolean;
    hasPassword: boolean;
    isAdmin: boolean;
}

const OIDCTab: React.FC<OIDCTabProps> = ({
    isActive,
    hasPassword,
    isAdmin,
}) => {
    const { t } = useTranslation();

    if (!isActive) return null;

    return (
        <div>
            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-6 flex items-center">
                <LinkIcon className="w-6 h-6 mr-3 text-green-500" />
                {t('profile.tabs.oidc', 'OIDC/SSO')}
            </h3>

            {isAdmin && (
                <p className="mb-6 text-sm text-gray-600 dark:text-gray-400">
                    {t(
                        'adminArea.sso.moved',
                        'Sign-in providers for the whole server are set up in the admin area.'
                    )}{' '}
                    <Link
                        to="/admin/sign-in"
                        className="font-medium text-blue-700 hover:underline dark:text-blue-400"
                    >
                        {t('adminArea.attention.openSignIn', 'Open Sign-In')}
                    </Link>
                </p>
            )}

            <ConnectedAccounts hasPassword={hasPassword} />
        </div>
    );
};

export default OIDCTab;
