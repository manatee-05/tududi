import React, { useEffect } from 'react';
import { Location } from 'react-router-dom';
import { FolderIcon } from '@heroicons/react/24/outline';
import { useTranslation } from 'react-i18next';
import { useStore } from '../../store/useStore';
import { useCan } from '../../hooks/useCan';
import { Project } from '../../entities/Project';
import { useSidebarSectionExpanded } from '../../hooks/useSidebarSectionExpanded';
import SidebarSection, { SidebarList, SidebarRow } from './SidebarSection';

interface SidebarProjectsProps {
    handleNavClick: (path: string, title: string, icon: JSX.Element) => void;
    location: Location;
    isDarkMode: boolean;
    openProjectModal: () => void;
}

const getProjectPath = (project: Project) => {
    const slug = project.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    return `/project/${project.uid}-${slug}`;
};

const SidebarProjects: React.FC<SidebarProjectsProps> = ({
    handleNavClick,
    location,
    openProjectModal,
}) => {
    const { t } = useTranslation();
    const canCreateProjects = useCan('create_projects');
    const [isExpanded, setIsExpanded] = useSidebarSectionExpanded('projects');

    const projects = useStore((state) => state.projectsStore.projects);
    const hasLoaded = useStore((state) => state.projectsStore.hasLoaded);
    const loadProjects = useStore((state) => state.projectsStore.loadProjects);

    useEffect(() => {
        if (!hasLoaded) {
            loadProjects();
        }
    }, [hasLoaded, loadProjects]);

    const activeProjects = projects.filter(
        (p) => p.status !== 'done' && p.status !== 'cancelled'
    );

    useEffect(() => {
        if (
            activeProjects.some((p) => getProjectPath(p) === location.pathname)
        ) {
            setIsExpanded(true);
        }
    }, [location.pathname, activeProjects.length]);

    const isActive = (path: string) => location.pathname === path;

    const navigate = (project: Project) =>
        handleNavClick(
            getProjectPath(project),
            project.name,
            <FolderIcon className="h-4 w-4 mr-2" />
        );

    return (
        <SidebarSection
            label={t('sidebar.projects')}
            Icon={FolderIcon}
            active={isActive('/projects')}
            count={activeProjects.length}
            onOpen={() =>
                handleNavClick(
                    '/projects',
                    t('sidebar.projects'),
                    <FolderIcon className="h-4 w-4 mr-2" />
                )
            }
            addLabel={t('projects.addProject', 'Add Project')}
            onAdd={canCreateProjects ? openProjectModal : undefined}
            canExpand={activeProjects.length > 0}
            expanded={isExpanded}
            onToggle={() => setIsExpanded((v) => !v)}
        >
            <SidebarList>
                {activeProjects.map((project) => (
                    <SidebarRow
                        key={project.uid}
                        label={project.name}
                        active={isActive(getProjectPath(project))}
                        onClick={() => navigate(project)}
                    />
                ))}
            </SidebarList>
        </SidebarSection>
    );
};

export default SidebarProjects;
