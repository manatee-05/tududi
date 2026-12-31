import { errorText } from '../errorText';

describe('errorText', () => {
    it.each([
        ['Failed to fetch tasks', "Couldn't load tasks. Try again."],
        ['Could not save the task.', "Couldn't save the task. Try again."],
        [
            'Could not save. Your text is still here.',
            "Couldn't save. Your text is still here.",
        ],
        ["Couldn't save it. Try again.", "Couldn't save it. Try again."],
        ['Choose a later date.', 'Choose a later date.'],
        ['Name already in use', 'Name already in use'],
    ])('%s', (message, expected) => {
        expect(errorText(message)).toBe(expected);
    });
});
