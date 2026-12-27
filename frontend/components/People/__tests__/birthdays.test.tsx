import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import PersonModal from '../PersonModal';
import PeopleList from '../PeopleList';
import { useStore } from '../../../store/useStore';
import { fetchPeople } from '../../../utils/peopleService';
import {
    chooseGoogleContacts,
    fetchGoogleContacts,
    fetchGoogleContactsStatus,
    startGoogleLink,
} from '../../../utils/googleCalendarService';

jest.mock('../../../i18n', () => ({
    __esModule: true,
    default: { language: 'en' },
}));
jest.mock('react-i18next', () => {
    const value = {
        t: (key: string, fallback?: string, options?: any) =>
            (typeof fallback === 'string' ? fallback : key).replace(
                /\{\{(\w+)\}\}/g,
                (_m: string, name: string) => String(options?.[name])
            ),
    };
    return { useTranslation: () => value };
});
const showErrorToast = jest.fn();
jest.mock('../../Shared/ToastContext', () => ({
    useToast: () => ({ showSuccessToast: jest.fn(), showErrorToast }),
}));
jest.mock('../../../utils/peopleService', () => ({ fetchPeople: jest.fn() }));
jest.mock('../../../utils/membersService', () => ({ createMember: jest.fn() }));
jest.mock('../../../utils/googleCalendarService', () => ({
    chooseGoogleContacts: jest.fn(),
    fetchGoogleContacts: jest.fn(),
    fetchGoogleContactsStatus: jest.fn(),
    startGoogleLink: jest.fn(),
    stopGoogleContacts: jest.fn(),
}));

const sam = {
    uid: 'sam',
    name: 'Sam',
    kind: 'contact' as const,
    birthday: '1990-03-05',
    birthday_from_google: true,
};

describe('Birthday on the person form', () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    const renderForm = () =>
        render(
            <MemoryRouter>
                <PersonModal person={sam} onSave={onSave} onClose={jest.fn()} />
            </MemoryRouter>
        );
    const save = () => fireEvent.click(screen.getByText('Save Changes'));

    beforeEach(() => jest.clearAllMocks());

    it('leaves a birthday from Google alone when something else changes', async () => {
        renderForm();
        expect(screen.getByText(/Comes from Google/)).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText('Phone'), {
            target: { value: '555' },
        });
        save();

        await waitFor(() => expect(onSave).toHaveBeenCalled());
        expect(onSave.mock.calls[0][0]).not.toHaveProperty('birthday');
    });

    it('saves a birthday without the year', async () => {
        renderForm();
        fireEvent.change(screen.getByLabelText('Year of birth, optional'), {
            target: { value: '' },
        });
        save();

        await waitFor(() =>
            expect(onSave).toHaveBeenCalledWith(
                expect.objectContaining({ birthday: '--03-05' })
            )
        );
    });

    it('does not save half a birthday', () => {
        renderForm();
        fireEvent.change(screen.getByLabelText('Day'), {
            target: { value: '' },
        });
        save();

        expect(screen.getByText(/Enter a birthday/)).toBeInTheDocument();
        expect(onSave).not.toHaveBeenCalled();
    });
});

describe('Google birthdays on the People page', () => {
    const renderPage = async (status: unknown, path = '/people') => {
        (fetchGoogleContactsStatus as jest.Mock).mockResolvedValue(status);
        render(
            <MemoryRouter initialEntries={[path]}>
                <PeopleList />
            </MemoryRouter>
        );
        await screen.findByText('Sam');
    };

    beforeEach(() => {
        jest.clearAllMocks();
        (fetchPeople as jest.Mock).mockResolvedValue([sam]);
        useStore.getState().userSettingsStore.setCapabilities({
            create_people: true,
            invite_members: false,
            create_projects: true,
        });
    });

    afterEach(() =>
        useStore.getState().userSettingsStore.setCapabilities(null)
    );

    it('is not offered when the server has no Google client', async () => {
        await renderPage({ configured: false, linked: false, allowed: false });
        expect(screen.queryByText('Google Birthdays')).not.toBeInTheDocument();
    });

    it('explains the permission before going to Google', async () => {
        (startGoogleLink as jest.Mock).mockRejectedValue(new Error('No luck'));
        await renderPage({ configured: true, linked: true, allowed: false });
        fireEvent.click(await screen.findByText('Google Birthdays'));
        expect(fetchGoogleContacts).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText('Continue to Google'));

        expect(startGoogleLink).toHaveBeenCalledWith({ contacts: true });
        expect(await screen.findByRole('alert')).toHaveTextContent('No luck');
    });

    it('opens the list after linking and saves who was ticked', async () => {
        (fetchGoogleContacts as jest.Mock).mockResolvedValue([
            { id: 'a', name: 'Ana', birthday: '--05-01', selected: true },
            { id: 'b', name: 'Ben', birthday: '1980-06-02', selected: false },
        ]);
        (chooseGoogleContacts as jest.Mock).mockResolvedValue(undefined);
        await renderPage(
            { configured: true, linked: true, allowed: true },
            '/people?google=linked'
        );

        fireEvent.click(await screen.findByRole('checkbox', { name: /Ben/ }));
        fireEvent.click(screen.getByRole('checkbox', { name: /Ana/ }));
        fireEvent.click(screen.getByText('Save Changes'));

        await waitFor(() =>
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        );
        expect(chooseGoogleContacts).toHaveBeenCalledWith(['b']);
    });

    it('says why Google did not link', async () => {
        await renderPage(
            { configured: true, linked: true, allowed: false },
            '/people?google=other_account'
        );
        expect(showErrorToast).toHaveBeenCalledWith(
            expect.stringContaining('same Google account')
        );
    });
});
