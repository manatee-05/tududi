import React from 'react';
import { useTranslation } from 'react-i18next';
import LegalLinks from './LegalLinks';

export const AUTH_FOOTER_LINK =
    'rounded underline underline-offset-2 hover:text-gray-900 dark:hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';

// Credit to the project this app is built on, and the operator's policies.
const AuthFooter: React.FC = () => {
    const { t } = useTranslation();

    return (
        <footer className="relative flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pb-6 text-center text-[13px] text-gray-600 dark:text-gray-300">
            <p data-testid="upstream-credit">
                {t('auth.creditBefore', 'Built on')}{' '}
                <a
                    href="https://github.com/chrisvel/tududi"
                    target="_blank"
                    rel="noopener noreferrer"
                    className={AUTH_FOOTER_LINK}
                >
                    tududi
                </a>{' '}
                {t(
                    'auth.creditAfter',
                    'by Chris Veleris and the Tududi Developers. MIT License.'
                )}
            </p>
            <LegalLinks linkClass={AUTH_FOOTER_LINK} />
        </footer>
    );
};

export default AuthFooter;
