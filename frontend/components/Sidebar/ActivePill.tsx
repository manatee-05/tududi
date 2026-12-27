import React, { useLayoutEffect, useRef, useState } from 'react';

interface Box {
    top: number;
    left: number;
    width: number;
    height: number;
}

// The highlight behind the active item. It finds the item marked with
// aria-current inside its parent and glides there when the page changes. The
// parent has to be positioned, and the items need a position of their own to
// sit in front of it.
const ActivePill: React.FC<{ className?: string }> = ({ className = '' }) => {
    const ref = useRef<HTMLSpanElement>(null);
    const [box, setBox] = useState<Box | null>(null);

    useLayoutEffect(() => {
        const parent = ref.current?.parentElement;
        if (!parent) return undefined;
        const measure = () => {
            const active = parent.querySelector<HTMLElement>(
                '[aria-current="page"]'
            );
            if (!active) {
                setBox(null);
                return;
            }
            const item = active.getBoundingClientRect();
            // Scrolled out of sight inside its own list.
            const list = active.parentElement?.closest('.overflow-y-auto');
            if (list && parent.contains(list) && list !== parent) {
                const view = list.getBoundingClientRect();
                if (item.bottom > view.bottom + 1 || item.top < view.top - 1) {
                    setBox(null);
                    return;
                }
            }
            const frame = parent.getBoundingClientRect();
            const next = {
                top: item.top - frame.top,
                left: item.left - frame.left,
                width: item.width,
                height: item.height,
            };
            setBox((current) =>
                current &&
                current.top === next.top &&
                current.left === next.left &&
                current.width === next.width &&
                current.height === next.height
                    ? current
                    : next
            );
        };
        measure();
        const watcher = new MutationObserver(measure);
        watcher.observe(parent, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ['aria-current'],
        });
        const sizes =
            typeof ResizeObserver === 'undefined'
                ? null
                : new ResizeObserver(measure);
        sizes?.observe(parent);
        // Lists inside the sidebar scroll on their own.
        parent.addEventListener('scroll', measure, true);
        return () => {
            watcher.disconnect();
            sizes?.disconnect();
            parent.removeEventListener('scroll', measure, true);
        };
    }, []);

    return (
        <span
            ref={ref}
            aria-hidden="true"
            data-testid="active-pill"
            style={
                box
                    ? {
                          transform: `translate(${box.left}px, ${box.top}px)`,
                          width: box.width,
                          height: box.height,
                      }
                    : undefined
            }
            className={`pointer-events-none absolute left-0 top-0 rounded-item bg-blue-50 transition-[transform,width,height] duration-base ease-standard dark:bg-gray-700 ${box ? '' : 'hidden'} ${className}`}
        />
    );
};

export default ActivePill;
