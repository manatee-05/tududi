import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Task } from '../../entities/Task';
import { SURFACE } from '../../constants/colorPalette';
import { useStore } from '../../store/useStore';
import {
    formatAmount,
    habitAccentStyle,
    habitGoal,
    isHabitDoneForNow,
    isHabitForToday,
} from '../../utils/habitUtils';
import HabitCheckIn from '../Habits/HabitCheckIn';
import { useToast } from '../Shared/ToastContext';

interface TodayHabitsProps {
    // Habits picked for today are ticked in that list instead.
    pickedUids: string[];
}

const TodayHabits: React.FC<TodayHabitsProps> = ({ pickedUids }) => {
    const { t } = useTranslation();
    const { showErrorToast } = useToast();
    const { habits, loadHabits, logCompletion } = useStore(
        (state) => state.habitsStore
    );

    useEffect(() => {
        loadHabits();
    }, [loadHabits]);

    const today = habits.filter(
        (habit) =>
            habit.uid &&
            !pickedUids.includes(habit.uid) &&
            isHabitForToday(habit)
    );
    if (today.length === 0) return null;

    const checkIn = async (habit: Task, options?: { value?: number }) => {
        try {
            await logCompletion(habit.uid!, undefined, options);
        } catch {
            showErrorToast(
                t(
                    'habits.checkInError',
                    "Couldn't save the check-in. Try again."
                )
            );
        }
    };

    return (
        <section
            className="flex flex-col gap-2"
            aria-label={t('habits.title', 'Habits')}
            data-testid="today-habits"
        >
            <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400">
                {t('habits.title', 'Habits')}
            </h3>
            <ul className="flex flex-wrap gap-2">
                {today.map((habit) => {
                    const goal = habitGoal(habit);
                    const done = isHabitDoneForNow(habit);
                    return (
                        <li
                            key={habit.uid}
                            style={habitAccentStyle(habit)}
                            className={`flex min-h-[44px] max-w-full items-center gap-2 rounded-lg py-1 pl-3 pr-1.5 ${SURFACE.card}`}
                        >
                            <Link
                                to={`/habit/${habit.uid}`}
                                className={`min-w-0 truncate text-sm hover:underline ${
                                    done
                                        ? 'text-gray-500 dark:text-gray-400'
                                        : 'text-gray-900 dark:text-gray-100'
                                }`}
                            >
                                {habit.name}
                            </Link>
                            {goal > 1 && (
                                <span className="shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">
                                    {formatAmount(
                                        habit.habit_progress?.progress ?? 0
                                    )}
                                    /{formatAmount(goal)}
                                </span>
                            )}
                            <HabitCheckIn
                                habit={habit}
                                onCheckIn={(options) => checkIn(habit, options)}
                            />
                        </li>
                    );
                })}
            </ul>
        </section>
    );
};

export default TodayHabits;
