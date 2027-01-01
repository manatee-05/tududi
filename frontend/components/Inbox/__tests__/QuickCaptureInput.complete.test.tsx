import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import QuickCaptureInput from '../QuickCaptureInput';
import { analyzeInboxText } from '../../../utils/inboxService';
import { useStore } from '../../../store/useStore';

const mockCreateTask = jest.fn();
const mockTags = ['homework', 'late-work', 'work', 'workout'].map((name) => ({
    name,
}));

jest.mock('react-i18next', () => ({
    initReactI18next: { type: '3rdParty', init: jest.fn() },
    useTranslation: () => ({
        t: (key: string, fallback?: string, values?: Record<string, string>) =>
            (fallback || key).replace(
                /\{\{(\w+)\}\}/g,
                (_, name) => values?.[name] ?? ''
            ),
    }),
}));
jest.mock('../../Shared/ToastContext', () => ({
    useToast: () => ({
        showSuccessToast: jest.fn(),
        showErrorToast: jest.fn(),
    }),
}));
jest.mock('../../../utils/tagsService', () => ({
    createTag: jest.fn(async (tag) => tag),
    fetchTags: jest.fn(async () => mockTags),
}));
jest.mock('../../../utils/peopleService', () => ({
    fetchWorkspaceAssignablePeople: jest.fn(async () => [
        { uid: 'bob', name: 'Bob' },
        { uid: 'maria', name: 'Maria Lopez' },
    ]),
    fetchAssignablePeopleForProject: jest.fn(async () => []),
}));
jest.mock('../../../utils/inboxService', () => ({
    ...jest.requireActual('../../../utils/inboxService'),
    analyzeInboxText: jest.fn(),
}));

const input = () =>
    screen.getByTestId('quick-capture-input') as HTMLInputElement;
const type = (value: string, caret = value.length) =>
    fireEvent.change(input(), { target: { value, selectionStart: caret } });
const press = (key: string, modifiers = {}) =>
    act(async () => {
        fireEvent.keyDown(input(), { key, ...modifiers });
    });

const projects = [
    { id: 1, uid: 'home', name: 'Home renovation' },
    { id: 2, uid: 'launch', name: 'Launch' },
];

describe('completing #, +, @ and ~ while typing', () => {
    beforeEach(() => {
        const state = useStore.getState();
        state.tagsStore.setTags(mockTags);
        state.areasStore.setAreas([{ id: 7, uid: 'work', name: 'Work' }]);
        useStore.setState({
            tasksStore: { ...state.tasksStore, createTask: mockCreateTask },
        });
        mockCreateTask.mockReset().mockResolvedValue({ uid: 'task-1' });
        (analyzeInboxText as jest.Mock).mockResolvedValue(null);
    });

    describe('in the capture box', () => {
        beforeEach(() => {
            render(
                <MemoryRouter>
                    <QuickCaptureInput
                        unified
                        defaultTarget="task"
                        projects={projects as any}
                    />
                </MemoryRouter>
            );
        });

        it('completes the best tag on Enter instead of saving', async () => {
            type('Write plan #wor');
            await press('Enter');

            expect(screen.getByTestId('selected-tag-work')).toBeInTheDocument();
            expect(input().value.trim()).toBe('Write plan');
            expect(mockCreateTask).not.toHaveBeenCalled();

            await press('Enter');
            expect(mockCreateTask).toHaveBeenCalledTimes(1);
        });

        it('lists the best match first and skips the middle of words', () => {
            type('Write plan #wor');
            const names = screen
                .getAllByRole('button')
                .map((button) => button.textContent)
                .filter((text) => text?.includes('#'));
            expect(names).toEqual([
                '#work',
                '#workout',
                '#late-work',
                'Create #wor',
            ]);
        });

        it('creates a new tag from the last row', async () => {
            type('Write plan #wor');
            await press('ArrowUp');
            await press('Enter');
            expect(screen.getByTestId('selected-tag-wor')).toBeInTheDocument();
        });

        it('saves on Enter when nothing matches', async () => {
            type('Write plan #brandnew');
            await press('Enter');
            expect(mockCreateTask).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: 'Write plan',
                    tags: [expect.objectContaining({ name: 'brandnew' })],
                })
            );
        });

        it('completes a tag in the middle of the text', async () => {
            type('Write #wor for Sam', 'Write #wor'.length);
            await press('Enter');
            expect(screen.getByTestId('selected-tag-work')).toBeInTheDocument();
            expect(input().value).toBe('Write for Sam');
        });

        it('completes a project by a later word or several words', async () => {
            type('Paint +home re');
            await press('Enter');
            expect(
                screen.getByTestId('selected-project-Home renovation')
            ).toBeInTheDocument();
        });

        it('leaves sums alone', async () => {
            type('Check 2 + 2');
            await press('Enter');
            expect(mockCreateTask).toHaveBeenCalled();
        });

        it('completes an area and a person', async () => {
            type('Plan ~wo');
            await press('Enter');
            expect(screen.getByTestId('selected-area')).toHaveTextContent(
                'Work'
            );

            await act(async () => type('Call @lop'));
            await press('Enter');
            expect(input().value).toBe('Call @"Maria Lopez" ');
            expect(mockCreateTask).not.toHaveBeenCalled();
        });

        it('saves with Ctrl+Enter, and after Escape', async () => {
            type('Write plan #wor');
            await press('Escape');
            await press('Enter');
            expect(mockCreateTask).toHaveBeenCalledTimes(1);

            type('Write plan #wor');
            await press('Enter', { ctrlKey: true });
            expect(mockCreateTask).toHaveBeenCalledTimes(2);
        });
    });

    it('completes in a one-line name box, then saves', async () => {
        const onSubmit = jest.fn(async () => {});
        render(
            <MemoryRouter>
                <QuickCaptureInput
                    mode="edit"
                    bare
                    multiline={false}
                    projects={projects as any}
                    onSubmitOverride={onSubmit}
                />
            </MemoryRouter>
        );
        type('Fix tap +lau');
        await press('Enter');
        expect(input().value).toBe('Fix tap +Launch ');
        expect(onSubmit).not.toHaveBeenCalled();

        await press('Enter');
        expect(onSubmit).toHaveBeenCalledWith('Fix tap +Launch');
    });
});
