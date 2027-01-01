import React, { useCallback, useEffect, useRef, useState } from 'react';

const SLOT_MINUTES = 15;
const DAY_MINUTES = 24 * 60;
// How far the mouse travels before a press becomes a drag.
const MOUSE_SLOP = 4;
// Touch scrolls the calendar, so there a drag starts by holding still.
const HOLD_MS = 350;
const HOLD_SLOP = 8;
// The grid scrolls while something is held this close to its edge.
const EDGE = 40;
const MAX_SCROLL_STEP = 14;

export interface DragItem {
    id: string;
    title: string;
}

// What is under the pointer. Places mark themselves with `data-drop`:
// an hour of a day ("time"), the All day row ("all-day"), a day of the month
// view ("day") and the list of tasks without work time ("list").
export type DropSpot =
    | { zone: 'time'; date: string; minute: number }
    | { zone: 'all-day' | 'day'; date: string }
    | { zone: 'list' };

export interface CalendarDrag {
    item: DragItem;
    spot: DropSpot | null;
}

const spotAt = (x: number, y: number, grabbedAt: number): DropSpot | null => {
    const place = document
        .elementsFromPoint(x, y)
        .find((el): el is HTMLElement => !!(el as HTMLElement).dataset?.drop);
    if (!place) return null;
    const { drop, date = '', hour } = place.dataset;
    if (drop === 'list') return { zone: 'list' };
    if (drop === 'all-day' || drop === 'day') return { zone: drop, date };
    const hourHeight = Number(
        place.closest<HTMLElement>('[data-hour-height]')?.dataset.hourHeight
    );
    const offset =
        (y - place.getBoundingClientRect().top - grabbedAt) / hourHeight;
    const minute =
        Number(hour) * 60 +
        Math.round((offset * 60) / SLOT_MINUTES) * SLOT_MINUTES;
    return {
        zone: 'time',
        date,
        minute: Math.max(0, Math.min(DAY_MINUTES - SLOT_MINUTES, minute)),
    };
};

const scrollAtEdge = (x: number, y: number): boolean => {
    const grid = document
        .elementsFromPoint(x, y)
        .find((el) => (el as HTMLElement).dataset?.hourHeight);
    if (!grid) return false;
    const { top, bottom } = grid.getBoundingClientRect();
    const depth =
        y < top + EDGE
            ? y - (top + EDGE)
            : y > bottom - EDGE
              ? y - (bottom - EDGE)
              : 0;
    const before = grid.scrollTop;
    grid.scrollTop += Math.round((depth / EDGE) * MAX_SCROLL_STEP);
    return grid.scrollTop !== before;
};

// Dragging on the calendar with pointer events. The browser's own drag and
// drop shows a loose copy and moves nothing until the drop; this reports the
// slot under the pointer as it changes, so the item can be drawn in it.
export const useCalendarDrag = (
    onDrop: (item: DragItem, spot: DropSpot) => void
) => {
    const [drag, setDrag] = useState<CalendarDrag | null>(null);
    // Follows the pointer without a render per move.
    const chipRef = useRef<HTMLDivElement | null>(null);
    const pointer = useRef({ x: 0, y: 0 });
    const latestDrop = useRef(onDrop);
    latestDrop.current = onDrop;
    const cancel = useRef<() => void>(() => undefined);

    useEffect(() => () => cancel.current(), []);

    const moveChip = () => {
        if (!chipRef.current) return;
        const { x, y } = pointer.current;
        chipRef.current.style.transform = `translate(${x + 12}px, ${y + 8}px)`;
    };

    const placeChip = useCallback((node: HTMLDivElement | null) => {
        chipRef.current = node;
        moveChip();
    }, []);

    const startDrag = useCallback(
        (e: React.PointerEvent, item: DragItem, grabbedAt = 0) => {
            if (e.button !== 0 || e.isPrimary === false) return;
            cancel.current();

            const byMouse = e.pointerType === 'mouse' || !e.pointerType;
            const from = { x: e.clientX, y: e.clientY };
            const pressed = e.target as HTMLElement;
            const pointerId = e.pointerId;
            let active = false;
            let spot: DropSpot | null = null;
            let spotKey = '';
            let frame = 0;
            let hold: ReturnType<typeof setTimeout> | undefined;
            pointer.current = from;

            const update = () => {
                const { x, y } = pointer.current;
                moveChip();
                spot = spotAt(x, y, grabbedAt);
                const key = JSON.stringify(spot);
                if (key === spotKey) return;
                spotKey = key;
                setDrag({ item, spot });
            };

            const tick = () => {
                if (scrollAtEdge(pointer.current.x, pointer.current.y)) {
                    update();
                }
                frame = requestAnimationFrame(tick);
            };

            const begin = () => {
                active = true;
                document.documentElement.classList.add('calendar-dragging');
                update();
                frame = requestAnimationFrame(tick);
            };

            const stop = () => {
                clearTimeout(hold);
                cancelAnimationFrame(frame);
                document.documentElement.classList.remove('calendar-dragging');
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                window.removeEventListener('pointercancel', stop);
                window.removeEventListener('blur', stop);
                window.removeEventListener('keydown', onKeyDown, true);
                window.removeEventListener('scroll', onScroll, true);
                window.removeEventListener('contextmenu', onContextMenu);
                pressed.removeEventListener('touchmove', onTouchMove);
                cancel.current = () => undefined;
                if (active) setDrag(null);
            };

            const onMove = (event: PointerEvent) => {
                if (event.pointerId !== pointerId) return;
                pointer.current = { x: event.clientX, y: event.clientY };
                if (!active) {
                    const moved = Math.hypot(
                        event.clientX - from.x,
                        event.clientY - from.y
                    );
                    if (!byMouse) {
                        if (moved > HOLD_SLOP) stop();
                        return;
                    }
                    if (moved < MOUSE_SLOP) return;
                    begin();
                    return;
                }
                update();
            };

            const onUp = (event: PointerEvent) => {
                if (event.pointerId !== pointerId) return;
                const wasActive = active;
                if (wasActive) {
                    pointer.current = { x: event.clientX, y: event.clientY };
                    update();
                }
                stop();
                if (!wasActive) return;
                swallowClick();
                if (spot) latestDrop.current(item, spot);
            };

            const onKeyDown = (event: KeyboardEvent) => {
                if (!active || event.key !== 'Escape') return;
                event.preventDefault();
                event.stopPropagation();
                swallowClick();
                stop();
            };
            const onScroll = () => {
                if (active) update();
            };
            const onContextMenu = (event: Event) => {
                if (active) event.preventDefault();
            };
            const onTouchMove = (event: TouchEvent) => {
                if (active) event.preventDefault();
            };

            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
            window.addEventListener('pointercancel', stop);
            window.addEventListener('blur', stop);
            window.addEventListener('keydown', onKeyDown, true);
            window.addEventListener('scroll', onScroll, true);
            window.addEventListener('contextmenu', onContextMenu);
            pressed.addEventListener('touchmove', onTouchMove, {
                passive: false,
            });
            if (!byMouse) hold = setTimeout(begin, HOLD_MS);
            cancel.current = stop;
        },
        []
    );

    return { drag, startDrag, placeChip };
};

// The item sits under the pointer when it is let go, so the browser follows
// a drag with a click on it. That click must not open the item.
const swallowClick = () => {
    const onClick = (event: Event) => {
        event.stopPropagation();
        event.preventDefault();
        done();
    };
    const done = () => {
        clearTimeout(timer);
        window.removeEventListener('click', onClick, true);
    };
    window.addEventListener('click', onClick, true);
    // It comes right away or, when the drop is over something else, not at all.
    const timer = setTimeout(done, 50);
};
