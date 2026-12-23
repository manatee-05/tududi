import React, { useRef } from 'react';

const SLOT_MINUTES = 15;

interface ResizeHandleProps {
    hourHeight: number;
    // How many minutes the block has grown so far, in quarter hours.
    onPreview: (minutes: number) => void;
    onResize: (minutes: number) => void;
}

// The bottom edge of a block: dragging it makes the block longer or shorter.
// The dialog behind a click does the same for keyboard and touch.
const ResizeHandle: React.FC<ResizeHandleProps> = ({
    hourHeight,
    onPreview,
    onResize,
}) => {
    const from = useRef<number | null>(null);
    const minutesAt = (y: number) =>
        Math.round(
            (((y - (from.current ?? y)) / hourHeight) * 60) / SLOT_MINUTES
        ) * SLOT_MINUTES;

    return (
        <div
            aria-hidden="true"
            data-testid="resize-handle"
            className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize touch:hidden"
            // The block itself is draggable, which would move it instead.
            draggable
            onDragStart={(e) => {
                e.preventDefault();
                e.stopPropagation();
            }}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => {
                e.stopPropagation();
                from.current = e.clientY;
                e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => {
                if (from.current !== null) onPreview(minutesAt(e.clientY));
            }}
            onPointerUp={(e) => {
                if (from.current === null) return;
                const minutes = minutesAt(e.clientY);
                from.current = null;
                onPreview(0);
                if (minutes !== 0) onResize(minutes);
            }}
            onPointerCancel={() => {
                from.current = null;
                onPreview(0);
            }}
        />
    );
};

export default ResizeHandle;
