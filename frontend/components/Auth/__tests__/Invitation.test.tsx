import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Invitation from '../Invitation';
import Login from '../../Login';
import Register from '../../Register';

jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        i18n: { language: 'en' },
        t: (key: string, fallback?: any, vars?: any) =>
            typeof fallback === 'string'
                ? fallback.replace(
                      /\{\{(\w+)\}\}/g,
                      (_m: string, name: string) => vars?.[name] ?? ''
                  )
                : key,
    }),
}));
jest.mock('../../Shared/ToastContext', () => ({
    useToast: () => ({ showErrorToast: jest.fn() }),
}));
jest.mock('../AuthPageShell', () => ({
    __esModule: true,
    default: ({ title, children }: any) => (
        <div>
            <h1>{title}</h1>
            {children}
        </div>
    ),
}));
jest.mock('../../../utils/csrfService', () => ({
    clearCsrfToken: jest.fn(),
    fetchWithCsrf: (url: string, options: any) => global.fetch(url, options),
}));

const server = ({
    signUps = false,
    password = true,
    sso = true,
    invitation = { email: 'sam@example.com' } as { email: string } | null,
    invite = 404,
} = {}) => {
    const answer = (body: unknown, status = 200) =>
        Promise.resolve({
            ok: status < 400,
            status,
            json: () => Promise.resolve(body),
        });
    global.fetch = jest.fn((url: string) => {
        const path = String(url);
        if (path.includes('oidc/providers'))
            return answer({
                providers: sso
                    ? [
                          {
                              slug: 'manatee-id',
                              name: 'Manatee ID',
                              sign_up: signUps,
                          },
                      ]
                    : [],
            });
        if (path.includes('password-auth-status'))
            return answer({ enabled: password });
        if (path.includes('registration-status'))
            return answer({ enabled: signUps });
        if (path.includes('invitation/peek'))
            return invitation ? answer(invitation) : answer({}, 404);
        if (path.includes('oidc/invite')) return answer({}, invite);
        return answer({});
    }) as unknown as typeof fetch;
};

const show = (at: string) =>
    render(
        <MemoryRouter initialEntries={[at]}>
            <Routes>
                <Route path="/invite" element={<Invitation />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/reset-password" element={<p>set password</p>} />
            </Routes>
        </MemoryRouter>
    );

describe('Invitation', () => {
    it('leads with Manatee ID and offers a password second', async () => {
        server();
        show('/invite?token=abc');

        expect(
            await screen.findByText('Continue with Manatee ID')
        ).toBeInTheDocument();
        expect(screen.getByTestId('invitation-email')).toHaveTextContent(
            'sam@example.com'
        );
        expect(screen.getByTestId('invitation-use-password')).toHaveAttribute(
            'href',
            '/reset-password?token=abc'
        );
    });

    it('offers no password where passwords are off', async () => {
        server({ password: false });
        show('/invite?token=abc');

        await screen.findByText('Continue with Manatee ID');
        expect(screen.queryByTestId('invitation-use-password')).toBeNull();
    });

    it('goes straight to the password without single sign-on', async () => {
        server({ sso: false });
        show('/invite?token=abc');

        expect(await screen.findByText('set password')).toBeInTheDocument();
    });

    it('says when the invitation does not work', async () => {
        server({ invitation: null });
        show('/invite?token=abc');

        expect(
            await screen.findByTestId('invitation-invalid')
        ).toBeInTheDocument();
    });

    it('sends the token in the body and notices an invitation that ended', async () => {
        server();
        show('/invite?token=abc');
        fireEvent.click(await screen.findByText('Continue with Manatee ID'));

        await screen.findByTestId('invitation-invalid');
        const [url, options] = (global.fetch as jest.Mock).mock.calls.find(
            ([path]) => String(path).includes('oidc/invite')
        );
        expect(url).not.toContain('abc');
        expect(JSON.parse(options.body)).toEqual({ token: 'abc' });
    });
});

describe('New accounts on the sign-in pages', () => {
    it('says an invitation is needed while sign-ups are off', async () => {
        server();
        show('/login');

        expect(
            await screen.findByTestId('login-invitation-only')
        ).toBeInTheDocument();
        expect(screen.queryByText('Sign Up')).toBeNull();
    });

    it('offers sign-up with Manatee ID when passwords are off', async () => {
        server({ signUps: true, password: false });
        show('/login');

        fireEvent.click(await screen.findByText('Sign Up'));
        expect(
            await screen.findByText('Sign Up with Manatee ID')
        ).toBeInTheDocument();
        await waitFor(() =>
            expect(screen.queryByTestId('register-use-email')).toBeNull()
        );
        expect(screen.queryByTestId('register-email')).toBeNull();
    });

    it('explains the invitation on the sign-up page', async () => {
        server();
        show('/register');

        expect(
            await screen.findByText('You Need an Invitation')
        ).toBeInTheDocument();
    });
});
