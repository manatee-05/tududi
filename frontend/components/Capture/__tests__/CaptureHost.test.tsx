import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import CaptureHost from '../CaptureHost';
import {
    CaptureSavedEvent,
    closeCapture,
    onCaptureSaved,
    openCapture,
    toggleCapture,
} from '../../../utils/captureUi';
import { useStore } from '../../../store/useStore';

jest.mock('react-i18next', () => ({
    initReactI18next: { type: '3rdParty', init: jest.fn() },
    useTranslation: () => ({
        t: (key: string, fallback?: string) => fallback || key,
    }),
}));

jest.mock('../../Shared/ToastContext', () => ({
    useToast: () => ({
        showSuccessToast: jest.fn(),
        showErrorToast: jest.fn(),
    }),
}));

jest.mock('../../../store/useStore', () => {
    const state = {
        tagsStore: {
            getTags: () => [],
            setTags: jest.fn(),
            refreshTags: jest.fn().mockResolvedValue(undefined),
        },
        projectsStore: { projects: [], setProjects: jest.fn() },
        tasksStore: {
            createTask: jest
                .fn()
                .mockResolvedValue({ uid: 'task-1', name: 'Call the bank' }),
        },
    };
    return {
        useStore: Object.assign(
            (selector?: (s: typeof state) => unknown) =>
                selector ? selector(state) : state,
            { getState: () => state }
        ),
    };
});

jest.mock('../../../utils/inboxService', () => ({
    ...jest.requireActual('../../../utils/inboxService'),
    analyzeInboxText: jest.fn().mockResolvedValue(null),
    createInboxItemWithStore: jest.fn(),
    deleteInboxItemWithStore: jest.fn(),
}));

describe('CaptureHost', () => {
    const renderHost = (path = '/today') =>
        render(
            <MemoryRouter initialEntries={[path]}>
                <button data-testid="opener">opener</button>
                <CaptureHost />
            </MemoryRouter>
        );

    afterEach(() => {
        act(() => closeCapture());
    });

    it('shows nothing until it is opened', () => {
        renderHost();
        expect(screen.queryByTestId('capture-dialog')).not.toBeInTheDocument();
    });

    it('opens on Inbox with the cursor in the box', async () => {
        renderHost();
        act(() => openCapture('inbox'));

        const dialog = screen.getByTestId('capture-dialog');
        expect(dialog).not.toHaveAttribute('hidden');
        expect(screen.getByTestId('capture-target-inbox')).toHaveAttribute(
            'aria-checked',
            'true'
        );
        await waitFor(() =>
            expect(screen.getByTestId('quick-capture-input')).toHaveFocus()
        );
    });

    it('opens on Task when asked to, and starts from Inbox on the next open', () => {
        renderHost();
        act(() => openCapture('task'));
        expect(screen.getByTestId('capture-target-task')).toHaveAttribute(
            'aria-checked',
            'true'
        );

        act(() => closeCapture());
        act(() => openCapture('inbox'));
        expect(screen.getByTestId('capture-target-inbox')).toHaveAttribute(
            'aria-checked',
            'true'
        );
    });

    it('keeps half-typed text when it is closed and opened again', () => {
        renderHost();
        act(() => openCapture());
        fireEvent.change(screen.getByTestId('quick-capture-input'), {
            target: { value: 'half a thought' },
        });

        act(() => closeCapture());
        expect(screen.getByTestId('capture-dialog')).toHaveAttribute('hidden');

        act(() => openCapture());
        expect(screen.getByTestId('quick-capture-input')).toHaveValue(
            'half a thought'
        );
    });

    it('drops untouched opening text when it opens somewhere else', () => {
        renderHost();
        act(() => openCapture('task', null, '~Work '));
        expect(screen.getByTestId('quick-capture-input')).toHaveValue('~Work ');

        act(() => closeCapture());
        act(() => openCapture('task'));
        expect(screen.getByTestId('quick-capture-input')).toHaveValue('');
    });

    it('saves nothing while the box only holds its opening text', async () => {
        const { createTask } = useStore.getState().tasksStore;
        (createTask as jest.Mock).mockClear();
        renderHost();
        act(() => openCapture('task', null, '~Work '));
        await act(async () => {
            fireEvent.keyDown(screen.getByTestId('quick-capture-input'), {
                key: 'Enter',
            });
        });
        expect(createTask).not.toHaveBeenCalled();
    });

    it('links a task to the goal it was opened from', async () => {
        const { createTask } = useStore.getState().tasksStore;
        (createTask as jest.Mock).mockClear();
        renderHost();
        act(() =>
            openCapture('task', null, '', null, { id: 7, title: 'Run a race' })
        );
        expect(
            screen.getByTestId('capture-destinations-locked')
        ).toHaveTextContent('Run a race');

        fireEvent.change(screen.getByTestId('quick-capture-input'), {
            target: { value: 'Buy shoes' },
        });
        fireEvent.keyDown(screen.getByTestId('quick-capture-input'), {
            key: 'Enter',
        });
        await waitFor(() =>
            expect(createTask).toHaveBeenCalledWith(
                expect.objectContaining({ goal_id: 7 })
            )
        );
    });

    it('gives focus back to where it came from when closed', async () => {
        renderHost();
        const opener = screen.getByTestId('opener');
        opener.focus();

        act(() => toggleCapture());
        await waitFor(() =>
            expect(screen.getByTestId('quick-capture-input')).toHaveFocus()
        );

        fireEvent.keyDown(screen.getByTestId('quick-capture-input'), {
            key: 'Escape',
        });
        expect(opener).toHaveFocus();
    });

    it('focuses the field every time it opens', async () => {
        renderHost();
        act(() => toggleCapture());
        await waitFor(() =>
            expect(screen.getByTestId('quick-capture-input')).toHaveFocus()
        );

        act(() => toggleCapture());
        screen.getByTestId('opener').focus();
        act(() => toggleCapture());
        await waitFor(() =>
            expect(screen.getByTestId('quick-capture-input')).toHaveFocus()
        );
    });

    it('closes on a click outside the box', async () => {
        renderHost();
        act(() => toggleCapture());
        await waitFor(() =>
            expect(screen.getByTestId('capture-dialog')).toBeVisible()
        );

        fireEvent.pointerDown(screen.getByTestId('capture-dialog'));
        expect(screen.getByTestId('capture-dialog')).toBeVisible();

        fireEvent.pointerDown(document.body);
        expect(screen.getByTestId('capture-dialog')).not.toBeVisible();
    });

    it('keeps the scrim up until the tap ends so it never hits the page', async () => {
        renderHost();
        act(() => toggleCapture());
        await waitFor(() =>
            expect(screen.getByTestId('capture-dialog')).toBeVisible()
        );

        // A phone sends the tap's click after the finger lifts; the scrim
        // has to still be there to take it.
        fireEvent.pointerDown(screen.getByTestId('capture-scrim'));
        expect(screen.getByTestId('capture-scrim')).toBeInTheDocument();
        expect(screen.getByTestId('capture-dialog')).toBeVisible();

        fireEvent.click(screen.getByTestId('capture-scrim'));
        expect(screen.queryByTestId('capture-scrim')).not.toBeInTheDocument();
        expect(screen.getByTestId('capture-dialog')).not.toBeVisible();
    });

    it('opens from Plan my day locked on Task and Today', () => {
        renderHost();
        act(() => openCapture('inbox', 'today'));

        const locked = screen.getByTestId('capture-destinations-locked');
        expect(locked).toHaveTextContent('Task');
        expect(locked).toHaveTextContent('Today');
        expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();

        act(() => closeCapture());
        act(() => openCapture('task'));
        expect(
            screen.queryByTestId('capture-destinations-locked')
        ).not.toBeInTheDocument();
        expect(screen.getByTestId('capture-target-task')).toHaveAttribute(
            'aria-checked',
            'true'
        );
    });

    it('tells listeners about tasks saved from Plan my day', async () => {
        const events: CaptureSavedEvent[] = [];
        const stop = onCaptureSaved((event) => events.push(event));
        renderHost();
        act(() => openCapture('task', 'today'));

        fireEvent.change(screen.getByTestId('quick-capture-input'), {
            target: { value: 'Call the bank' },
        });
        fireEvent.keyDown(screen.getByTestId('quick-capture-input'), {
            key: 'Enter',
            ctrlKey: true,
        });

        await waitFor(() => expect(events).toHaveLength(1));
        expect(events[0]).toMatchObject({
            scope: 'today',
            undone: false,
            items: [{ target: 'task', uid: 'task-1' }],
        });
        stop();
    });
});
