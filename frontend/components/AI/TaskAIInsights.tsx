import React, {
    useState,
    useEffect,
    useRef,
    forwardRef,
    useImperativeHandle,
} from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
    ArrowPathIcon,
    ExclamationCircleIcon,
    LightBulbIcon,
    ArrowRightIcon,
    ExclamationTriangleIcon,
    InformationCircleIcon,
    ListBulletIcon,
    ArrowTopRightOnSquareIcon,
    LinkIcon,
    XMarkIcon,
} from '@heroicons/react/24/outline';
import { Task } from '../../entities/Task';
import { Project } from '../../entities/Project';
import {
    fetchTaskInsights,
    fetchCachedTaskInsights,
    updateTaskInsightsDismissed,
    TaskInsights,
    TaskInsightLink,
    TaskInsightsRequest,
} from '../../utils/aiAssistantService';
import TrialLockNotice from '../Billing/TrialLockNotice';
import { useTrialLock } from '../../hooks/useTrialStatus';

export interface TaskAIInsightsHandle {
    activate: () => void;
}

interface TaskAIInsightsProps {
    task: Task;
    project?: Project | null;
    onActiveChange?: (active: boolean) => void;
}

function safeHref(url: string): string {
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:'
            ? url
            : '#';
    } catch {
        return '#';
    }
}

const InsightCard: React.FC<{
    icon: React.ElementType;
    label: string;
    text: string;
    colorClass: string;
}> = ({ icon: Icon, label, text, colorClass }) => {
    return (
        <div
            className={`flex items-start gap-3 px-3 py-3 rounded-lg border ${colorClass}`}
        >
            <Icon className="h-4 w-4 flex-shrink-0 mt-0.5" />
            <div>
                <p className="text-[12px] font-semibold mb-1">{label}</p>
                <p className="text-sm leading-relaxed">{text}</p>
            </div>
        </div>
    );
};

const LinksCard: React.FC<{
    links: TaskInsightLink[];
    t: TFunction;
}> = ({ links, t }) => {
    return (
        <div
            className={`flex items-start gap-3 px-3 py-3 rounded-lg border bg-gray-50 dark:bg-gray-800/40 border-gray-100 dark:border-gray-700/50`}
        >
            <LinkIcon className="h-4 w-4 flex-shrink-0 mt-0.5 text-gray-400 dark:text-gray-500" />
            <div className="flex-1 min-w-0">
                <p className="text-[12px] font-semibold mb-2 text-gray-500 dark:text-gray-400">
                    {t('aiAssistant.suggestedLinks', 'Suggested links')}
                </p>
                <div className="flex flex-wrap gap-2">
                    {links.map((link, i) => (
                        <a
                            key={i}
                            href={safeHref(link.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:border-blue-300 dark:hover:border-blue-500 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                        >
                            {link.label}
                            <ArrowTopRightOnSquareIcon className="h-3 w-3 flex-shrink-0" />
                        </a>
                    ))}
                </div>
            </div>
        </div>
    );
};

const BreakdownCard: React.FC<{
    steps: string[];
    t: TFunction;
}> = ({ steps, t }) => {
    return (
        <div
            className={`flex items-start gap-3 px-3 py-3 rounded-lg border bg-green-50 dark:bg-green-900/10 border-green-100 dark:border-green-800/30 text-green-600 dark:text-green-400`}
        >
            <ListBulletIcon className="h-4 w-4 flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
                <p className="text-[12px] font-semibold mb-2">
                    {t('aiAssistant.taskBreakdown', 'How to approach it')}
                </p>
                <ol className="space-y-1.5">
                    {steps.map((step, i) => (
                        <li key={i} className="flex items-start gap-2">
                            <span className="flex-shrink-0 w-4 h-4 rounded-full bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 text-[12px] font-bold flex items-center justify-center leading-none mt-0.5">
                                {i + 1}
                            </span>
                            <span className="text-sm text-green-900 dark:text-green-100 leading-snug">
                                {step}
                            </span>
                        </li>
                    ))}
                </ol>
            </div>
        </div>
    );
};

const TaskAIInsights = forwardRef<TaskAIInsightsHandle, TaskAIInsightsProps>(
    ({ task, project, onActiveChange }, ref) => {
        const { t } = useTranslation();
        const [insights, setInsights] = useState<TaskInsights | null>(null);
        const [dismissed, setDismissed] = useState(false);
        const [isInitializing, setIsInitializing] = useState(true);
        const [isLoading, setIsLoading] = useState(false);
        const [error, setError] = useState<string | null>(null);
        const [lowContext, setLowContext] = useState(false);
        // On the trial the ✨ button opens a lock box instead of asking for
        // insights the plan would refuse.
        const aiLocked = useTrialLock('ai');
        const [showLock, setShowLock] = useState(false);

        const buildPayload = (): TaskInsightsRequest => ({
            taskUid: task.uid,
            taskName: task.name,
            taskNote: task.note || undefined,
            taskStatus: task.status,
            taskPriority: task.priority,
            taskDueDate: task.due_date || undefined,
            taskTags: task.tags?.map((tag) => tag.name) || [],
            subtaskCount: task.subtasks?.length || 0,
            projectName: project?.name || undefined,
            projectDescription: project?.description || undefined,
            projectStatus: project?.status || undefined,
            projectGoal: (project?.goal as any)?.title || undefined,
            projectArea: (project?.area as any)?.name || undefined,
        });

        const dismiss = () => {
            setDismissed(true);
            if (task.uid)
                updateTaskInsightsDismissed(task.uid, true).catch(() => {});
        };

        const show = () => {
            setDismissed(false);
            if (task.uid)
                updateTaskInsightsDismissed(task.uid, false).catch(() => {});
        };

        const generate = async () => {
            setDismissed(false);
            setIsLoading(true);
            setError(null);
            setInsights(null);
            setLowContext(false);
            try {
                const result = await fetchTaskInsights(buildPayload());
                setInsights(result);
            } catch (err: any) {
                setError(err?.message || t('aiAssistant.errorDefault'));
            } finally {
                setIsLoading(false);
            }
        };

        // Expose activate() to parent via ref for the header ✨ button
        useImperativeHandle(ref, () => ({
            activate: () => {
                if (aiLocked) {
                    setShowLock((open) => !open);
                    return;
                }
                if (isInitializing || isLoading) return;
                if (dismissed) {
                    show();
                } else if (insights || error) {
                    dismiss();
                } else {
                    generate();
                }
            },
        }));

        // Notify parent when the panel's active (expanded) state changes
        const prevActiveRef = useRef<boolean | null>(null);
        useEffect(() => {
            if (isInitializing) return;
            const isActive =
                !dismissed &&
                (!!insights || isLoading || !!error || lowContext);
            if (prevActiveRef.current !== isActive) {
                prevActiveRef.current = isActive;
                onActiveChange?.(isActive);
            }
        }, [dismissed, insights, isLoading, error, lowContext, isInitializing]);

        useEffect(() => {
            let cancelled = false;

            setInsights(null);
            setDismissed(false);
            setError(null);
            setLowContext(false);
            setIsLoading(false);
            setIsInitializing(true);

            const init = async () => {
                if (task.uid) {
                    try {
                        const cached = await fetchCachedTaskInsights(task.uid);
                        if (cancelled) return;
                        setIsInitializing(false);
                        if (cached) {
                            setInsights(cached);
                            setDismissed(cached.dismissed ?? false);
                        }
                    } catch {
                        if (cancelled) return;
                        setIsInitializing(false);
                    }
                } else {
                    setIsInitializing(false);
                }
            };

            init();
            return () => {
                cancelled = true;
            };
        }, [task.uid]);

        if (aiLocked) {
            return showLock ? <TrialLockNotice feature="ai" /> : null;
        }

        // Hide entirely when initializing, dismissed, or nothing to show yet
        if (
            isInitializing ||
            (dismissed && !isLoading) ||
            (!insights && !isLoading && !error)
        ) {
            return null;
        }

        // ── Expanded ───────────────────────────────────────────────────────
        return (
            <div className="rounded-lg shadow-sm bg-white dark:bg-gray-900 border-2 border-gray-50 dark:border-gray-800 overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-2 border-b border-gray-200 dark:border-gray-800">
                    <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-gray-700 dark:text-gray-400">
                            {t('aiAssistant.taskInsightsTitle', 'Suggestions')}
                        </span>
                        {insights && !isLoading && insights.generated_at && (
                            <span className="text-xs text-gray-400 dark:text-gray-500">
                                {new Date(
                                    insights.generated_at
                                ).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                })}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-1">
                        <button
                            onClick={generate}
                            disabled={isLoading}
                            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded bg-gray-50 dark:bg-gray-800/60 text-blue-600 dark:text-blue-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isLoading ? (
                                <>
                                    <ArrowPathIcon className="h-3 w-3 animate-spin" />
                                    {t('aiAssistant.generating')}
                                </>
                            ) : (
                                <>
                                    <ArrowPathIcon className="h-3 w-3" />
                                    {t('aiAssistant.regenerate')}
                                </>
                            )}
                        </button>
                        <button
                            onClick={dismiss}
                            disabled={isLoading}
                            title={t('common.close', 'Close')}
                            className="p-1 rounded text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <XMarkIcon className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="p-4 space-y-3">
                    {error && (
                        <div className="flex items-start gap-2 text-sm text-red-600 dark:text-red-400">
                            <ExclamationCircleIcon className="h-4 w-4 mt-0.5 flex-shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {lowContext && !isLoading && !insights && (
                        <div className="flex items-start gap-3 px-3 py-3 rounded-lg bg-yellow-50 dark:bg-yellow-900/10 border border-yellow-200 dark:border-yellow-800/30">
                            <InformationCircleIcon className="h-4 w-4 flex-shrink-0 mt-0.5 text-yellow-600 dark:text-yellow-400" />
                            <div>
                                <p className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                                    {t(
                                        'aiAssistant.lowContextTitle',
                                        'Not enough detail for a useful suggestion'
                                    )}
                                </p>
                                <p className="text-xs text-yellow-700 dark:text-yellow-300 mt-0.5">
                                    {t(
                                        'aiAssistant.lowContextHint',
                                        'Add a description, notes, tags or a project first. You can still continue.'
                                    )}
                                </p>
                                <button
                                    onClick={generate}
                                    className="mt-2 text-xs font-medium text-yellow-700 dark:text-yellow-300 underline underline-offset-2 hover:text-yellow-900 dark:hover:text-yellow-100"
                                >
                                    {t(
                                        'aiAssistant.generateAnyway',
                                        'Continue anyway'
                                    )}
                                </button>
                            </div>
                        </div>
                    )}

                    {isLoading && (
                        <div className="space-y-3 animate-pulse">
                            {[...Array(3)].map((_, i) => (
                                <div
                                    key={i}
                                    className="flex items-start gap-3 px-3 py-3 rounded-lg border border-gray-100 dark:border-gray-700/50"
                                >
                                    <div className="w-4 h-4 rounded-full bg-gray-200 dark:bg-gray-700 flex-shrink-0 mt-0.5" />
                                    <div className="flex-1 space-y-2">
                                        <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded w-1/4" />
                                        <div className="h-3 bg-gray-100 dark:bg-gray-700/60 rounded w-full" />
                                        <div className="h-3 bg-gray-100 dark:bg-gray-700/60 rounded w-4/5" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {insights && !isLoading && (
                        <>
                            {insights.insight && (
                                <InsightCard
                                    icon={LightBulbIcon}
                                    label={t(
                                        'aiAssistant.taskInsight',
                                        'About this task'
                                    )}
                                    text={insights.insight}
                                    colorClass="bg-gray-50 dark:bg-gray-800/60 border-gray-200 dark:border-gray-700 text-blue-500 dark:text-blue-400 [&_p:last-child]:text-gray-800 [&_p:last-child]:dark:text-gray-200"
                                />
                            )}
                            {insights.next_step && (
                                <InsightCard
                                    icon={ArrowRightIcon}
                                    label={t(
                                        'aiAssistant.taskNextStep',
                                        'Next step'
                                    )}
                                    text={insights.next_step}
                                    colorClass="bg-blue-50 dark:bg-blue-900/20 border-blue-100 dark:border-blue-800/40 text-blue-500 dark:text-blue-400 [&_p:last-child]:text-blue-900 [&_p:last-child]:dark:text-blue-100"
                                />
                            )}
                            {insights.breakdown &&
                                insights.breakdown.length > 0 && (
                                    <BreakdownCard
                                        steps={insights.breakdown}
                                        t={t}
                                    />
                                )}
                            {insights.links && insights.links.length > 0 && (
                                <LinksCard links={insights.links} t={t} />
                            )}
                            {insights.watch_out && (
                                <InsightCard
                                    icon={ExclamationTriangleIcon}
                                    label={t('aiAssistant.watchOut')}
                                    text={insights.watch_out}
                                    colorClass="bg-amber-50 dark:bg-amber-900/10 border-amber-100 dark:border-amber-800/30 text-amber-500 dark:text-amber-400 [&_p:last-child]:text-amber-900 [&_p:last-child]:dark:text-amber-200"
                                />
                            )}
                        </>
                    )}
                </div>
            </div>
        );
    }
);

TaskAIInsights.displayName = 'TaskAIInsights';

export default TaskAIInsights;
