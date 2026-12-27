import { Tag } from '../entities/Tag';

// Someday is stored as a built-in tag, but people see it as a place: it has
// its own page and stays out of the tag lists.
export const SOMEDAY_TAG = 'Someday';

export const isSomedayName = (name: string): boolean =>
    name.trim().toLowerCase() === SOMEDAY_TAG.toLowerCase();

export const isSomeday = (
    item: { tags?: Pick<Tag, 'name'>[] } | null | undefined
): boolean => item?.tags?.some((tag) => isSomedayName(tag.name)) ?? false;

// The tag names an item has after moving it into Someday, or out of it.
export const toggledSomedayTags = (item: {
    tags?: Pick<Tag, 'name'>[];
}): string[] => {
    const others = (item.tags ?? [])
        .map((tag) => tag.name)
        .filter((name) => !isSomedayName(name));
    return isSomeday(item) ? others : [...others, SOMEDAY_TAG];
};

export const withoutBuiltInTags = (tags: Tag[]): Tag[] =>
    tags.filter((tag) => tag.tag_type !== 'system' && !isSomedayName(tag.name));
