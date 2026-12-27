import React, { useEffect } from 'react';
import { Squares2X2Icon } from '@heroicons/react/24/outline';
import { Location } from 'react-router-dom';
import { Area } from '../../entities/Area';
import { useTranslation } from 'react-i18next';
import { useCan } from '../../hooks/useCan';
import { useSidebarSectionExpanded } from '../../hooks/useSidebarSectionExpanded';
import SidebarSection, { SidebarList, SidebarRow } from './SidebarSection';

interface SidebarAreasProps {
    handleNavClick: (path: string, title: string, icon: JSX.Element) => void;
    location: Location;
    isDarkMode: boolean;
    openAreaModal: (area: Area | null) => void;
    areas: Area[];
}

const getAreaPath = (area: Area) => {
    const slug = area.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    return `/area/${area.uid}-${slug}`;
};

const SidebarAreas: React.FC<SidebarAreasProps> = ({
    handleNavClick,
    location,
    openAreaModal,
    areas,
}) => {
    const { t } = useTranslation();
    const canCreateAreas = useCan('create_projects');
    const [isExpanded, setIsExpanded] = useSidebarSectionExpanded('areas');

    useEffect(() => {
        if (areas.some((area) => getAreaPath(area) === location.pathname)) {
            setIsExpanded(true);
        }
    }, [location.pathname, areas.length]);

    const isAreasPageActive = location.pathname === '/areas';

    const navigate = (area: Area) =>
        handleNavClick(
            getAreaPath(area),
            area.name,
            <Squares2X2Icon className="h-4 w-4 mr-2" />
        );

    return (
        <SidebarSection
            label={t('sidebar.areas')}
            Icon={Squares2X2Icon}
            active={isAreasPageActive}
            count={areas.length}
            onOpen={() =>
                handleNavClick(
                    '/areas',
                    'Areas',
                    <Squares2X2Icon className="h-5 w-5 mr-2" />
                )
            }
            addLabel={t('areas.addArea', 'Add Area')}
            onAdd={canCreateAreas ? () => openAreaModal(null) : undefined}
            canExpand={areas.length > 0}
            expanded={isExpanded}
            onToggle={() => setIsExpanded((v) => !v)}
        >
            <SidebarList>
                {areas.map((area) => (
                    <SidebarRow
                        key={area.uid}
                        label={area.name}
                        active={location.pathname === getAreaPath(area)}
                        onClick={() => navigate(area)}
                    />
                ))}
            </SidebarList>
        </SidebarSection>
    );
};

export default SidebarAreas;
