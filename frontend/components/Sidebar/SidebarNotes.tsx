import React, { useEffect } from 'react';
import { Location } from 'react-router-dom';
import { BookOpenIcon } from '@heroicons/react/24/outline';
import { Note } from '../../entities/Note';
import { useTranslation } from 'react-i18next';
import { useStore } from '../../store/useStore';
import SidebarNotesTree from './SidebarNotesTree';
import { useSidebarSectionExpanded } from '../../hooks/useSidebarSectionExpanded';
import SidebarSection from './SidebarSection';

interface SidebarNotesProps {
    handleNavClick: (path: string, title: string, icon: JSX.Element) => void;
    location: Location;
    isDarkMode: boolean;
    onCreateNote: () => void;
    notes: Note[];
}

const SidebarNotes: React.FC<SidebarNotesProps> = ({
    handleNavClick,
    location,
    onCreateNote,
}) => {
    const { t } = useTranslation();
    const [isExpanded, setIsExpanded] = useSidebarSectionExpanded('notes');

    const notes = useStore((state) => state.notesStore.notes);
    const hasLoaded = useStore((state) => state.notesStore.hasLoaded);
    const loadNotes = useStore((state) => state.notesStore.loadNotes);

    const projectsHasLoaded = useStore(
        (state) => state.projectsStore.hasLoaded
    );
    const loadProjects = useStore((state) => state.projectsStore.loadProjects);

    useEffect(() => {
        if (!hasLoaded) {
            loadNotes();
        }
    }, [hasLoaded, loadNotes]);

    // The Notes page and Focus read projects from the store.
    useEffect(() => {
        if (!projectsHasLoaded) {
            loadProjects();
        }
    }, [projectsHasLoaded, loadProjects]);

    return (
        <SidebarSection
            label={t('sidebar.notes')}
            Icon={BookOpenIcon}
            active={location.pathname.startsWith('/notes')}
            count={notes.length}
            onOpen={() =>
                handleNavClick(
                    '/notes',
                    t('sidebar.notes'),
                    <BookOpenIcon className="h-4 w-4 mr-2" />
                )
            }
            addLabel={t('notes.addNote', 'Add Note')}
            onAdd={onCreateNote}
            canExpand={notes.length > 0}
            expanded={isExpanded}
            onToggle={() => setIsExpanded((v) => !v)}
        >
            <SidebarNotesTree
                notes={notes}
                location={location}
                handleNavClick={handleNavClick}
            />
        </SidebarSection>
    );
};

export default SidebarNotes;
