import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import PhoneBar from '../PhoneBar';
import { useStore } from '../../store/useStore';
import { closeCapture } from '../../utils/captureUi';

const mockNavigate = jest.fn();
let mockPathname = '/today';

jest.mock('react-router-dom', () => ({
    useNavigate: () => mockNavigate,
    useLocation: () => ({ pathname: mockPathname, search: '' }),
}));

jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, fallback?: any) =>
            typeof fallback === 'string' ? fallback : key,
    }),
}));

const setCalendar = (calendarEnabled: boolean) =>
    act(() => {
        useStore.setState((state: any) => ({
            userSettingsStore: { ...state.userSettingsStore, calendarEnabled },
        }));
    });

const currentTab = () =>
    document.querySelector('[aria-current="page"]')?.closest('button')
        ?.textContent;

describe('PhoneBar', () => {
    beforeEach(() => {
        mockNavigate.mockClear();
        mockPathname = '/today';
        setCalendar(true);
        act(() => closeCapture());
    });

    it.each([
        ['/today', 'Today'],
        ['/calendar', 'Calendar'],
        ['/projects', 'Browse'],
        ['/profile', 'Account'],
    ])('on %s marks %s', (path, label) => {
        mockPathname = path;
        render(<PhoneBar />);
        expect(currentTab()).toBe(label);
    });

    it('shows Upcoming when the calendar is off', () => {
        setCalendar(false);
        render(<PhoneBar />);
        fireEvent.click(screen.getByText('Upcoming'));
        expect(mockNavigate).toHaveBeenCalledWith('/upcoming', {
            state: { title: 'Upcoming' },
        });
        expect(screen.queryByText('Calendar')).toBeNull();
    });

    it('scrolls the page to the top when its own tab is tapped', () => {
        const page = document.createElement('div');
        page.setAttribute('data-page-scroll', '');
        page.scrollTo = jest.fn();
        document.body.appendChild(page);
        render(<PhoneBar />);

        fireEvent.click(screen.getByText('Today'));

        expect(page.scrollTo).toHaveBeenCalled();
        expect(mockNavigate).not.toHaveBeenCalled();
        page.remove();
    });

    it('opens the Add sheet and gets out of its way', () => {
        render(<PhoneBar />);
        fireEvent.click(screen.getByRole('button', { name: 'Add' }));
        expect(screen.queryByTestId('phone-bar')).toBeNull();
        act(() => closeCapture());
        expect(screen.getByTestId('phone-bar')).toBeInTheDocument();
    });
});
