import type { SidebarVisibleSections } from '../components/Profile/types';

export const DEFAULT_LINK_ORDER = [
    'inbox',
    'today',
    'upcomingTasks',
    'calendar',
    'allTasks',
    'someday',
    'assignedToMe',
    'everyone',
    'roadmap',
] as const;

export const DEFAULT_SECTION_ORDER = [
    'favorites',
    'projects',
    'areas',
    'goals',
    'notes',
    'tags',
    'people',
    'habits',
    'views',
    'boards',
    'insights',
] as const;

// Templates and Access sit in a fixed group at the bottom of the sidebar:
// they can be switched off but not moved.
export const FIXED_BOTTOM_ITEMS = ['templates', 'access'] as const;

// Off until switched on, for someone who shares nothing with anyone. They
// all stay one click away in the app launcher.
const HIDDEN_WHEN_ALONE = [
    'assignedToMe',
    'roadmap',
    'views',
    'templates',
    'access',
] as const;

// What the sidebar shows: the person's own choices, and the defaults for
// whatever they never switched.
export const resolveVisibleSections = (
    saved: SidebarVisibleSections,
    {
        hasCollaborators,
        calendarEnabled,
    }: { hasCollaborators: boolean; calendarEnabled: boolean }
): SidebarVisibleSections => {
    const defaults: SidebarVisibleSections = {};
    if (!hasCollaborators) {
        for (const id of HIDDEN_WHEN_ALONE) defaults[id] = false;
    }
    // The calendar's agenda view covers the same days.
    if (calendarEnabled) defaults.upcomingTasks = false;
    return { ...defaults, ...saved };
};

export type SidebarLinkId = (typeof DEFAULT_LINK_ORDER)[number];
export type SidebarSectionId = (typeof DEFAULT_SECTION_ORDER)[number];

// Keeps the saved order for the ids that still exist, drops unknown or
// repeated ones, and puts any id the saved order does not know about at the
// end, so a newly added item never disappears for existing users.
export const resolveOrder = <T extends string>(
    saved: unknown,
    defaults: readonly T[]
): T[] => {
    const known = new Set<string>(defaults);
    const result: T[] = [];
    if (Array.isArray(saved)) {
        for (const id of saved) {
            if (
                typeof id === 'string' &&
                known.has(id) &&
                !result.includes(id as T)
            ) {
                result.push(id as T);
            }
        }
    }
    for (const id of defaults) {
        if (!result.includes(id)) result.push(id);
    }
    return result;
};

export const sortByOrder = <T extends { id: string }>(
    items: T[],
    order: readonly string[]
): T[] => {
    const position = new Map(order.map((id, index) => [id, index]));
    return [...items].sort(
        (a, b) =>
            (position.get(a.id) ?? order.length) -
            (position.get(b.id) ?? order.length)
    );
};

export type SidebarGroupId = 'organize' | 'track' | 'favorites';

// The labelled groups below the first links. People order the sections inside
// a group; the groups themselves stay put, so the sidebar, the rail and the
// Browse page on phones always read the same.
export const SIDEBAR_GROUPS: readonly {
    id: SidebarGroupId;
    sections: readonly SidebarSectionId[];
}[] = [
    {
        id: 'organize',
        sections: [
            'projects',
            'areas',
            'goals',
            'notes',
            'tags',
            'people',
            'views',
        ],
    },
    { id: 'track', sections: ['habits', 'boards', 'insights'] },
    { id: 'favorites', sections: ['favorites'] },
];

export const groupSections = (order: readonly string[]) =>
    SIDEBAR_GROUPS.map((group) => ({
        id: group.id,
        sections: order.filter((id): id is SidebarSectionId =>
            (group.sections as readonly string[]).includes(id)
        ),
    }));
