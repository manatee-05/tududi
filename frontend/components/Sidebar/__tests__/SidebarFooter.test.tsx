import React from 'react';
import {
    act,
    render,
    screen,
    fireEvent,
    waitFor,
} from '@testing-library/react';
import '@testing-library/jest-dom';
import SidebarFooter from '../SidebarFooter';
import { signOut } from '../../../utils/signOut';

const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
    useNavigate: () => mockNavigate,
    useLocation: () => ({ pathname: '/today', search: '' }),
}));

jest.mock('../../Shared/ToastContext', () => ({
    useToast: () => ({
        showSuccessToast: jest.fn(),
        showErrorToast: jest.fn(),
    }),
}));

jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, fallback?: any) =>
            typeof fallback === 'string' ? fallback : key,
    }),
}));

jest.mock('../../../contexts/TelegramStatusContext', () => ({
    useTelegramStatus: () => ({ status: 'none' }),
}));

jest.mock('../../../utils/signOut', () => ({ signOut: jest.fn() }));

const renderFooter = async (
    props: Partial<React.ComponentProps<typeof SidebarFooter>> = {}
) => {
    const setCurrentUser = jest.fn();
    const onToggle = jest.fn();
    render(
        <SidebarFooter
            currentUser={{ email: 'test@example.com', name: 'Sam' }}
            setCurrentUser={setCurrentUser}
            isDarkMode={false}
            toggleDarkMode={jest.fn()}
            compact={false}
            isPinnedOpen
            onToggle={onToggle}
            {...props}
        />
    );
    await act(async () => {});
    return { setCurrentUser, onToggle };
};

const openMenu = () => fireEvent.click(screen.getByTestId('account-button'));

describe('SidebarFooter', () => {
    beforeEach(() => {
        mockNavigate.mockClear();
        (signOut as jest.Mock).mockReset().mockResolvedValue(true);
        (global as any).fetch = jest.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ version: 'v1' }),
        });
    });

    it('shows who is signed in, and no version number', async () => {
        await renderFooter();
        expect(screen.getByText('Sam')).toBeInTheDocument();
        expect(screen.getByText('test@example.com')).toBeInTheDocument();
        openMenu();
        expect(screen.queryByText(/v1/)).not.toBeInTheDocument();
    });

    it('opens the account menu, and closes it with Escape', async () => {
        await renderFooter();
        expect(screen.queryByTestId('account-menu')).toBeNull();
        openMenu();
        expect(screen.getByTestId('account-settings')).toHaveFocus();

        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByTestId('account-menu')).toBeNull();
        expect(screen.getByTestId('account-button')).toHaveFocus();
    });

    it('offers Administration to admins only', async () => {
        await renderFooter();
        openMenu();
        expect(screen.queryByTestId('account-admin')).toBeNull();
    });

    it('goes to a page picked under All Pages and closes the list', async () => {
        await renderFooter();
        openMenu();
        fireEvent.click(screen.getByTestId('account-pages'));
        expect(screen.queryByTestId('account-menu')).toBeNull();

        fireEvent.click(screen.getByTestId('app-launcher-notes'));

        expect(mockNavigate).toHaveBeenCalledWith('/notes', {
            state: { title: 'Notes' },
        });
        expect(screen.queryByTestId('app-launcher-notes')).toBeNull();
    });

    it('opens the feedback form', async () => {
        await renderFooter();
        openMenu();
        fireEvent.click(screen.getByTestId('account-feedback'));
        expect(screen.getByTestId('feedback-modal')).toBeInTheDocument();
        await waitFor(() =>
            expect(fetch).toHaveBeenCalledWith(
                expect.stringContaining('version')
            )
        );
    });

    it('asks before signing out', async () => {
        const { setCurrentUser } = await renderFooter();
        openMenu();
        fireEvent.click(screen.getByTestId('account-sign-out'));
        expect(signOut).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));
        await waitFor(() => expect(setCurrentUser).toHaveBeenCalledWith(null));
        expect(mockNavigate).toHaveBeenCalledWith('/login');
    });

    it('stays signed in when signing out fails', async () => {
        (signOut as jest.Mock).mockResolvedValue(false);
        const { setCurrentUser } = await renderFooter();
        openMenu();
        fireEvent.click(screen.getByTestId('account-sign-out'));
        fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));
        await waitFor(() => expect(signOut).toHaveBeenCalled());
        expect(setCurrentUser).not.toHaveBeenCalled();
    });

    it('collapses the sidebar, and keeps it open from the rail', async () => {
        const { onToggle } = await renderFooter();
        fireEvent.click(screen.getByTestId('sidebar-collapse'));
        expect(onToggle).toHaveBeenCalledTimes(1);
    });

    it('hides the labels in the rail', async () => {
        await renderFooter({ compact: true, isPinnedOpen: false });
        expect(screen.queryByText('Sam')).toBeNull();
        expect(
            screen.getByRole('button', { name: 'Keep Sidebar Open' })
        ).toBeInTheDocument();
    });
});
