import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
    TOAST_ACTION_MS,
    TOAST_ERROR_MS,
    TOAST_SUCCESS_MS,
    ToastProvider,
    useToast,
} from '../ToastContext';

jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }),
}));

let toast: ReturnType<typeof useToast>;
const Grab = () => {
    toast = useToast();
    return null;
};
const EXIT_MS = 200;
const pass = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

describe('ToastProvider', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        render(
            <ToastProvider>
                <Grab />
            </ToastProvider>
        );
    });
    afterEach(() => jest.useRealTimers());

    it('keeps errors longer than results and announces them as alerts', () => {
        act(() => toast.showSuccessToast('Task saved'));
        act(() => toast.showErrorToast('Upload failed. Try again.'));
        expect(screen.getByRole('status')).toHaveTextContent('Task saved');
        expect(screen.getByRole('alert')).toHaveTextContent('Upload failed');

        pass(TOAST_SUCCESS_MS);
        pass(EXIT_MS);
        expect(screen.queryByText('Task saved')).not.toBeInTheDocument();
        expect(screen.getByRole('alert')).toBeInTheDocument();

        pass(TOAST_ERROR_MS - TOAST_SUCCESS_MS);
        pass(EXIT_MS);
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('stacks three at most, newest first', () => {
        ['One', 'Two', 'Three', 'Four'].forEach((message) =>
            act(() => toast.showSuccessToast(message))
        );
        expect(
            screen.getAllByRole('status').map((node) => node.textContent)
        ).toEqual(['Four', 'Three', 'Two']);
    });

    it('restarts the timer instead of repeating a message', () => {
        act(() => toast.showSuccessToast('Task saved'));
        pass(TOAST_SUCCESS_MS - 100);
        act(() => toast.showSuccessToast('Task saved'));
        expect(screen.getAllByRole('status')).toHaveLength(1);
        pass(TOAST_SUCCESS_MS - 100);
        expect(screen.getByRole('status')).toBeInTheDocument();
    });

    it('waits while the pointer rests on it', () => {
        act(() => toast.showUndoToast('Task completed', jest.fn()));
        fireEvent.mouseEnter(screen.getByRole('status'));
        pass(TOAST_ACTION_MS * 2);
        expect(screen.getByRole('status')).toBeInTheDocument();
        fireEvent.mouseLeave(screen.getByRole('status'));
        pass(TOAST_ACTION_MS);
        pass(EXIT_MS);
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('undoes once and goes away', () => {
        const undo = jest.fn();
        act(() => toast.showUndoToast('Task completed', undo));
        fireEvent.click(screen.getByText('Undo'));
        expect(undo).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
});
