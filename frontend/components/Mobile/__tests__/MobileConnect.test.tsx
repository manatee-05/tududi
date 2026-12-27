import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MobileConnect from '../MobileConnect';
import * as oauthService from '../../../utils/oauthService';
import * as mobileService from '../../../utils/mobileService';

jest.mock('react-i18next', () => {
    const t = (key: string, fallback?: any) =>
        typeof fallback === 'string' ? fallback : key;
    const value = { t };
    return { useTranslation: () => value };
});

jest.mock('../../../utils/oauthService', () => ({
    rememberConsentPage: jest.fn(),
    clearConsentPage: jest.fn(),
    followRedirect: jest.fn(),
}));

jest.mock('../../../utils/mobileService', () => ({
    ANDROID_REDIRECT_URI: 'tududi://auth',
    createMobilePairing: jest.fn(),
    startProviderSignIn: jest.fn(),
}));

const oauth = oauthService as jest.Mocked<typeof oauthService>;
const mobile = mobileService as jest.Mocked<typeof mobileService>;

const CHALLENGE = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
const validUrl = `/mobile/connect?redirect_uri=${encodeURIComponent(
    'tududi://auth'
)}&state=xyz&code_challenge=${CHALLENGE}&code_challenge_method=S256`;

const renderPage = (url: string, isSignedIn = true) =>
    render(
        <MemoryRouter initialEntries={[url]}>
            <Routes>
                <Route
                    path="/mobile/connect"
                    element={
                        <MobileConnect
                            isSignedIn={isSignedIn}
                            isDarkMode={false}
                        />
                    }
                />
                <Route path="/login" element={<div>Login page</div>} />
            </Routes>
        </MemoryRouter>
    );

describe('MobileConnect', () => {
    beforeEach(() => jest.clearAllMocks());

    it('sends a signed-out visitor to sign in and remembers the page', () => {
        renderPage(validUrl, false);
        expect(screen.getByText('Login page')).toBeInTheDocument();
        expect(oauth.rememberConsentPage).toHaveBeenCalledWith(validUrl);
    });

    it('goes straight to the named SSO provider when signed out', () => {
        renderPage(`${validUrl}&provider=manatee-id`, false);
        expect(oauth.rememberConsentPage).toHaveBeenCalledWith(
            `${validUrl}&provider=manatee-id`
        );
        expect(mobile.startProviderSignIn).toHaveBeenCalledWith('manatee-id');
        expect(screen.queryByText('Login page')).not.toBeInTheDocument();
    });

    it('ignores a provider name that is not a slug', () => {
        renderPage(`${validUrl}&provider=${encodeURIComponent('../x')}`, false);
        expect(mobile.startProviderSignIn).not.toHaveBeenCalled();
        expect(screen.getByText('Login page')).toBeInTheDocument();
    });

    it('refuses any redirect other than the app', () => {
        renderPage(
            validUrl.replace(
                encodeURIComponent('tududi://auth'),
                encodeURIComponent('https://evil.example')
            )
        );
        expect(screen.getByRole('alert')).toHaveTextContent(
            'This link is not valid'
        );
        expect(screen.queryByText('Connect App')).not.toBeInTheDocument();
    });

    it('hands a code bound to the challenge back to the app', async () => {
        mobile.createMobilePairing.mockResolvedValue({
            code: 'the-code',
            expires_at: new Date().toISOString(),
        });
        renderPage(validUrl);

        fireEvent.click(screen.getByText('Connect App'));

        await waitFor(() =>
            expect(oauth.followRedirect).toHaveBeenCalledWith(
                'tududi://auth?code=the-code&state=xyz'
            )
        );
        expect(mobile.createMobilePairing).toHaveBeenCalledWith({
            code_challenge: CHALLENGE,
        });
    });

    it('tells the app when the person cancels', () => {
        renderPage(validUrl);
        fireEvent.click(screen.getByText('Cancel'));
        expect(oauth.followRedirect).toHaveBeenCalledWith(
            'tududi://auth?error=access_denied&state=xyz'
        );
        expect(mobile.createMobilePairing).not.toHaveBeenCalled();
    });
});
