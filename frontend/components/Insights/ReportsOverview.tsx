import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpIcon, ArrowDownIcon } from '@heroicons/react/24/outline';
import { getApiPath } from '../../config/paths';
import { getDefaultHeaders } from '../../utils/authUtils';
import { fetchProjects } from '../../utils/projectsService';
import { Metrics } from '../../entities/Metrics';
import { Project } from '../../entities/Project';
import BurndownChart from './BurndownChart';
import LifeBalance from './LifeBalance';

type OverviewMetrics = Metrics & { tasks_overdue?: unknown[] };

const ACTIVE_PROJECT_STATUSES = ['planned', 'in_progress', 'waiting'];

const getCompletionTrend = (todayCount: number, metrics: OverviewMetrics) => {
    if (metrics.weekly_completions.length === 0) {
        return { direction: 'same', percentage: 0 };
    }
    const totalCompleted = metrics.weekly_completions.reduce(
        (sum, c) => sum + c.count,
        0
    );
    const averageCount = totalCompleted / 7;
    let percentage = 0;
    if (averageCount > 0) {
        percentage = Math.round(
            ((todayCount - averageCount) / averageCount) * 100
        );
    } else if (todayCount > 0) {
        percentage = 100;
    }
    if (todayCount > averageCount) {
        return { direction: 'up', percentage: Math.abs(percentage) };
    }
    if (todayCount < averageCount) {
        return { direction: 'down', percentage: Math.abs(percentage) };
    }
    return { direction: 'same', percentage: 0 };
};

interface StatTileProps {
    value: number;
    label: string;
    alert?: boolean;
    children?: React.ReactNode;
}

const StatTile: React.FC<StatTileProps> = ({
    value,
    label,
    alert = false,
    children,
}) => (
    <div className="flex flex-col justify-center rounded-lg bg-gray-50 p-3 dark:bg-gray-800">
        <div className="flex items-center gap-1.5">
            <span
                className={`text-2xl font-semibold leading-none tabular-nums ${
                    alert
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-gray-900 dark:text-white'
                }`}
            >
                {value}
            </span>
            {children}
        </div>
        <span className="mt-1.5 text-xs leading-tight text-gray-600 dark:text-gray-300">
            {label}
        </span>
    </div>
);

const TrendTip: React.FC<{ up: boolean; text: string }> = ({ up, text }) => (
    <div
        className="relative group/tip rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        tabIndex={0}
        role="img"
        aria-label={text}
    >
        {up ? (
            <ArrowUpIcon className="h-3 w-3 text-gray-500 dark:text-gray-400" />
        ) : (
            <ArrowDownIcon className="h-3 w-3 text-gray-500 dark:text-gray-400" />
        )}
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 text-xs text-white bg-gray-900 dark:bg-gray-700 rounded opacity-0 group-hover/tip:opacity-100 group-focus/tip:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-10">
            {text}
        </div>
    </div>
);

const ReportsOverview: React.FC = () => {
    const { t } = useTranslation();
    const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
    const [projects, setProjects] = useState<Project[]>([]);

    useEffect(() => {
        fetch(getApiPath('tasks/metrics'), {
            credentials: 'include',
            headers: getDefaultHeaders(),
        })
            .then((r) => (r.ok ? r.json() : null))
            .then(setMetrics)
            .catch(console.error);
        fetchProjects()
            .then(setProjects)
            .catch(() => setProjects([]));
    }, []);

    const activeProjects = useMemo(
        () =>
            projects.filter(
                (p) => p.status && ACTIVE_PROJECT_STATUSES.includes(p.status)
            ).length,
        [projects]
    );

    const dueToday = metrics?.tasks_due_today_count ?? 0;
    const overdue = metrics?.tasks_overdue?.length ?? 0;
    const completedToday = metrics?.tasks_completed_today_count ?? 0;
    const trend = metrics
        ? getCompletionTrend(completedToday, metrics)
        : { direction: 'same', percentage: 0 };

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
                <div className="bg-white dark:bg-gray-900 rounded-lg shadow p-4 flex flex-col">
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-white mb-3">
                        {t('dashboard.overview')}
                    </h3>
                    <div className="grid grid-cols-3 gap-2 flex-1 auto-rows-fr">
                        <StatTile
                            value={metrics?.total_open_tasks ?? 0}
                            label={t('tasks.total')}
                        />
                        <StatTile
                            value={metrics?.tasks_in_progress_count ?? 0}
                            label={t('tasks.inProgress')}
                        />
                        <StatTile
                            value={activeProjects}
                            label={t('projects.active')}
                        />
                        <StatTile
                            value={dueToday}
                            label={t('tasks.dueToday')}
                        />
                        <StatTile
                            value={overdue}
                            label={t('tasks.overdue', 'Overdue')}
                            alert={overdue > 0}
                        />
                        <StatTile
                            value={completedToday}
                            label={t('tasks.completedToday', 'Completed')}
                        >
                            {trend.direction === 'up' && (
                                <TrendTip
                                    up
                                    text={t(
                                        'dashboard.betterThanAverage',
                                        '{{percentage}}% more than average',
                                        { percentage: trend.percentage }
                                    )}
                                />
                            )}
                            {trend.direction === 'down' && (
                                <TrendTip
                                    up={false}
                                    text={t(
                                        'dashboard.worseThanAverage',
                                        '{{percentage}}% less than average',
                                        { percentage: trend.percentage }
                                    )}
                                />
                            )}
                        </StatTile>
                    </div>
                </div>
                <div className="lg:col-span-2 h-full">
                    <BurndownChart />
                </div>
            </div>

            <LifeBalance projects={projects} />
        </div>
    );
};

export default ReportsOverview;
