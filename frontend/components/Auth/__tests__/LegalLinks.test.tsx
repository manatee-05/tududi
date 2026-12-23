import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import LegalLinks from '../LegalLinks';

jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, fallback?: string) => fallback ?? key,
    }),
}));

const answer = (legal: unknown) => {
    global.fetch = jest.fn(() =>
        Promise.resolve({ ok: true, json: () => Promise.resolve({ legal }) })
    ) as unknown as typeof fetch;
};

describe('LegalLinks', () => {
    it('links the policies the server names', async () => {
        answer({
            privacy_url: 'https://example.com/privacy',
            terms_url: 'https://example.com/terms',
        });
        render(<LegalLinks />);
        expect(
            await screen.findByRole('link', { name: 'Privacy Policy' })
        ).toHaveAttribute('href', 'https://example.com/privacy');
        expect(
            screen.getByRole('link', { name: 'Terms of Service' })
        ).toHaveAttribute('href', 'https://example.com/terms');
    });

    it('shows no footer when neither address is set', async () => {
        answer({ privacy_url: null, terms_url: null });
        render(<LegalLinks />);
        await waitFor(() => expect(global.fetch).toHaveBeenCalled());
        expect(screen.queryByTestId('legal-links')).not.toBeInTheDocument();
    });
});
