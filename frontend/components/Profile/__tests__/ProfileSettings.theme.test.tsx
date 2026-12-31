import React from 'react';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import ProfileSettings from '../ProfileSettings';
import { ToastProvider } from '../../Shared/ToastContext';

const mockI18n = {
    language: 'en',
    on: jest.fn(),
    off: jest.fn(),
    changeLanguage: jest.fn(),
};
const mockT = (key: string, fallback?: unknown) =>
    typeof fallback === 'string' ? fallback : key;
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: mockT, i18n: mockI18n }),
    initReactI18next: { type: '3rdParty', init: () => {} },
}));
jest.mock('../../../i18n', () => ({
    __esModule: true,
    default: { language: 'en' },
}));
jest.mock('../../../utils/csrfService', () => ({
    getCsrfToken: () => Promise.resolve('token'),
}));
jest.mock('../../../utils/featureFlags', () => ({
    getFeatureFlags: () => Promise.resolve({}),
}));

// What the server holds for someone who only ever used the sidebar toggle.
const staleProfile = {
    uid: 'u1',
    email: 'user@example.com',
    name: 'Ada',
    appearance: 'light',
    language: 'en',
    timezone: 'UTC',
    first_day_of_week: 1,
    features: {},
    ui_settings: { appearance: { theme: 'light' } },
};

const json = (body: unknown) =>
    Promise.resolve({ ok: true, json: () => Promise.resolve(body) });

const calls: { url: string; method: string; body: any }[] = [];

beforeEach(() => {
    calls.length = 0;
    localStorage.clear();
    global.fetch = jest.fn((url: string, init?: RequestInit) => {
        const method = init?.method ?? 'GET';
        const body = init?.body ? JSON.parse(init.body as string) : undefined;
        calls.push({ url, method, body });
        if (url.endsWith('profile/ui-settings')) {
            return json({ success: true, ui_settings: body });
        }
        if (url.endsWith('profile') && method === 'PATCH') {
            return json({ ...staleProfile, ...body });
        }
        return json(staleProfile);
    }) as unknown as typeof fetch;
});

const setAppearance = jest.fn();
beforeEach(() => setAppearance.mockClear());

const page = (isDarkMode: boolean, section: string) => (
    <MemoryRouter initialEntries={[`/profile?section=${section}`]}>
        <ToastProvider>
            <ProfileSettings
                currentUser={{ uid: 'u1', email: 'user@example.com' }}
                isDarkMode={isDarkMode}
                setAppearance={setAppearance}
            />
        </ToastProvider>
    </MemoryRouter>
);

const save = async () => {
    fireEvent.click(
        await screen.findByRole('button', { name: /save changes/i })
    );
    await waitFor(() => expect(setAppearance).toHaveBeenCalled());
};

const savedTheme = () =>
    calls.find((c) => c.url.endsWith('profile/ui-settings'))?.body.appearance
        .theme;

describe('ProfileSettings theme', () => {
    it.each(['general', 'features', 'sidebar', 'productivity'])(
        'stays dark when saving the %s tab over a stale light profile',
        async (section) => {
            localStorage.setItem('isDarkMode', 'true');
            render(page(true, section));

            await save();

            expect(setAppearance.mock.calls).toEqual([['dark']]);
            expect(savedTheme()).toBe('dark');
        }
    );

    it('keeps following the system when saving another setting', async () => {
        render(page(true, 'general'));

        await save();

        expect(setAppearance.mock.calls).toEqual([['system']]);
        expect(savedTheme()).toBe('system');
    });

    it('keeps a theme toggled in the sidebar while the page is open', async () => {
        localStorage.setItem('isDarkMode', 'false');
        const { rerender } = render(page(false, 'general'));
        await screen.findByRole('button', { name: /save changes/i });

        await act(async () => {
            localStorage.setItem('isDarkMode', 'true');
            rerender(page(true, 'general'));
        });
        await save();

        expect(setAppearance.mock.calls).toEqual([['dark']]);
    });

    it('applies a theme picked in the Appearance tab', async () => {
        localStorage.setItem('isDarkMode', 'true');
        render(page(true, 'appearance'));

        fireEvent.click(
            await screen.findByRole('button', { name: 'Light Mode' })
        );
        await save();

        expect(setAppearance.mock.calls).toEqual([['light']]);
        expect(savedTheme()).toBe('light');
    });
});
