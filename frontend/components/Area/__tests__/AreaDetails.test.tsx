import React from 'react';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import '@testing-library/jest-dom';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import AreaDetails from '../AreaDetails';
import { ToastProvider } from '../../Shared/ToastContext';

jest.mock('../../../i18n', () => ({
    __esModule: true,
    default: {},
}));

jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (_key: string, fallback: string) => fallback,
    }),
}));

const area: Record<string, unknown> = {
    id: 1,
    uid: 'areauid1',
    name: 'Work',
    description: '',
    color: null,
};

const otherArea = { ...area, id: 2, uid: 'areauid2', name: 'Home' };

const mockLeaveShare = jest.fn<Promise<void>, unknown[]>(() =>
    Promise.resolve()
);
const mockSetAreas = jest.fn();
const mockNavigate = jest.fn();

jest.mock('../../../utils/sharesService', () => ({
    leaveShare: (...args: unknown[]) => mockLeaveShare(...args),
}));

jest.mock('react-router-dom', () => ({
    ...jest.requireActual('react-router-dom'),
    useNavigate: () => mockNavigate,
}));

jest.mock('../../Roadmap/RoadmapChart', () => ({
    __esModule: true,
    default: ({ areaUid }: { areaUid: string }) => (
        <div>roadmap chart for {areaUid}</div>
    ),
}));

jest.mock('../../Shared/ShareModal', () => ({
    __esModule: true,
    default: () => null,
}));

const goals = [
    { uid: 'goal-1', title: 'Goal one', area_id: 1, status: 'active' },
    { uid: 'goal-2', title: 'Goal two', area_id: 1, status: 'active' },
];

const tasks = [
    { uid: 'task-1', name: 'Active task', status: 'not_started' },
    { uid: 'task-2', name: 'Done task', status: 'done' },
    { uid: 'task-3', name: 'Archived task', status: 'archived' },
];

const projects = [
    { uid: 'project-1', name: 'Project one', area: { uid: 'areauid1' } },
    {
        uid: 'project-2',
        name: 'Shipped project',
        status: 'done',
        area: { uid: 'areauid1' },
    },
];

jest.mock('../../../utils/tasksService', () => ({
    fetchTasks: jest.fn(() => Promise.resolve({ tasks })),
}));

jest.mock('../../Task/TaskList', () => ({
    __esModule: true,
    default: () => null,
}));

jest.mock('../AreaModal', () => ({
    __esModule: true,
    default: () => null,
}));

const mockFetchProjects = jest.fn(() => Promise.resolve(projects));
const mockSetProjects = jest.fn();
const mockLoadGoals = jest.fn();

jest.mock('../../../utils/projectsService', () => ({
    fetchProjects: (...args: unknown[]) => mockFetchProjects(...(args as [])),
}));

const mockUpdateUiSettings = jest.fn<Promise<unknown>, unknown[]>(() =>
    Promise.resolve({})
);

jest.mock('../../../utils/profileService', () => ({
    updateUiSettings: (...args: unknown[]) => mockUpdateUiSettings(...args),
}));

// Dragging needs real layout, so the tests hand over the new order directly
let mockReorder: (order: string[]) => void;
jest.mock('../AreaTabs', () => {
    const Actual = jest.requireActual('../AreaTabs').default;
    return {
        __esModule: true,
        default: (props: any) => {
            mockReorder = props.onReorder;
            return <Actual {...props} />;
        },
    };
});

const mockSettings = {
    areaTabOrder: ['projects', 'goals', 'tasks', 'timeline'],
    setAreaTabOrder: (order: string[]) => {
        mockSettings.areaTabOrder = order;
    },
};

jest.mock('../../../store/useStore', () => {
    const buildState = () => ({
        areasStore: {
            areas: [area, otherArea],
            isLoading: false,
            loadAreas: jest.fn(),
            setAreas: mockSetAreas,
        },
        projectsStore: {
            projects,
            hasLoaded: true,
            isLoading: false,
            loadProjects: jest.fn(),
            setProjects: mockSetProjects,
        },
        tasksStore: {
            tasks: [],
            setTasks: jest.fn(),
        },
        goalsStore: {
            goals,
            hasLoaded: true,
            isLoading: false,
            loadGoals: mockLoadGoals,
            setGoals: jest.fn(),
        },
        userSettingsStore: mockSettings,
    });
    let state: ReturnType<typeof buildState> | undefined;
    const getState = () => (state ??= buildState());
    const useStore = (selector: any) => selector(getState());
    useStore.getState = getState;
    return { useStore };
});

const renderPage = () =>
    render(
        <ToastProvider>
            <MemoryRouter initialEntries={['/area/areauid1-work']}>
                <Link to="/area/areauid2-home">Go home</Link>
                <Routes>
                    <Route path="/area/:uidSlug" element={<AreaDetails />} />
                </Routes>
            </MemoryRouter>
        </ToastProvider>
    );

describe('AreaDetails header stats', () => {
    it('shows the total task count (active + completed), matching the tasks list below', async () => {
        renderPage();

        await waitFor(() => {
            expect(screen.getByText('3 tasks')).toBeInTheDocument();
        });

        expect(screen.getByText('2 goals')).toBeInTheDocument();
    });

    it('links the projects stat to the projects list filtered by this area', async () => {
        renderPage();

        const projectsLink = await screen.findByText('2 projects');
        expect(projectsLink.closest('a')).toHaveAttribute(
            'href',
            '/projects?area=areauid1'
        );
    });
});

describe('AreaDetails timeline', () => {
    it('shows the chart for this area on its tab', async () => {
        renderPage();
        await screen.findByText('Project one');

        fireEvent.click(screen.getByRole('button', { name: 'Timeline' }));

        expect(
            screen.getByText('roadmap chart for areauid1')
        ).toBeInTheDocument();
        expect(screen.queryByText('Project one')).not.toBeInTheDocument();
    });
});

describe('AreaDetails finished projects', () => {
    it('folds done projects away until the Finished toggle is opened', async () => {
        renderPage();

        expect(await screen.findByText('Project one')).toBeInTheDocument();
        expect(screen.queryByText('Shipped project')).not.toBeInTheDocument();

        fireEvent.click(screen.getByTestId('area-finished-projects-toggle'));

        expect(screen.getByText('Shipped project')).toBeInTheDocument();
    });
});

describe('AreaDetails leaving a shared area', () => {
    afterEach(() => {
        delete area.can_leave;
        mockLeaveShare.mockClear();
        mockNavigate.mockClear();
    });

    it('offers Leave only when the area is shared with the viewer', async () => {
        renderPage();
        await screen.findByText('Project one');
        expect(screen.queryByTestId('area-leave')).not.toBeInTheDocument();
    });

    it('leaves after confirming and goes back to the areas list', async () => {
        area.can_leave = true;
        renderPage();

        fireEvent.click(await screen.findByTestId('area-leave'));
        expect(screen.getByRole('alertdialog')).toBeInTheDocument();
        fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

        await waitFor(() =>
            expect(mockLeaveShare).toHaveBeenCalledWith('area', 'areauid1')
        );
        await waitFor(() =>
            expect(mockNavigate).toHaveBeenCalledWith('/areas')
        );
    });
});

describe('AreaDetails refreshing', () => {
    beforeEach(() => {
        mockFetchProjects.mockClear();
        mockSetProjects.mockClear();
        mockLoadGoals.mockClear();
    });

    it('fetches projects and goals again when the area opens', async () => {
        renderPage();
        await screen.findByText('Project one');

        await waitFor(() => expect(mockSetProjects).toHaveBeenCalled());
        expect(mockFetchProjects).toHaveBeenCalledWith('all', '');
        expect(mockLoadGoals).toHaveBeenCalledWith(true);
    });

    it('fetches again when the window comes back into focus', async () => {
        renderPage();
        await screen.findByText('Project one');
        await waitFor(() => expect(mockSetProjects).toHaveBeenCalled());
        mockFetchProjects.mockClear();
        mockLoadGoals.mockClear();

        fireEvent.focus(window);

        await waitFor(() => expect(mockFetchProjects).toHaveBeenCalled());
        expect(mockLoadGoals).toHaveBeenCalledWith(true);
    });
});

describe('AreaDetails tabs', () => {
    const defaultOrder = ['projects', 'goals', 'tasks', 'timeline'];
    const tabs = () =>
        screen
            .getAllByTestId(/^area-tab-/)
            .map((tab) => tab.dataset.testid?.replace('area-tab-', ''));
    const openTab = () =>
        screen
            .getAllByTestId(/^area-tab-/)
            .find((tab) => tab.getAttribute('aria-pressed') === 'true')?.dataset
            .testid;

    beforeEach(() => {
        mockSettings.areaTabOrder = defaultOrder;
        mockUpdateUiSettings.mockReset().mockResolvedValue({});
    });
    afterAll(() => {
        mockSettings.areaTabOrder = defaultOrder;
    });

    it('opens on the first tab of the saved order', async () => {
        mockSettings.areaTabOrder = ['tasks', 'projects', 'goals', 'timeline'];
        renderPage();

        await screen.findByText('3 tasks');
        expect(tabs()).toEqual(['tasks', 'projects', 'goals', 'timeline']);
        expect(openTab()).toBe('area-tab-tasks');
    });

    it('opens the next area on the first tab too', async () => {
        renderPage();
        fireEvent.click(await screen.findByTestId('area-tab-goals'));
        expect(openTab()).toBe('area-tab-goals');

        fireEvent.click(screen.getByText('Go home'));

        await waitFor(() => expect(openTab()).toBe('area-tab-projects'));
    });

    it('saves a new order and leaves the open tab open', async () => {
        renderPage();
        await screen.findByText('3 tasks');

        const order = ['tasks', 'projects', 'goals', 'timeline'];
        await act(async () => mockReorder(order));

        expect(mockUpdateUiSettings).toHaveBeenCalledWith({
            area: { tab_order: order },
        });
        expect(tabs()).toEqual(order);
        expect(openTab()).toBe('area-tab-projects');
    });

    it('puts the old order back when saving fails', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => undefined);
        mockUpdateUiSettings.mockRejectedValue(new Error('offline'));
        renderPage();
        await screen.findByText('3 tasks');

        await act(async () =>
            mockReorder(['tasks', 'projects', 'goals', 'timeline'])
        );

        expect(
            await screen.findByText("Couldn't save your change. Try again.")
        ).toBeInTheDocument();
        expect(mockSettings.areaTabOrder).toEqual(defaultOrder);
    });
});
