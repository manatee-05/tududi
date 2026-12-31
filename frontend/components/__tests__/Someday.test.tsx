import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Someday from '../Someday';
import { useStore } from '../../store/useStore';

jest.mock('react-i18next', () => ({
    ...jest.requireActual('react-i18next'),
    useTranslation: () => ({
        t: (key: string, fallback?: any, vars?: any) =>
            Object.entries(vars || {}).reduce(
                (out, [name, value]) =>
                    out.replace(`{{${name}}}`, String(value)),
                typeof fallback === 'string' ? fallback : key
            ),
        i18n: { language: 'en' },
    }),
}));

const mockFetchProjects = jest.fn();
jest.mock('../../utils/projectsService', () => ({
    ...jest.requireActual('../../utils/projectsService'),
    fetchProjects: (...args: unknown[]) => mockFetchProjects(...args),
}));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (_key: string, fallback: string, options: any = {}) =>
            fallback.replace(/{{(\w+)}}/g, (_m, name) => options[name]),
    }),
}));
jest.mock('../Shared/ToastContext', () => ({
    useToast: () => ({
        showSuccessToast: jest.fn(),
        showErrorToast: jest.fn(),
    }),
}));
jest.mock('../Task/TaskList', () => ({
    __esModule: true,
    default: ({ tasks }: any) => (
        <ul>
            {tasks.map((task: any) => (
                <li key={task.uid}>{task.name}</li>
            ))}
        </ul>
    ),
}));
jest.mock('../Project/ProjectItem', () => ({
    __esModule: true,
    default: ({ project }: any) => <p>{project.name}</p>,
}));
jest.mock('../Project/useProjectCardActions', () => ({
    __esModule: true,
    default: () => ({ cardActions: {}, modals: null }),
}));

const someday = [{ name: 'Someday' }];

const respond = (tasks: unknown[], ok = true) => {
    global.fetch = jest.fn((url: string) =>
        Promise.resolve({
            ok,
            status: ok ? 200 : 500,
            json: async () => (String(url).includes('notes') ? [] : { tasks }),
        })
    ) as any;
};

const renderPage = () =>
    render(
        <MemoryRouter>
            <Someday />
        </MemoryRouter>
    );

describe('Someday page', () => {
    beforeEach(() => {
        useStore.getState().projectsStore.setProjects([]);
        mockFetchProjects.mockResolvedValue([]);
    });

    it('puts tasks with a date first, soonest first', async () => {
        const parked = { id: 7, uid: 'p7', name: 'Boat', tags: someday };
        mockFetchProjects.mockResolvedValue([
            parked,
            { id: 8, uid: 'p8', name: 'Active project', tags: [] },
        ]);
        const task = (uid: string, values: object) => ({
            uid,
            name: uid,
            status: 'not_started',
            tags: someday,
            ...values,
        });
        respond([
            task('later', { due_date: '2027-03-01' }),
            task('undated', {}),
            task('overdue', { due_date: '2026-01-01' }),
            task('project dated', {
                tags: [],
                project_id: 7,
                due_date: '2027-01-01',
            }),
            task('project undated', { tags: [], project_id: 7 }),
        ]);
        renderPage();

        const dated = await screen.findByTestId('someday-dated');
        expect(
            within(dated)
                .getAllByRole('listitem')
                .map((item) => item.textContent)
        ).toEqual(['overdue', 'project dated', 'later']);
        expect(dated).toHaveTextContent('1 overdue');
        expect(
            within(screen.getByTestId('someday-tasks'))
                .getAllByRole('listitem')
                .map((item) => item.textContent)
        ).toEqual(['undated']);
        const projects = screen.getByTestId('someday-projects');
        expect(within(projects).getByText('Boat')).toBeInTheDocument();
        expect(screen.queryByText('Active project')).not.toBeInTheDocument();
    });

    it('says what goes here when nothing is parked', async () => {
        respond([]);
        renderPage();
        expect(
            await screen.findByText('Nothing Parked in Someday')
        ).toBeInTheDocument();
    });

    it('offers to try again when loading fails', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => undefined);
        respond([], false);
        renderPage();
        await waitFor(() =>
            expect(screen.getByRole('alert')).toBeInTheDocument()
        );
        expect(screen.getByText('Try Again')).toBeInTheDocument();
    });
});
