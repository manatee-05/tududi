import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Skeleton } from '../Shared/Skeleton';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckIcon } from '@heroicons/react/24/outline';
import {
    TASK_PANEL_DELETED_EVENT,
    TASK_PANEL_SAVED_EVENT,
} from '../../store/taskPanelStore';
import { getIntlLocale } from '../../utils/dateUtils';
import { useCreateTaskFromText } from '../../hooks/useCreateTaskFromText';
import {
    fetchWeeklyReview,
    finishWeeklyReview,
    WeeklyReview,
} from '../../utils/weeklyReviewService';
import Button from '../Shared/Button';
import { useToast } from '../Shared/ToastContext';
import {
    BalanceStep,
    GoalsStep,
    InboxStep,
    StalledStep,
    WaitingStep,
    WeekStep,
} from './ReviewSteps';

const STEPS = [
    'inbox',
    'stalled',
    'waiting',
    'balance',
    'week',
    'goals',
] as const;
type Step = (typeof STEPS)[number];

// Six short lists to go through once a week. The step is in the address, so
// coming back from the inbox or a project lands on the same one.
const WeeklyReviewPage: React.FC = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { showSuccessToast, showErrorToast } = useToast();
    const createTaskFromText = useCreateTaskFromText();
    const [searchParams, setSearchParams] = useSearchParams();
    const [review, setReview] = useState<WeeklyReview | null>(null);
    const [failed, setFailed] = useState(false);
    const [saving, setSaving] = useState(false);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const navRef = useRef<HTMLElement>(null);
    const moved = useRef(false);

    const step = STEPS.find((id) => id === searchParams.get('step')) ?? 'inbox';
    const index = STEPS.indexOf(step);

    const load = useCallback(async () => {
        try {
            setReview(await fetchWeeklyReview());
            setFailed(false);
        } catch {
            setFailed(true);
        }
    }, []);

    useEffect(() => {
        void load();
        const refresh = () => void load();
        window.addEventListener(TASK_PANEL_SAVED_EVENT, refresh);
        window.addEventListener(TASK_PANEL_DELETED_EVENT, refresh);
        return () => {
            window.removeEventListener(TASK_PANEL_SAVED_EVENT, refresh);
            window.removeEventListener(TASK_PANEL_DELETED_EVENT, refresh);
        };
    }, [load]);

    // Says the new step to screen readers, and not when the page opens.
    useEffect(() => {
        if (moved.current) headingRef.current?.focus();
    }, [step]);

    // On a phone the steps do not all fit beside each other.
    useEffect(() => {
        const nav = navRef.current;
        const current = nav?.querySelector<HTMLElement>('[aria-current]');
        if (nav && current) {
            nav.scrollLeft =
                current.offsetLeft -
                nav.offsetLeft -
                (nav.clientWidth - current.offsetWidth) / 2;
        }
    }, [step, review]);

    const go = (next: Step) => {
        moved.current = true;
        setSearchParams({ step: next }, { replace: true });
    };

    const addTask = async (projectId: number, name: string) => {
        try {
            await createTaskFromText(
                {
                    name,
                    project_id: projectId,
                    status: 'not_started',
                    completed_at: null,
                },
                () => load()
            );
            await load();
            return true;
        } catch {
            showErrorToast(
                t(
                    'weeklyReview.addTaskError',
                    "Couldn't add the task. Try again."
                )
            );
            return false;
        }
    };

    const finish = async () => {
        setSaving(true);
        try {
            await finishWeeklyReview();
            showSuccessToast(t('weeklyReview.finished', 'Review finished.'));
            navigate('/today');
        } catch {
            showErrorToast(
                t(
                    'weeklyReview.finishError',
                    "Couldn't save the review. Try again."
                )
            );
            setSaving(false);
        }
    };

    const text: Record<Step, { title: string; help: string }> = {
        inbox: {
            title: t('weeklyReview.inbox.title', 'Inbox'),
            help: t(
                'weeklyReview.inbox.help',
                'Turn each item into a task or a note, or delete it.'
            ),
        },
        stalled: {
            title: t('weeklyReview.stalled.title', 'Stalled Projects'),
            help: t(
                'weeklyReview.stalled.help',
                'Projects with no open task, or no change for two weeks. Add a next task, or close the project.'
            ),
        },
        waiting: {
            title: t('weeklyReview.waiting.title', 'Waiting'),
            help: t(
                'weeklyReview.waiting.help',
                'Things that depend on someone else. Is there anyone to remind?'
            ),
        },
        balance: {
            title: t('weeklyReview.balance.title', 'Areas'),
            help: t(
                'weeklyReview.balance.help',
                'Tasks finished in the last seven days, and what is still open.'
            ),
        },
        week: {
            title: t('weeklyReview.week.title', 'Week Ahead'),
            help: t(
                'weeklyReview.week.help',
                'Due dates and calendar events, starting today.'
            ),
        },
        goals: {
            title: t('weeklyReview.goals.title', 'Goals'),
            help: t(
                'weeklyReview.goals.help',
                'What moved, and what needs a task next week.'
            ),
        },
    };

    const counts: Partial<Record<Step, number>> = review
        ? {
              inbox: review.inbox.count,
              stalled: review.stalled.length,
              waiting:
                  review.waiting.tasks.length + review.waiting.projects.length,
              week: review.week.overdue.length,
          }
        : {};

    return (
        <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-4">
            <h1 className="text-2xl font-normal text-gray-900 dark:text-gray-100">
                {t('weeklyReview.title', 'Weekly Review')}
            </h1>
            <p className="mt-1 min-h-[1.25rem] text-sm text-gray-600 dark:text-gray-300">
                {review &&
                    [
                        t(
                            'weeklyReview.doneCount',
                            'Tasks finished in the last seven days: {{number}}.',
                            { number: review.done_count }
                        ),
                        review.last_reviewed_at &&
                            t(
                                'weeklyReview.lastReview',
                                'Last review: {{date}}.',
                                {
                                    date: new Date(
                                        review.last_reviewed_at
                                    ).toLocaleDateString(getIntlLocale(), {
                                        weekday: 'long',
                                        day: 'numeric',
                                        month: 'long',
                                    }),
                                }
                            ),
                    ]
                        .filter(Boolean)
                        .join(' ')}
            </p>

            <nav
                ref={navRef}
                aria-label={t('weeklyReview.steps', 'Review Steps')}
                className="mt-5 flex gap-1 overflow-x-auto pb-1"
            >
                {STEPS.map((id, position) => (
                    <button
                        key={id}
                        type="button"
                        aria-current={id === step ? 'step' : undefined}
                        onClick={() => go(id)}
                        className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition-colors ${
                            id === step
                                ? 'bg-blue-600 font-medium text-white'
                                : 'text-gray-700 hover:bg-gray-200/70 dark:text-gray-200 dark:hover:bg-gray-700'
                        }`}
                    >
                        {position < index && (
                            <CheckIcon className="h-4 w-4" aria-hidden="true" />
                        )}
                        {text[id].title}
                        {!!counts[id] && (
                            <span className="tabular-nums opacity-80">
                                {counts[id]}
                            </span>
                        )}
                    </button>
                ))}
            </nav>

            <section className="mt-6">
                <h2
                    ref={headingRef}
                    tabIndex={-1}
                    className="text-lg font-medium text-gray-900 focus:outline-none dark:text-gray-100"
                >
                    {text[step].title}
                </h2>
                <p className="mb-4 mt-1 text-sm text-gray-600 dark:text-gray-300">
                    {text[step].help}
                </p>
                {!review && !failed && <Skeleton kind="list" />}
                {!review && failed && (
                    <p
                        role="alert"
                        className="flex items-center gap-3 text-sm text-red-700 dark:text-red-400"
                    >
                        {t(
                            'weeklyReview.loadError',
                            "Couldn't load the review. Try again."
                        )}
                        <Button variant="secondary" onClick={() => void load()}>
                            {t('common.retry', 'Try Again')}
                        </Button>
                    </p>
                )}
                {review && (
                    <>
                        {step === 'inbox' && <InboxStep review={review} />}
                        {step === 'stalled' && (
                            <StalledStep review={review} onAddTask={addTask} />
                        )}
                        {step === 'waiting' && <WaitingStep review={review} />}
                        {step === 'balance' && <BalanceStep review={review} />}
                        {step === 'week' && <WeekStep review={review} />}
                        {step === 'goals' && <GoalsStep review={review} />}
                    </>
                )}
            </section>

            <div className="mt-8 flex justify-between">
                <Button
                    variant="secondary"
                    className="ring-1 ring-gray-900/10 dark:ring-white/10"
                    disabled={index === 0}
                    onClick={() => go(STEPS[index - 1])}
                >
                    {t('common.back', 'Back')}
                </Button>
                {index < STEPS.length - 1 ? (
                    <Button onClick={() => go(STEPS[index + 1])}>
                        {t('weeklyReview.nextStep', 'Next: {{step}}', {
                            step: text[STEPS[index + 1]].title,
                        })}
                    </Button>
                ) : (
                    <Button
                        onClick={() => void finish()}
                        disabled={saving || !review}
                    >
                        {t('weeklyReview.finish', 'Finish Review')}
                    </Button>
                )}
            </div>
        </div>
    );
};

export default WeeklyReviewPage;
