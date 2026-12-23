import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getApiPath } from '../../config/paths';

interface Legal {
    privacy_url: string | null;
    terms_url: string | null;
}

// Links to the operator's policies (TUDUDI_PRIVACY_URL, TUDUDI_TERMS_URL).
// Nothing is drawn for an address that isn't set.
const LegalLinks: React.FC<{ linkClass?: string }> = ({ linkClass }) => {
    const { t } = useTranslation();
    const [legal, setLegal] = useState<Legal | null>(null);

    useEffect(() => {
        fetch(getApiPath('config'), { credentials: 'include' })
            .then((response) => (response.ok ? response.json() : null))
            .then((data) => setLegal(data?.legal ?? null))
            .catch(() => {});
    }, []);

    if (!legal?.privacy_url && !legal?.terms_url) return null;

    return (
        <div
            className="flex flex-wrap justify-center gap-x-6 gap-y-2"
            data-testid="legal-links"
        >
            {legal.privacy_url && (
                <a href={legal.privacy_url} className={linkClass}>
                    {t('auth.privacy_policy', 'Privacy Policy')}
                </a>
            )}
            {legal.terms_url && (
                <a href={legal.terms_url} className={linkClass}>
                    {t('auth.terms_of_service', 'Terms of Service')}
                </a>
            )}
        </div>
    );
};

export default LegalLinks;
