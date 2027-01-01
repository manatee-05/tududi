import React from 'react';
import { useTranslation } from 'react-i18next';
import { AUTH_PRIMARY, AUTH_SECONDARY } from './AuthField';

export interface OIDCProvider {
    slug: string;
    name: string;
    // Whether signing in with it opens an account for someone new.
    sign_up?: boolean;
}

interface OIDCProviderButtonsProps {
    providers: OIDCProvider[];
    mode?: 'signIn' | 'signUp' | 'continue';
    // Instead of the plain sign-in, for a page that starts it another way.
    onSelect?: (slug: string) => void;
    disabled?: boolean;
}

// Google's sign-in branding asks for its own four-colour mark on the button.
const GoogleMark: React.FC = () => (
    <svg
        width="18"
        height="18"
        viewBox="0 0 48 48"
        aria-hidden="true"
        data-testid="oidc-google-mark"
    >
        <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
    </svg>
);

// Manatee ID (this fork's Authentik sign-in) mark, from Manatee Labs: the dark
// mark on light backgrounds, the light mark in dark mode and on the blue button.
const MANATEE_M =
    'M0 0 L18 0 L49 58 L78 4 L78 44 L49 98 L18 42 L18 100 L0 100Z';
const MANATEE_L = 'M82 0 L100 0 L100 82 L140 82 L140 100 L82 100Z';

const ManateeMark: React.FC<{ onBlue: boolean }> = ({ onBlue }) => (
    <span className="inline-flex" data-testid="oidc-manatee-mark">
        <svg
            width="25"
            height="18"
            viewBox="0 0 140 100"
            aria-hidden="true"
            className={onBlue ? 'hidden' : 'dark:hidden'}
        >
            <path fill="#1a1c21" d={MANATEE_M} />
            <path fill="#147091" d={MANATEE_L} />
        </svg>
        <svg
            width="25"
            height="18"
            viewBox="0 0 140 100"
            aria-hidden="true"
            className={onBlue ? 'block' : 'hidden dark:block'}
        >
            <path fill="#f2f3f5" d={MANATEE_M} />
            <path fill={onBlue ? '#8fd6f2' : '#3fa9cf'} d={MANATEE_L} />
        </svg>
    </span>
);

const isManateeId = (provider: OIDCProvider) =>
    provider.slug === 'manatee-id' ||
    provider.name.trim().toLowerCase() === 'manatee id';

const OIDCProviderButtons: React.FC<OIDCProviderButtonsProps> = ({
    providers,
    mode = 'signIn',
    onSelect,
    disabled = false,
}) => {
    const { t } = useTranslation();

    const label = (provider: string) => {
        if (mode === 'signUp')
            return t('auth.sign_up_with', 'Sign Up with {{provider}}', {
                provider,
            });
        if (mode === 'continue')
            return t('auth.continue_with', 'Continue with {{provider}}', {
                provider,
            });
        return t('auth.sign_in_with', 'Sign in with {{provider}}', {
            provider,
        });
    };

    const handleProviderClick = (slug: string) => {
        if (onSelect) {
            onSelect(slug);
            return;
        }
        window.location.href = `/api/oidc/auth/${slug}`;
    };

    if (providers.length === 0) {
        return null;
    }

    return (
        <div className="space-y-3">
            {providers.map((provider, index) => (
                <button
                    key={provider.slug}
                    onClick={() => handleProviderClick(provider.slug)}
                    className={
                        index === 0 && provider.slug !== 'google'
                            ? AUTH_PRIMARY
                            : AUTH_SECONDARY
                    }
                    type="button"
                    disabled={disabled}
                    data-testid={`oidc-${provider.slug}`}
                >
                    {provider.slug === 'google' && <GoogleMark />}
                    {isManateeId(provider) && (
                        <ManateeMark onBlue={index === 0} />
                    )}
                    <span>{label(provider.name)}</span>
                </button>
            ))}
        </div>
    );
};

export default OIDCProviderButtons;
