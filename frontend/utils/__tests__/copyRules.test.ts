import { readFileSync } from 'fs';
import { join } from 'path';

const read = (path: string) =>
    JSON.parse(readFileSync(join(process.cwd(), path), 'utf8'));

// The Copy rules of the Manatee Labs standard, checked over every English
// string in the app and its emails. See CONFORMANCE.md.
const strings: [string, string][] = [];
const collect = (node: object, path: string) => {
    Object.entries(node).forEach(([key, value]) => {
        const next = path ? `${path}.${key}` : key;
        if (typeof value === 'string') strings.push([next, value]);
        else if (value && typeof value === 'object') collect(value, next);
    });
};
collect(read('public/locales/en/translation.json'), '');
collect(read('backend/emails/locales/en/emails.json'), 'emails');

const offenders = (pattern: RegExp, allowed: string[] = []) =>
    strings
        .filter(([key, value]) => pattern.test(value) && !allowed.includes(key))
        .map(([key, value]) => `${key}: ${value}`);

describe('English copy', () => {
    it.each<[string, RegExp]>([
        ['dashes used as punctuation', /[—–]|\w - \w/],
        ['exclamation marks', /!/],
        ['emoji', /\p{Extended_Pictographic}/u],
        ['three dots typed as periods', /\.\.\./],
        [
            'filler and first person',
            /\b(please|oops|simply|successfully|seamless(ly)?|effortless(ly)?|leverage|we|we're|we'll|our)\b/i,
        ],
        ['errors without a next step', /\b(failed to|an error occurred)\b/i],
        ['My, where it should be Your', /^My [A-Z]|\b(Keep|Open|Delete) My\b/],
        ['Profile, for the whole account', /\bProfile( Settings| >|, )/],
        ['other words for sign in', /\blog(ged)?[- ]?(in|out)\b/i],
    ])('has no %s', (_name, pattern) => {
        expect(offenders(pattern)).toEqual([]);
    });
});
