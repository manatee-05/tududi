import React, { useEffect } from 'react';
import { Location } from 'react-router-dom';
import { FlagIcon } from '@heroicons/react/24/outline';
import { Goal } from '../../entities/Goal';
import { useTranslation } from 'react-i18next';
import { useStore } from '../../store/useStore';
import { createGoalUrl } from '../../utils/slugUtils';
import { useCan } from '../../hooks/useCan';
import { useSidebarSectionExpanded } from '../../hooks/useSidebarSectionExpanded';
import SidebarSection, { SidebarList, SidebarRow } from './SidebarSection';

interface SidebarGoalsProps {
    handleNavClick: (path: string, title: string, icon: JSX.Element) => void;
    location: Location;
    openGoalModal: () => void;
}

const SidebarGoals: React.FC<SidebarGoalsProps> = ({
    handleNavClick,
    location,
    openGoalModal,
}) => {
    const { t } = useTranslation();
    const canCreateGoals = useCan('create_projects');
    const [isExpanded, setIsExpanded] = useSidebarSectionExpanded('goals');

    const goals = useStore((state: any) => state.goalsStore.goals);
    const hasLoaded = useStore((state: any) => state.goalsStore.hasLoaded);
    const loadGoals = useStore((state: any) => state.goalsStore.loadGoals);

    useEffect(() => {
        if (!hasLoaded) loadGoals();
    }, [hasLoaded, loadGoals]);

    const isActive = (path: string) => location.pathname === path;

    const activeGoals = goals.filter((g: Goal) => g.status === 'active');

    useEffect(() => {
        if (
            activeGoals.some((g: Goal) => {
                const path = g.uid
                    ? createGoalUrl({ uid: g.uid, title: g.title })
                    : '/goals';
                return path === location.pathname;
            })
        ) {
            setIsExpanded(true);
        }
    }, [location.pathname, activeGoals.length]);

    return (
        <SidebarSection
            label={t('sidebar.goals', 'Goals')}
            Icon={FlagIcon}
            active={isActive('/goals')}
            count={activeGoals.length}
            onOpen={() =>
                handleNavClick(
                    '/goals',
                    t('sidebar.goals', 'Goals'),
                    <FlagIcon className="h-4 w-4 mr-2" />
                )
            }
            addLabel={t('goals.addGoal', 'Add Goal')}
            onAdd={canCreateGoals ? openGoalModal : undefined}
            canExpand={activeGoals.length > 0}
            expanded={isExpanded}
            onToggle={() => setIsExpanded((v) => !v)}
        >
            <SidebarList>
                {activeGoals.map((goal: Goal) => {
                    const goalPath = goal.uid
                        ? createGoalUrl({ uid: goal.uid, title: goal.title })
                        : '/goals';
                    return (
                        <SidebarRow
                            key={goal.uid ?? goal.id}
                            label={goal.title}
                            active={!!goal.uid && isActive(goalPath)}
                            onClick={() =>
                                handleNavClick(
                                    goalPath,
                                    goal.title,
                                    <FlagIcon className="h-4 w-4 mr-2" />
                                )
                            }
                        />
                    );
                })}
            </SidebarList>
        </SidebarSection>
    );
};

export default SidebarGoals;
