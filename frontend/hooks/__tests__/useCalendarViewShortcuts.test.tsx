import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useCalendarViewShortcuts } from '../useCalendarViewShortcuts';
import { fetchProfile } from '../../utils/profileService';

jest.mock('../../utils/profileService', () => ({ fetchProfile: jest.fn() }));

const onView = jest.fn();

const Page: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
    useCalendarViewShortcuts(onView);
    return <>{children}</>;
};

const open = async (children?: React.ReactNode, profile: unknown = {}) => {
    (fetchProfile as jest.Mock).mockResolvedValue(profile);
    const view = render(<Page>{children}</Page>);
    await act(async () => undefined);
    return view;
};

const press = (key: string, options = {}, target: Element = document.body) =>
    fireEvent.keyDown(target, { key, ...options });

beforeEach(() => jest.clearAllMocks());

describe('useCalendarViewShortcuts', () => {
    it('switches views with M, W and D, also with caps lock on', async () => {
        await open();
        ['m', 'w', 'd', 'M', 'a'].forEach((key) => press(key));
        expect(onView.mock.calls).toEqual([
            ['month'],
            ['week'],
            ['day'],
            ['month'],
        ]);
    });

    it.each(['ctrlKey', 'metaKey', 'altKey', 'shiftKey', 'repeat'])(
        'ignores a key pressed with %s',
        async (option) => {
            await open();
            press('d', { [option]: true });
            expect(onView).not.toHaveBeenCalled();
        }
    );

    it('ignores keys typed in a field or a select', async () => {
        await open(
            <>
                <input data-testid="field" />
                <textarea data-testid="field" />
                <select data-testid="field" />
            </>
        );
        screen
            .getAllByTestId('field')
            .forEach((field) => press('w', {}, field));
        expect(onView).not.toHaveBeenCalled();
    });

    it('waits while a dialog or menu is open, not for a hidden one', async () => {
        const { rerender } = await open(<div role="dialog" />);
        press('w');
        rerender(
            <Page>
                <div role="menu" />
            </Page>
        );
        press('w');
        expect(onView).not.toHaveBeenCalled();

        rerender(
            <Page>
                <div role="dialog" hidden />
            </Page>
        );
        press('w');
        expect(onView).toHaveBeenCalledWith('week');
    });

    it('is off when shortcuts are turned off', async () => {
        await open(null, {
            keyboard_shortcuts: { enabled: false, shortcuts: [] },
        });
        press('w');
        expect(onView).not.toHaveBeenCalled();
    });

    it('stays on when the profile cannot be loaded', async () => {
        (fetchProfile as jest.Mock).mockRejectedValue(new Error('offline'));
        render(<Page />);
        await act(async () => undefined);
        press('d');
        expect(onView).toHaveBeenCalledWith('day');
    });
});
