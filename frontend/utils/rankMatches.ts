const isNameChar = (char: string) => /[\p{L}\p{N}]/u.test(char);

// 0 the whole name, 1 its start, 2 the start of a later word, -1 no match.
// The middle of a word is no match, so "#work" does not offer "homework".
const score = (name: string, query: string): number => {
    if (name === query) return 0;
    if (name.startsWith(query)) return 1;
    let at = name.indexOf(query);
    while (at > 0) {
        if (!isNameChar(name.charAt(at - 1))) return 2;
        at = name.indexOf(query, at + 1);
    }
    return -1;
};

// Names for a suggestion list, best match first and then by name.
export const rankMatches = <T extends { name: string }>(
    items: T[],
    query: string,
    limit: number
): T[] => {
    const wanted = query.toLowerCase();
    return items
        .map((item) => ({
            item,
            rank: wanted ? score(item.name.toLowerCase(), wanted) : 1,
        }))
        .filter(({ rank }) => rank >= 0)
        .sort(
            (a, b) =>
                a.rank - b.rank ||
                a.item.name.localeCompare(b.item.name, undefined, {
                    sensitivity: 'base',
                })
        )
        .slice(0, limit)
        .map(({ item }) => item);
};
