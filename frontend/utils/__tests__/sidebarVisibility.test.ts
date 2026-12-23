import { resolveVisibleSections } from '../sidebarLayout';

const alone = { hasCollaborators: false, calendarEnabled: false };

describe('resolveVisibleSections', () => {
    it('hides the pages for teams from someone working alone', () => {
        expect(resolveVisibleSections({}, alone)).toEqual({
            assignedToMe: false,
            roadmap: false,
            views: false,
            templates: false,
            access: false,
        });
        expect(
            resolveVisibleSections({}, { ...alone, hasCollaborators: true })
        ).toEqual({});
    });

    it('drops Upcoming when the calendar shows the same days', () => {
        expect(
            resolveVisibleSections({}, { ...alone, calendarEnabled: true })
                .upcomingTasks
        ).toBe(false);
    });

    it("keeps the person's own choices", () => {
        const visible = resolveVisibleSections(
            { roadmap: true, upcomingTasks: true, notes: false },
            { hasCollaborators: false, calendarEnabled: true }
        );
        expect(visible).toMatchObject({
            roadmap: true,
            upcomingTasks: true,
            notes: false,
            views: false,
        });
    });
});
