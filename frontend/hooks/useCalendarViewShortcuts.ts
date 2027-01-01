import { useEffect, useRef, useState } from 'react';
import { fetchProfile } from '../utils/profileService';
import {
    CALENDAR_VIEW_KEYS,
    CalendarKeyView,
    isInputElement,
} from '../utils/keyboardShortcutsService';

// The add box stays in the page while it is closed, with `hidden` on it.
const OPEN_LAYER = ['dialog', 'alertdialog', 'menu', 'listbox']
    .map((role) => `[role="${role}"]:not([hidden])`)
    .join(',');

// Letters typed on a focused select pick an option.
const takesLetters = (target: EventTarget | null) =>
    isInputElement(target) || target instanceof HTMLSelectElement;

/**
 * M, W and D switch the calendar between month, week and day.
 * Returns whether the keys are on, which follows the switch in
 * Account > Shortcuts.
 */
export const useCalendarViewShortcuts = (
    onView: (view: CalendarKeyView) => void
): boolean => {
    const [enabled, setEnabled] = useState(false);
    const onViewRef = useRef(onView);
    onViewRef.current = onView;

    useEffect(() => {
        let cancelled = false;
        fetchProfile()
            .then((profile) => profile?.keyboard_shortcuts?.enabled ?? true)
            .catch(() => true)
            .then((value) => {
                if (!cancelled) setEnabled(value);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (!enabled) return undefined;
        const onKeyDown = (event: KeyboardEvent) => {
            if (
                event.defaultPrevented ||
                event.repeat ||
                event.ctrlKey ||
                event.metaKey ||
                event.altKey ||
                event.shiftKey ||
                takesLetters(event.target)
            ) {
                return;
            }
            const match = CALENDAR_VIEW_KEYS.find(
                ({ key }) => key === event.key.toLowerCase()
            );
            if (!match || document.querySelector(OPEN_LAYER)) return;
            event.preventDefault();
            onViewRef.current(match.view);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [enabled]);

    return enabled;
};
