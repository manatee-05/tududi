import React from 'react';

// The color someone chose for an area, tag, person or goal, shown in front
// of its name. Without a color it draws nothing.
const ColorDot: React.FC<{ color?: string | null }> = ({ color }) =>
    color ? (
        <span
            className="h-2 w-2 flex-shrink-0 rounded-full"
            style={{ backgroundColor: color }}
            aria-hidden="true"
        />
    ) : null;

export default ColorDot;
