import React, { useEffect, useMemo } from 'react';
import { Location } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UserGroupIcon } from '@heroicons/react/24/outline';
import { Person } from '../../entities/Person';
import { useStore } from '../../store/useStore';
import { useCan } from '../../hooks/useCan';
import { useSidebarSectionExpanded } from '../../hooks/useSidebarSectionExpanded';
import SidebarSection, { SidebarList, SidebarRow } from './SidebarSection';

interface SidebarPeopleProps {
    handleNavClick: (path: string, title: string, icon: JSX.Element) => void;
    location: Location;
    openPersonModal: (person: Person | null) => void;
}

const getPersonPath = (person: Person) => `/person/${person.uid}`;

const SidebarPeople: React.FC<SidebarPeopleProps> = ({
    handleNavClick,
    location,
    openPersonModal,
}) => {
    const { t } = useTranslation();
    const canCreatePeople = useCan('create_people');
    const [isExpanded, setIsExpanded] = useSidebarSectionExpanded('people');

    const people = useStore((state) => state.peopleStore.people);
    const hasLoaded = useStore((state) => state.peopleStore.hasLoaded);
    const loadPeople = useStore((state) => state.peopleStore.loadPeople);

    useEffect(() => {
        if (!hasLoaded) {
            loadPeople();
        }
    }, [hasLoaded, loadPeople]);

    const sortedPeople = useMemo(
        () => [...people].sort((a, b) => a.name.localeCompare(b.name)),
        [people]
    );

    useEffect(() => {
        if (
            sortedPeople.some(
                (person) => getPersonPath(person) === location.pathname
            )
        ) {
            setIsExpanded(true);
        }
    }, [location.pathname, sortedPeople.length]);

    const isActive = (path: string) => location.pathname === path;

    const navigate = (person: Person) =>
        handleNavClick(
            getPersonPath(person),
            person.name,
            <UserGroupIcon className="h-4 w-4 mr-2" />
        );

    return (
        <SidebarSection
            label={t('sidebar.people', 'People')}
            Icon={UserGroupIcon}
            active={isActive('/people')}
            count={sortedPeople.length}
            onOpen={() =>
                handleNavClick(
                    '/people',
                    t('sidebar.people', 'People'),
                    <UserGroupIcon className="h-4 w-4 mr-2" />
                )
            }
            addLabel={t('people.addPerson', 'Add Person')}
            onAdd={canCreatePeople ? () => openPersonModal(null) : undefined}
            canExpand={sortedPeople.length > 0}
            expanded={isExpanded}
            onToggle={() => setIsExpanded((v) => !v)}
        >
            <SidebarList>
                {sortedPeople.map((person) => (
                    <SidebarRow
                        key={person.uid}
                        label={person.name}
                        active={isActive(getPersonPath(person))}
                        onClick={() => navigate(person)}
                    />
                ))}
            </SidebarList>
        </SidebarSection>
    );
};

export default SidebarPeople;
