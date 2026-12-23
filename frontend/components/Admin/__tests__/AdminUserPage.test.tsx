import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AdminUserPage from '../AdminUserPage';
import * as admin from '../../../utils/adminService';
import { getCurrentUser } from '../../../utils/userUtils';

jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (_key: string, fallback: string, vars: Record<string, any> = {}) =>
            fallback.replace(/{{(\w+)}}/g, (_m, name) => String(vars[name])),
    }),
}));
jest.mock('../../Shared/ToastContext', () => ({
    useToast: () => ({
        showSuccessToast: jest.fn(),
        showErrorToast: jest.fn(),
    }),
}));
jest.mock('../../../utils/userUtils', () => ({
    ...jest.requireActual('../../../utils/userUtils'),
    getCurrentUser: jest.fn(),
}));
jest.mock('../../../utils/adminService');
jest.mock('../useRoles', () => ({ useRoles: () => ({ defaults: null }) }));

const service = admin as jest.Mocked<typeof admin>;

const account = (over = {}) => ({
    id: 5,
    email: 'ben@example.com',
    name: 'Ben',
    created_at: '2026-01-05T10:00:00Z',
    email_verified: true,
    role: 'user' as const,
    has_password: true,
    ...over,
});

const access = {
    user_id: 5,
    suspended_at: null,
    has_password: true,
    last_sign_in_at: null,
    sessions: 2,
    api_keys: [
        {
            id: 11,
            name: 'Phone',
            token_prefix: 'tt_abc',
            created_at: '2026-01-05T10:00:00Z',
            last_used_at: null,
            expires_at: null,
        },
    ],
    apps: [],
    identities: [],
    recent: [],
};

const renderPage = () =>
    render(
        <MemoryRouter initialEntries={['/admin/users/5']}>
            <Routes>
                <Route path="/admin/users/:id" element={<AdminUserPage />} />
                <Route path="/admin/users" element={<p>All users</p>} />
            </Routes>
        </MemoryRouter>
    );

const confirmButton = () => screen.getByTestId('admin-confirm-action');

describe('AdminUserPage', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        (getCurrentUser as jest.Mock).mockReturnValue({
            email: 'boss@example.com',
            is_admin: true,
        });
        service.fetchAdminUsers.mockResolvedValue([account()]);
        service.fetchUserAccess.mockResolvedValue(access);
    });

    it('suspends an account after asking', async () => {
        service.suspendUser.mockResolvedValue(undefined as any);
        renderPage();

        fireEvent.click(await screen.findByTestId('user-suspend'));
        expect(service.suspendUser).not.toHaveBeenCalled();
        expect(screen.getByRole('alertdialog')).toHaveTextContent(
            'Suspend Ben?'
        );
        fireEvent.click(confirmButton());

        await waitFor(() =>
            expect(service.suspendUser).toHaveBeenCalledWith(5)
        );
    });

    it('reactivates a suspended account', async () => {
        service.fetchAdminUsers.mockResolvedValue([
            account({ suspended_at: '2026-02-01T10:00:00Z' }),
        ]);
        service.reactivateUser.mockResolvedValue(undefined as any);
        renderPage();

        fireEvent.click(await screen.findByTestId('user-reactivate'));

        await waitFor(() =>
            expect(service.reactivateUser).toHaveBeenCalledWith(5)
        );
        expect(screen.queryByTestId('user-suspend')).toBeNull();
    });

    it('signs the account out and revokes a key', async () => {
        service.signOutUser.mockResolvedValue(undefined as any);
        service.revokeUserKey.mockResolvedValue(undefined as any);
        renderPage();

        fireEvent.click(await screen.findByTestId('user-sign-out'));
        fireEvent.click(confirmButton());
        await waitFor(() =>
            expect(service.signOutUser).toHaveBeenCalledWith(5)
        );
        await waitFor(() =>
            expect(screen.queryByRole('alertdialog')).toBeNull()
        );

        fireEvent.click(screen.getByTestId('revoke-key-11'));
        fireEvent.click(confirmButton());
        await waitFor(() =>
            expect(service.revokeUserKey).toHaveBeenCalledWith(5, 11)
        );
    });

    it('deletes only once the warning is ticked', async () => {
        service.deleteAdminUser.mockResolvedValue(undefined as any);
        renderPage();

        fireEvent.click(await screen.findByTestId('user-delete'));
        fireEvent.click(confirmButton());
        expect(service.deleteAdminUser).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('checkbox'));
        fireEvent.click(confirmButton());
        expect(await screen.findByText('All users')).toBeInTheDocument();
        expect(service.deleteAdminUser).toHaveBeenCalledWith(5);
    });

    it('does not let admins suspend or delete themselves', async () => {
        (getCurrentUser as jest.Mock).mockReturnValue({
            email: 'ben@example.com',
            is_admin: true,
        });
        renderPage();

        await screen.findByTestId('user-keys');
        expect(screen.queryByTestId('user-suspend')).toBeNull();
        expect(screen.queryByTestId('user-delete')).toBeNull();
    });

    it('leaves sign-in details to the admin of the server', async () => {
        (getCurrentUser as jest.Mock).mockReturnValue({
            email: 'owner@example.com',
        });
        renderPage();

        await screen.findByTestId('user-delete');
        expect(service.fetchUserAccess).not.toHaveBeenCalled();
        expect(screen.queryByTestId('user-suspend')).toBeNull();
    });

    it('says when the account is gone', async () => {
        service.fetchAdminUsers.mockResolvedValue([]);
        renderPage();

        expect(await screen.findByText('Account Not Found')).toBeVisible();
    });
});
