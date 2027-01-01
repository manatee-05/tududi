import { act, fireEvent } from '@testing-library/react';
import { format } from 'date-fns';

export const HOUR_HEIGHT = 60;

type Place = 'list' | 'nowhere' | { day: Date; at?: string | 'all-day' };

// jsdom has no layout, so the place under the pointer is put there by hand.
const putUnderPointer = (place: Place) => {
    const el = document.createElement('div');
    let y = 0;
    if (place === 'list') {
        el.dataset.drop = 'list';
    } else if (place !== 'nowhere') {
        el.dataset.date = format(place.day, 'yyyy-MM-dd');
        if (!place.at) el.dataset.drop = 'day';
        else if (place.at === 'all-day') el.dataset.drop = 'all-day';
        else {
            const [hour, minute] = place.at.split(':').map(Number);
            el.dataset.drop = 'time';
            el.dataset.hour = String(hour);
            const grid = document.createElement('div');
            grid.dataset.hourHeight = String(HOUR_HEIGHT);
            grid.appendChild(el);
            y = minute;
        }
    }
    document.elementsFromPoint = () => [el];
    return y;
};

export const pick = (start: (e: any) => void) =>
    act(async () =>
        start({
            button: 0,
            pointerType: 'mouse',
            clientX: 500,
            clientY: 0,
            target: document.body,
            currentTarget: document.body,
        })
    );

export const hold = (place: Place) => {
    const clientY = putUnderPointer(place);
    return act(async () => {
        fireEvent(window, pointer('pointermove', clientY));
    });
};

export const letGo = (place: Place) => {
    const clientY = putUnderPointer(place);
    return act(async () => {
        fireEvent(window, pointer('pointerup', clientY));
        // Browsers send a click right after.
        fireEvent.click(document.body);
    });
};

// jsdom has no PointerEvent either; the hook reads the same fields off this.
export const pointer = (type: string, clientY = 0) =>
    new MouseEvent(type, { clientX: 100, clientY, bubbles: true });

export const dragTo = async (start: (e: any) => void, place: Place) => {
    await pick(start);
    await hold(place);
    await letGo(place);
};
