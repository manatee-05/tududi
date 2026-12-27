import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import ConfirmDialog from '../ConfirmDialog';

jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }),
}));

const setup = (props = {}) => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    render(
        <ConfirmDialog
            title="Delete Garden?"
            message="Its tasks stay."
            confirmButtonText="Delete Project"
            keepButtonText="Keep Project"
            onConfirm={onConfirm}
            onCancel={onCancel}
            {...props}
        />
    );
    return { onConfirm, onCancel };
};

describe('ConfirmDialog', () => {
    it('starts on the button that keeps things, and Escape keeps too', () => {
        const { onConfirm, onCancel } = setup();
        expect(screen.getByRole('alertdialog')).toHaveAccessibleName(
            'Delete Garden?'
        );
        expect(screen.getByText('Keep Project')).toHaveFocus();
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(onCancel).toHaveBeenCalled();
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it('asks for the tick first when the stakes are high', () => {
        const { onConfirm } = setup({ acknowledge: true });
        fireEvent.click(screen.getByText('Delete Project'));
        expect(onConfirm).not.toHaveBeenCalled();
        expect(screen.getByRole('alert')).toHaveTextContent(
            'Tick the box to confirm'
        );
        fireEvent.click(screen.getByRole('checkbox'));
        fireEvent.click(screen.getByText('Delete Project'));
        expect(onConfirm).toHaveBeenCalledTimes(1);
    });
});
