import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EisenhowerSettingsDialog from '../EisenhowerSettingsDialog';
import { DEFAULT_EISENHOWER } from '../../../utils/eisenhower';

jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (_key: string, fallback: any, options: any = {}) =>
            typeof fallback === 'string'
                ? fallback.replace(
                      /{{(\w+)}}/g,
                      (_m: string, name: string) => options[name]
                  )
                : (fallback?.defaultValue ?? _key).replace(
                      /{{(\w+)}}/g,
                      (_m: string, name: string) => fallback[name]
                  ),
    }),
}));
jest.mock('../../../i18n', () => ({ __esModule: true, default: {} }));
jest.mock('../../../store/useStore', () => ({
    useStore: (pick: any) =>
        pick({ tagsStore: { tags: [], hasLoaded: true, loadTags: jest.fn() } }),
}));

const labels = {
    do_now: { name: 'Do Now', position: 'Important & Urgent' },
    schedule: { name: 'Schedule', position: 'Important, Not Urgent' },
    delegate: { name: 'Delegate', position: 'Urgent, Not Important' },
    eliminate: { name: 'Eliminate', position: 'Not Important, Not Urgent' },
};

const setup = () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    render(
        <EisenhowerSettingsDialog
            settings={DEFAULT_EISENHOWER}
            labels={labels}
            onSave={onSave}
            onClose={jest.fn()}
        />
    );
    return onSave;
};
const saveButton = () =>
    screen.getByRole('button', { name: 'Save Categories' });

describe('EisenhowerSettingsDialog', () => {
    it('saves a name, a due date rule and a tag typed without Enter', async () => {
        const onSave = setup();
        await userEvent.type(
            screen.getByLabelText('Urgent, Not Important', {
                selector: 'input',
            }),
            'Hand off'
        );
        await userEvent.selectOptions(screen.getByLabelText('Due date'), '3');
        await userEvent.type(screen.getAllByLabelText('Tags')[1], 'exam');
        await userEvent.click(saveButton());

        await waitFor(() =>
            expect(onSave).toHaveBeenCalledWith({
                quadrants: { delegate: { name: 'Hand off' } },
                urgent: { tags: ['urgent'], due_within_days: 3 },
                important: { tags: ['exam'], min_priority: 1 },
            })
        );
    });

    it('refuses a rule that no task could match', async () => {
        const onSave = setup();
        await userEvent.click(screen.getByLabelText('Remove urgent'));
        await userEvent.click(saveButton());

        expect(
            screen.getByText('Add a tag or choose a due date')
        ).toBeInTheDocument();
        expect(onSave).not.toHaveBeenCalled();
    });

    it('refuses the same tag for urgent and important', async () => {
        const onSave = setup();
        await userEvent.type(screen.getAllByLabelText('Tags')[1], 'Urgent');
        await userEvent.click(saveButton());

        expect(
            screen.getByText(/already marks tasks as urgent/)
        ).toBeInTheDocument();
        expect(onSave).not.toHaveBeenCalled();
    });
});
