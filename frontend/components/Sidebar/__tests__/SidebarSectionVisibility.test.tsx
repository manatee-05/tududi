import React from 'react';
import { render, screen, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import Sidebar from '../../Sidebar';
import { useStore } from '../../../store/useStore';

jest.mock('react-router-dom', () => ({
    Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
    useNavigate: () => jest.fn(),
    useLocation: () => ({ pathname: '/today', search: '' }),
}));

function mockStub(testId: string) {
    const Stub = () => <div data-testid={testId} />;
    return Stub;
}

jest.mock('../SidebarNav', () => ({
    __esModule: true,
    default: mockStub('nav'),
}));
jest.mock('../SidebarFooter', () => ({
    __esModule: true,
    default: mockStub('footer'),
}));
jest.mock('../SidebarAdmin', () => ({
    __esModule: true,
    default: mockStub('admin'),
}));
jest.mock('../SidebarBookmarks', () => ({
    __esModule: true,
    default: mockStub('favorites'),
    useHasFavorites: () => true,
}));
jest.mock('../SidebarProjects', () => ({
    __esModule: true,
    default: mockStub('projects'),
}));
jest.mock('../SidebarAreas', () => ({
    __esModule: true,
    default: mockStub('areas'),
}));
jest.mock('../SidebarGoals', () => ({
    __esModule: true,
    default: mockStub('goals'),
}));
jest.mock('../SidebarNotes', () => ({
    __esModule: true,
    default: mockStub('notes'),
}));
jest.mock('../SidebarTags', () => ({
    __esModule: true,
    default: mockStub('tags'),
}));
jest.mock('../SidebarPeople', () => ({
    __esModule: true,
    default: mockStub('people'),
}));
jest.mock('../SidebarHabits', () => ({
    __esModule: true,
    default: mockStub('habits'),
}));
jest.mock('../SidebarViews', () => ({
    __esModule: true,
    default: mockStub('views'),
}));
jest.mock('../SidebarBoards', () => ({
    __esModule: true,
    default: mockStub('boards'),
}));
jest.mock('../SidebarInsights', () => ({
    __esModule: true,
    default: mockStub('insights'),
}));

const sections = [
    'favorites',
    'projects',
    'areas',
    'goals',
    'notes',
    'tags',
    'people',
    'habits',
    'views',
    'boards',
    'insights',
];

const renderSidebar = (isOpen = true) =>
    render(
        <Sidebar
            isOpen={isOpen}
            setOpen={jest.fn()}
            isPeeking={false}
            setPeeking={jest.fn()}
            setCurrentUser={jest.fn()}
            currentUser={{ email: 'test@example.com' }}
            isDarkMode={false}
            toggleDarkMode={jest.fn()}
            openTaskModal={jest.fn()}
            openProjectModal={jest.fn()}
            onCreateNote={jest.fn()}
            openAreaModal={jest.fn()}
            openGoalModal={jest.fn()}
            openTagModal={jest.fn()}
            openPersonModal={jest.fn()}
            openNewHabit={jest.fn()}
            notes={[]}
            areas={[]}
            tags={[]}
        />
    );

const setVisibleSections = (visible: Record<string, boolean>) =>
    act(() => {
        useStore
            .getState()
            .userSettingsStore.setSidebarVisibleSections(visible);
    });

describe('Sidebar section visibility', () => {
    beforeEach(() => {
        act(() => {
            useStore.setState((state: any) => ({
                userSettingsStore: {
                    ...state.userSettingsStore,
                    habitsEnabled: true,
                },
            }));
        });
        // Views is off by default for someone who works alone.
        act(() => {
            useStore.getState().userSettingsStore.setHasCollaborators(true);
        });
        setVisibleSections({});
    });

    it('leaves Views out until it is switched on for someone working alone', () => {
        act(() => {
            useStore.getState().userSettingsStore.setHasCollaborators(false);
        });
        renderSidebar();
        expect(screen.queryByTestId('views')).toBeNull();

        setVisibleSections({ views: true });
        expect(screen.getByTestId('views')).toBeInTheDocument();
    });

    it('shows every section when nothing has been turned off', () => {
        renderSidebar();

        for (const id of sections) {
            expect(screen.getByTestId(id)).toBeInTheDocument();
        }
    });

    it.each(sections)('hides %s when it is turned off', (id) => {
        setVisibleSections({ [id]: false });

        renderSidebar();

        expect(screen.queryByTestId(id)).toBeNull();
        for (const other of sections.filter((s) => s !== id)) {
            expect(screen.getByTestId(other)).toBeInTheDocument();
        }
    });

    it('keeps habits hidden when the habits feature is off', () => {
        act(() => {
            useStore.setState((state: any) => ({
                userSettingsStore: {
                    ...state.userSettingsStore,
                    habitsEnabled: false,
                },
            }));
        });

        renderSidebar();

        expect(screen.queryByTestId('habits')).toBeNull();
    });

    it('applies the saved sidebar width as a CSS variable', () => {
        act(() => {
            useStore.getState().userSettingsStore.setSidebarWidthPercent(95);
        });

        renderSidebar();

        expect(
            document.documentElement.style.getPropertyValue('--sidebar-width')
        ).toBe('228px');

        act(() => {
            useStore.getState().userSettingsStore.setSidebarWidthPercent(100);
        });
        expect(
            document.documentElement.style.getPropertyValue('--sidebar-width')
        ).toBe('240px');
    });

    it('offers a resize handle while the sidebar is open', () => {
        renderSidebar();

        expect(screen.getByTestId('sidebar-resize-handle')).toBeInTheDocument();
    });

    it('shows icons only, without a resize handle, when collapsed', () => {
        renderSidebar(false);

        expect(screen.getByTestId('sidebar')).toHaveAttribute(
            'data-state',
            'rail'
        );
        expect(screen.queryByTestId('sidebar-resize-handle')).toBeNull();
        expect(screen.queryByText('Organize')).toBeNull();
    });

    it('labels the groups', () => {
        renderSidebar();
        expect(
            screen.getByRole('region', { name: 'Organize' })
        ).toContainElement(screen.getByTestId('projects'));
        expect(screen.getByRole('region', { name: 'Track' })).toContainElement(
            screen.getByTestId('habits')
        );
    });

    it('renders the sections in the saved order inside each group', () => {
        act(() => {
            useStore.getState().userSettingsStore.setSidebarOrder({
                sectionOrder: ['insights', 'notes', 'projects', 'habits'],
            });
        });

        renderSidebar();

        const rendered = screen
            .getAllByTestId(new RegExp(`^(${sections.join('|')})$`))
            .map((el) => el.getAttribute('data-testid'));
        expect(rendered.slice(0, 2)).toEqual(['notes', 'projects']);
        expect(rendered.indexOf('insights')).toBeLessThan(
            rendered.indexOf('habits')
        );
        expect(rendered).toHaveLength(sections.length);

        act(() => {
            useStore.getState().userSettingsStore.setSidebarOrder({});
        });
    });

    it('keeps a hidden section hidden after it is moved', () => {
        act(() => {
            useStore.getState().userSettingsStore.setSidebarOrder({
                sectionOrder: ['projects', 'notes'],
            });
        });
        setVisibleSections({ projects: false });

        renderSidebar();

        expect(screen.queryByTestId('projects')).toBeNull();
        expect(screen.getByTestId('notes')).toBeInTheDocument();

        act(() => {
            useStore.getState().userSettingsStore.setSidebarOrder({});
        });
    });
});
