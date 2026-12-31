import React, { useState, useEffect, useRef } from 'react';
import { useToast } from './components/Shared/ToastContext';
import OfflineNotice from './components/Shared/OfflineNotice';
import Notice, { NOTICE_ACTION } from './components/Shared/Notice';
import { Skeleton } from './components/Shared/Skeleton';
import { useTranslation } from 'react-i18next';
import UpgradeModal from './components/Billing/UpgradeModal';
import TrialBanner from './components/Billing/TrialBanner';
import { SidebarProvider } from './contexts/SidebarContext';
import Navbar from './components/Navbar';
import Breadcrumbs from './components/Shared/Breadcrumbs';
import CaptureHost from './components/Capture/CaptureHost';
import TaskPanelHost from './components/Task/TaskPanelHost';
import { openCapture } from './utils/captureUi';
import Sidebar from './components/Sidebar';
import PhoneBar from './components/PhoneBar';
import BrowsePage from './components/BrowsePage';
import AccountPage from './components/Account/AccountPage';
import { useNavMode } from './utils/navMode';
import './styles/tailwind.css';
import ProjectModal from './components/Project/ProjectModal';
import AreaModal from './components/Area/AreaModal';
import GoalModal from './components/Goal/GoalModal';
import HabitModal from './components/Habits/HabitModal';
import TagModal from './components/Tag/TagModal';
import PersonModal from './components/People/PersonModal';
import { Area } from './entities/Area';
import { Tag } from './entities/Tag';
import { Person } from './entities/Person';
import { Project } from './entities/Project';
import { User } from './entities/User';
import { useStore } from './store/useStore';
import { applyFocus, isFocusDangling, useFocus } from './utils/focus';
import { createArea, updateArea } from './utils/areasService';
import { createTag, updateTag } from './utils/tagsService';
import { createPerson, updatePerson } from './utils/peopleService';
import {
    fetchProjects,
    createProject,
    updateProject,
} from './utils/projectsService';
import { isAuthError } from './utils/authUtils';
import { useLocation, useNavigate } from 'react-router-dom';
import { TaskRowExpansionProvider } from './components/Task/TaskRow/TaskRowExpansionContext';
import { getApiPath } from './config/paths';
import { KeyboardShortcutsConfig } from './utils/keyboardShortcutsService';
import PhotoCredit from './components/Shared/PhotoCredit';
import {
    CONTENT_BACKGROUND_OVERLAY,
    contentBackgroundUrl,
    findContentBackground,
} from './constants/contentBackgrounds';

interface LayoutProps {
    currentUser: User;
    isDarkMode: boolean;
    setCurrentUser: React.Dispatch<React.SetStateAction<User | null>>;
    toggleDarkMode: () => void;
    children: React.ReactNode;
}

const Layout: React.FC<LayoutProps> = ({
    currentUser,
    setCurrentUser,
    isDarkMode,
    toggleDarkMode,
    children,
}) => {
    const { t } = useTranslation();
    const { showErrorToast } = useToast();
    const navigate = useNavigate();
    const location = useLocation();
    const isUpcomingView = location.pathname === '/upcoming';
    // Notes fill the content area edge to edge.
    const isNotesView = /^\/notes?(\/|$)/.test(location.pathname);
    // Pages remount on a path change so an expanded task row never carries
    // over. Notes stays mounted from one note to the next, so a pending
    // autosave and the editor focus survive the switch (#2072).
    const pageKey = isNotesView ? '/notes' : location.pathname;
    const { isOpen, setOpen } = useNavMode(
        location.pathname,
        currentUser.uid ?? currentUser.email
    );
    const [isPeeking, setPeeking] = useState(false);
    const isSidebarOpen = isOpen || isPeeking;
    const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
    const [isAreaModalOpen, setIsAreaModalOpen] = useState(false);
    const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
    const [isHabitModalOpen, setIsHabitModalOpen] = useState(false);
    const [isTagModalOpen, setIsTagModalOpen] = useState(false);
    const [isPersonModalOpen, setIsPersonModalOpen] = useState(false);

    const [selectedArea, setSelectedArea] = useState<Area | null>(null);
    const [selectedTag, setSelectedTag] = useState<Tag | null>(null);
    const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
    const [keyboardShortcuts, setKeyboardShortcuts] =
        useState<KeyboardShortcutsConfig | null>(null);

    // Fetch keyboard shortcuts from profile
    useEffect(() => {
        const fetchKeyboardShortcuts = async () => {
            try {
                const response = await fetch(getApiPath('profile'));
                if (response.ok) {
                    const data = await response.json();
                    if (data.keyboard_shortcuts) {
                        setKeyboardShortcuts(data.keyboard_shortcuts);
                    }
                }
            } catch (error) {
                console.error('Error fetching keyboard shortcuts:', error);
            }
        };
        fetchKeyboardShortcuts();
    }, []);

    const {
        notesStore: {
            notes,
            isLoading: isNotesLoading,
            isError: isNotesError,
            hasLoaded: hasNotesLoaded,
        },
        areasStore: {
            areas,
            isLoading: isAreasLoading,
            isError: isAreasError,
            hasLoaded: hasAreasLoaded,
        },
        tasksStore: {
            isLoading: isTasksLoading,
            isError: isTasksError,
            hasLoaded: hasTasksLoaded,
        },
        projectsStore: {
            projects,
            setProjects,
            isLoading: isProjectsLoading,
            isError: isProjectsError,
            hasLoaded: hasProjectsLoaded,
        },
        tagsStore: {
            tags,
            isLoading: isTagsLoading,
            isError: isTagsError,
            hasLoaded: hasTagsLoaded,
        },
    } = useStore();
    const contentBackground = findContentBackground(
        useStore((state) => state.userSettingsStore.contentBackground)
    );

    // A Focus pointing at a deleted area or project, or at a project that
    // left its area, is cleared once the lists it needs are loaded.
    const focus = useFocus();
    const haveAreas = useStore((state) => state.areasStore.hasLoaded);
    useEffect(() => {
        if (!focus || !haveAreas) return;
        if (focus.project_uid && projects.length === 0) return;
        if (isFocusDangling(focus, areas, projects)) {
            applyFocus(null).catch(() => undefined);
        }
    }, [focus, haveAreas, areas, projects]);
    const focusAreaId =
        areas.find((area) => area.uid === focus?.area_uid)?.id ?? null;

    // Task shortcuts and the sidebar's New > Task open the shared capture
    // box on Task. The navbar and phone buttons open it on Inbox.
    const openTaskModal = () => {
        openCapture('task');
    };

    useEffect(() => {
        // Load projects into global store if not already loaded
        const loadProjects = async () => {
            if (projects.length === 0 && !isProjectsLoading) {
                try {
                    const projectsData = await fetchProjects();
                    setProjects(projectsData);
                } catch (error) {
                    console.error('Failed to load projects in Layout:', error);
                }
            }
        };

        loadProjects();
    }, [projects.length, isProjectsLoading, setProjects]);

    useEffect(() => {
        // Load areas into global store if not already loaded
        const { hasLoaded, isLoading, loadAreas } =
            useStore.getState().areasStore;
        if (!hasLoaded && !isLoading) {
            loadAreas();
        }
    }, []);

    const openNewNote = () => {
        // Create notes in the Notes page editor instead of a modal: navigate
        // with a flag that Notes.tsx consumes to open a blank inline editor.
        navigate('/notes', { state: { newNote: Date.now() } });
    };

    const openProjectModal = () => {
        setIsProjectModalOpen(true);
    };

    const closeProjectModal = () => {
        setIsProjectModalOpen(false);
    };

    const openNewHabit = () => {
        setIsHabitModalOpen(true);
    };

    const closeHabitModal = () => {
        setIsHabitModalOpen(false);
    };

    const openAreaModal = (area: Area | null = null) => {
        setSelectedArea(area);
        setIsAreaModalOpen(true);
    };

    const closeAreaModal = () => {
        setIsAreaModalOpen(false);
        setSelectedArea(null);
    };

    const openGoalModal = () => {
        setIsGoalModalOpen(true);
    };

    const closeGoalModal = () => {
        setIsGoalModalOpen(false);
    };

    const openTagModal = (tag: Tag | null = null) => {
        setSelectedTag(tag);
        setIsTagModalOpen(true);
    };

    const closeTagModal = () => {
        setIsTagModalOpen(false);
        setSelectedTag(null);
    };

    const openPersonModal = (person: Person | null = null) => {
        setSelectedPerson(person);
        setIsPersonModalOpen(true);
    };

    const closePersonModal = () => {
        setIsPersonModalOpen(false);
        setSelectedPerson(null);
    };

    const handleSaveProject = async (projectData: Project) => {
        try {
            if (projectData.uid) {
                await updateProject(projectData.uid, projectData);
            } else {
                await createProject(projectData);
            }
            const projectsData = await fetchProjects();
            setProjects(projectsData);
            closeProjectModal();
        } catch (error: any) {
            console.error('Error saving project:', error);
            // Don't close modal if there's an auth error (user will be redirected)
            if (isAuthError(error)) {
                return;
            }
            closeProjectModal();
        }
    };

    const handleSaveArea = async (areaData: Partial<Area>) => {
        try {
            let result: Area;
            if (areaData.uid) {
                result = await updateArea(areaData.uid, areaData);
                // Update existing area in global store
                const currentAreas = useStore.getState().areasStore.areas;
                useStore
                    .getState()
                    .areasStore.setAreas(
                        currentAreas.map((area) =>
                            area.uid === result.uid ? result : area
                        )
                    );
            } else {
                result = await createArea(areaData);
                // Add new area to global store
                const currentAreas = useStore.getState().areasStore.areas;
                useStore
                    .getState()
                    .areasStore.setAreas([...currentAreas, result]);
            }
            closeAreaModal();
        } catch (error: any) {
            console.error('Error saving area:', error);
            // Don't close modal if there's an auth error (user will be redirected)
            if (isAuthError(error)) {
                return;
            }
            closeAreaModal();
        }
    };

    const handleSaveTag = async (tagData: Tag) => {
        try {
            let result: Tag;
            if (tagData.uid) {
                result = await updateTag(tagData.uid, tagData);
                // Update existing tag in global store
                const currentTags = useStore.getState().tagsStore.tags;
                useStore
                    .getState()
                    .tagsStore.setTags(
                        currentTags.map((tag) =>
                            tag.uid === result.uid ? result : tag
                        )
                    );
            } else {
                result = await createTag(tagData);
                // Add new tag to global store
                const currentTags = useStore.getState().tagsStore.tags;
                useStore.getState().tagsStore.setTags([...currentTags, result]);
            }
            closeTagModal();
        } catch (error: any) {
            console.error('Error saving tag:', error);
            // Don't close modal if there's an auth error (user will be redirected)
            if (isAuthError(error)) {
                return;
            }
            // Re-throw error so TagModal can handle it
            throw error;
        }
    };

    const handleSavePerson = async (personData: Partial<Person>) => {
        try {
            const currentPeople = useStore.getState().peopleStore.people;
            if (selectedPerson?.uid) {
                const { person: result } = await updatePerson(
                    selectedPerson.uid,
                    personData
                );
                // Update existing person in global store
                useStore
                    .getState()
                    .peopleStore.setPeople(
                        currentPeople.map((person) =>
                            person.uid === result.uid ? result : person
                        )
                    );
            } else {
                const { person: result } = await createPerson(
                    personData as Omit<
                        Person,
                        'id' | 'uid' | 'user_id' | 'created_at' | 'updated_at'
                    >
                );
                // Add new person to global store
                useStore
                    .getState()
                    .peopleStore.setPeople([...currentPeople, result]);
            }
            closePersonModal();
        } catch (error: any) {
            console.error('Error saving person:', error);
            // Don't close modal if there's an auth error (user will be redirected)
            if (isAuthError(error)) {
                return;
            }
            closePersonModal();
        }
    };

    // The page moves aside for the sidebar, which never covers it.
    const mainContentMarginLeft = isSidebarOpen
        ? 'phone:ml-[calc(var(--sidebar-width,240px)+12px)]'
        : 'phone:ml-[68px]';

    // Only show the full-screen loader for a store's *first* load. Once a
    // store has loaded once, subsequent background refreshes (e.g. a page
    // forcing a fresh fetch on remount) must not swap out `{children}` -
    // doing so unmounts the routed page mid-fetch, which re-triggers its
    // mount effect and refetches again, looping forever (issue #1427).
    // The same holds for a store's first load once the page is on screen:
    // a page opened from a link mounts, then Layout or the page starts
    // loading areas, and swapping the page out here made it fetch its data
    // a second time (#2022). So the loader only ever covers a page that has
    // not been shown yet.
    const pageShown = useRef(false);
    const isLoading =
        !pageShown.current &&
        ((isNotesLoading && !hasNotesLoaded) ||
            (isAreasLoading && !hasAreasLoaded) ||
            (isTasksLoading && !hasTasksLoaded) ||
            (isProjectsLoading && !hasProjectsLoaded) ||
            (isTagsLoading && !hasTagsLoaded));
    useEffect(() => {
        if (!isLoading) pageShown.current = true;
    });
    const isError =
        isNotesError ||
        isAreasError ||
        isTasksError ||
        isProjectsError ||
        isTagsError;

    // A failed load keeps the page and offers a retry here, instead of
    // replacing the whole app until a reload (#1936).
    const retryFailedLoads = () => {
        const state = useStore.getState();
        if (state.notesStore.isError) state.notesStore.loadNotes();
        if (state.areasStore.isError) state.areasStore.loadAreas(true);
        if (state.projectsStore.isError) state.projectsStore.loadProjects();
        if (state.tagsStore.isError) state.tagsStore.loadTags(true);
        if (state.tasksStore.isError) state.tasksStore.setError(false);
    };

    // The page fills the window. The sidebar and the top bar float over it, 6px
    // in from the edges; the bar ends 62px down, where fixed overlays (modals,
    // toasts, search) start.
    const background = contentBackground ? (
        <>
            <div
                aria-hidden="true"
                className="absolute inset-0 bg-cover bg-center"
                style={{
                    backgroundImage: `url(${contentBackgroundUrl(contentBackground)})`,
                }}
                data-testid="content-background"
            />
            <div
                aria-hidden="true"
                className={`absolute inset-0 ${CONTENT_BACKGROUND_OVERLAY}`}
            />
            <PhotoCredit
                background={contentBackground}
                className="absolute bottom-3 left-3"
            />
        </>
    ) : null;

    const accountProps = {
        currentUser,
        setCurrentUser,
        isDarkMode,
        toggleDarkMode,
    };
    const navProps = {
        openTaskModal,
        openProjectModal,
        onCreateNote: openNewNote,
        openAreaModal,
        openGoalModal,
        openTagModal,
        openPersonModal,
        openNewHabit,
        notes,
        areas,
        tags,
    };
    // Browse and Account are the phone bar's own pages. They need what the
    // sidebar needs, so they are drawn here and not by a route.
    const page =
        location.pathname === '/browse' ? (
            <BrowsePage
                {...navProps}
                currentUser={currentUser}
                isDarkMode={isDarkMode}
            />
        ) : location.pathname === '/account' ? (
            <AccountPage {...accountProps} />
        ) : (
            children
        );

    const renderShell = (
        panel: React.ReactNode,
        overlays?: React.ReactNode
    ) => (
        <div className={`min-h-screen ${isDarkMode ? 'dark' : ''}`}>
            <div className="relative h-screen overflow-hidden bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-100">
                {background}
                <Sidebar
                    {...navProps}
                    {...accountProps}
                    isOpen={isOpen}
                    setOpen={setOpen}
                    isPeeking={isPeeking}
                    setPeeking={setPeeking}
                    keyboardShortcuts={keyboardShortcuts}
                />
                <div
                    className={`relative flex h-full flex-col pt-[env(safe-area-inset-top)] transition-[margin] duration-emphasized ease-standard ${mainContentMarginLeft}`}
                >
                    <Navbar isDarkMode={isDarkMode} />
                    {panel}
                </div>
                <PhoneBar />
            </div>
            {overlays}
        </div>
    );

    if (isLoading) {
        return renderShell(<Skeleton kind="page" />);
    }

    return (
        <SidebarProvider isSidebarOpen={isSidebarOpen}>
            <UpgradeModal />
            {renderShell(
                <div className="relative flex flex-col flex-1 min-h-0 overflow-hidden">
                    <div
                        className={`relative flex-1 flex flex-col py-0 px-0 transition-all duration-300 ${
                            isNotesView ? 'pt-0' : 'pt-4'
                        } ${
                            isUpcomingView
                                ? 'md:px-6 lg:px-8'
                                : isNotesView
                                  ? ''
                                  : 'md:px-4'
                        } overflow-hidden`}
                    >
                        <div
                            className={`w-full h-full ${
                                isNotesView
                                    ? 'flex flex-col overflow-hidden'
                                    : 'overflow-auto'
                            } max-phone:pb-[calc(84px+env(safe-area-inset-bottom))]`}
                            data-page-scroll
                        >
                            <div className="mx-4 mb-3 flex flex-col gap-2 empty:hidden">
                                {isError && (
                                    <Notice
                                        severity="error"
                                        action={
                                            <button
                                                type="button"
                                                onClick={retryFailedLoads}
                                                className={NOTICE_ACTION}
                                            >
                                                {t('common.retry')}
                                            </button>
                                        }
                                    >
                                        {t('errors.somethingWentWrong')}
                                    </Notice>
                                )}
                                <OfflineNotice />
                                <TrialBanner />
                            </div>
                            <Breadcrumbs />
                            <TaskRowExpansionProvider key={pageKey}>
                                {page}
                            </TaskRowExpansionProvider>
                        </div>
                    </div>
                </div>,
                <>
                    {isProjectModalOpen && (
                        <ProjectModal
                            isOpen={isProjectModalOpen}
                            onClose={closeProjectModal}
                            onSave={handleSaveProject}
                            onDelete={async (projectUid) => {
                                try {
                                    const { deleteProject } =
                                        await import('./utils/projectsService');
                                    await deleteProject(projectUid);

                                    // Update global projects store
                                    const currentProjects =
                                        useStore.getState().projectsStore
                                            .projects;
                                    useStore
                                        .getState()
                                        .projectsStore.setProjects(
                                            currentProjects.filter(
                                                (p) => p.uid !== projectUid
                                            )
                                        );

                                    closeProjectModal();
                                } catch (error) {
                                    console.error(
                                        'Error deleting project:',
                                        error
                                    );
                                    showErrorToast(
                                        t(
                                            'errors.notDeleted',
                                            "Couldn't delete it. Try again."
                                        ),
                                        error
                                    );
                                }
                            }}
                            areas={areas}
                            defaultAreaId={focusAreaId}
                        />
                    )}

                    {isAreaModalOpen && (
                        <AreaModal
                            isOpen={isAreaModalOpen}
                            onClose={closeAreaModal}
                            onSave={handleSaveArea}
                            area={selectedArea}
                        />
                    )}

                    {isGoalModalOpen && (
                        <GoalModal
                            isOpen={isGoalModalOpen}
                            onClose={closeGoalModal}
                        />
                    )}

                    {isHabitModalOpen && (
                        <HabitModal
                            isOpen={isHabitModalOpen}
                            onClose={closeHabitModal}
                        />
                    )}

                    {isTagModalOpen && (
                        <TagModal
                            isOpen={isTagModalOpen}
                            onClose={closeTagModal}
                            onSave={handleSaveTag}
                            tag={selectedTag}
                        />
                    )}

                    {isPersonModalOpen && (
                        <PersonModal
                            person={selectedPerson}
                            onSave={handleSavePerson}
                            onClose={closePersonModal}
                        />
                    )}

                    <CaptureHost sidebarOpen={isSidebarOpen} />
                    <TaskPanelHost />
                </>
            )}
        </SidebarProvider>
    );
};

export default Layout;
