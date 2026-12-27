import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AdminLayout from '../AdminLayout';

let hosted = false;

jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (_key: string, fallback: string) => fallback,
    }),
}));
jest.mock('../../../hooks/useHostedMode', () => ({
    useHostedMode: () => hosted,
}));
jest.mock('../../Billing/UpgradeModal', () => ({
    __esModule: true,
    default: () => null,
}));

const onSignOut = jest.fn();

const renderShell = (user: Record<string, unknown>) =>
    render(
        <MemoryRouter initialEntries={['/admin/users']}>
            <Routes>
                <Route
                    element={
                        <AdminLayout
                            currentUser={user as any}
                            onSignOut={onSignOut}
                        />
                    }
                >
                    <Route path="/admin/users" element={<p>Users page</p>} />
                </Route>
            </Routes>
        </MemoryRouter>
    );

const links = () =>
    Array.from(screen.getByRole('navigation').querySelectorAll('a')).map((a) =>
        a.getAttribute('href')
    );

describe('AdminLayout', () => {
    beforeEach(() => {
        hosted = false;
        onSignOut.mockReset();
    });

    it('shows the page in a frame with a way back to the app', () => {
        renderShell({ email: 'a@example.com', is_admin: true });

        expect(screen.getByText('Users page')).toBeInTheDocument();
        expect(screen.getByTestId('admin-back-to-app')).toHaveAttribute(
            'href',
            '/today'
        );
        expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute(
            'aria-current',
            'page'
        );
        fireEvent.click(screen.getByTestId('admin-sign-out'));
        expect(onSignOut).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
        expect(onSignOut).toHaveBeenCalled();
    });

    it('leaves the business pages out on a self-hosted server', () => {
        renderShell({ email: 'a@example.com', is_admin: true });

        expect(links()).toEqual([
            '/admin',
            '/admin/users',
            '/admin/groups',
            '/admin/roles',
            '/admin/sign-in',
            '/admin/activity',
            '/admin/system',
            '/admin/email',
            '/admin/feedback',
            '/admin/blog',
        ]);
    });

    it('adds them on a hosted server', () => {
        hosted = true;
        renderShell({ email: 'a@example.com', is_admin: true });

        expect(links()).toEqual(
            expect.arrayContaining([
                '/admin/usage',
                '/admin/billing',
                '/admin/ai-usage',
                '/admin/waitlist',
            ])
        );
    });

    it('offers an admin of a customer account only the people pages', () => {
        hosted = true;
        renderShell({ email: 'a@example.com', role: 'account_admin' });

        expect(links()).toEqual([
            '/admin/users',
            '/admin/groups',
            '/admin/roles',
        ]);
    });
});
