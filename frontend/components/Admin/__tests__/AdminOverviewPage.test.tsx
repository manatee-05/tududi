import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import AdminOverviewPage from '../AdminOverviewPage';
import { fetchActivity, fetchSystemStatus } from '../../../utils/adminService';

jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (_key: string, fallback: string, vars: Record<string, any> = {}) =>
            fallback.replace(/{{(\w+)}}/g, (_m, name) => String(vars[name])),
    }),
}));
jest.mock('../../../utils/adminService');

const system = {
    version: 'v1',
    uptime_seconds: 60,
    email: { enabled: false },
    sign_in: { password_enabled: true, sso_providers: ['Authentik'] },
};

const renderWith = (attention: unknown[]) => {
    (fetchSystemStatus as jest.Mock).mockResolvedValue({ system, attention });
    (fetchActivity as jest.Mock).mockResolvedValue({ events: [] });
    render(
        <MemoryRouter>
            <AdminOverviewPage />
        </MemoryRouter>
    );
};

describe('AdminOverviewPage', () => {
    it('links each problem to the page that fixes it', async () => {
        renderWith([
            { key: 'invites_pending', severity: 'info', count: 3 },
            { key: 'a_newer_kind', severity: 'info' },
        ]);

        expect(
            await screen.findByTestId('attention-invites_pending')
        ).toHaveTextContent('3 invited people have not signed in');
        expect(
            screen.getByRole('link', { name: 'See Invitations' })
        ).toHaveAttribute('href', '/admin/users?show=invited');
        expect(screen.queryByTestId('attention-a_newer_kind')).toBeNull();
        expect(screen.getByText('Password, Authentik')).toBeVisible();
    });

    it('says when there is nothing to do', async () => {
        renderWith([]);

        expect(
            await screen.findByTestId('admin-attention-empty')
        ).toBeVisible();
    });
});
