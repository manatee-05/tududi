import { isSomeday, toggledSomedayTags, withoutBuiltInTags } from '../someday';

describe('someday', () => {
    it('recognizes the tag in any case', () => {
        expect(isSomeday({ tags: [{ name: 'someday' }] })).toBe(true);
        expect(isSomeday({ tags: [{ name: 'Someday' }] })).toBe(true);
        expect(isSomeday({ tags: [{ name: 'work' }] })).toBe(false);
        expect(isSomeday({})).toBe(false);
        expect(isSomeday(null)).toBe(false);
    });

    it('adds and takes off the tag, leaving the others', () => {
        expect(toggledSomedayTags({ tags: [{ name: 'work' }] })).toEqual([
            'work',
            'Someday',
        ]);
        expect(
            toggledSomedayTags({
                tags: [{ name: 'someday' }, { name: 'work' }],
            })
        ).toEqual(['work']);
        expect(toggledSomedayTags({})).toEqual(['Someday']);
    });

    it('leaves Someday out of the tags people manage', () => {
        expect(
            withoutBuiltInTags([
                { name: 'Someday', tag_type: 'system' },
                { name: 'work', tag_type: 'user' },
                { name: 'someday' },
            ]).map((tag) => tag.name)
        ).toEqual(['work']);
    });
});
