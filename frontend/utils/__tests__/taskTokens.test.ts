import { analyzeInboxText } from '../inboxService';
import { resolveTaskTokens, tokenChanges, undoDates } from '../taskTokens';

jest.mock('../inboxService', () => ({
    ...jest.requireActual('../inboxService'),
    analyzeInboxText: jest.fn(),
}));
const analyze = analyzeInboxText as jest.Mock;

const analysis = (fields = {}) => ({
    parsed_tags: [],
    parsed_projects: [],
    cleaned_content: 'Call mom',
    parsed_due_date: null,
    parsed_due_time: null,
    parsed_date_phrases: [],
    parsed_recurrence: null,
    parsed_assignee: null,
    parsed_area: null,
    ...fields,
});
const tomorrow = analysis({
    parsed_due_date: '2026-09-26',
    parsed_due_time: '15:00',
    parsed_date_phrases: ['tomorrow at 3pm'],
});

describe('task name tokens', () => {
    beforeEach(() => analyze.mockReset());

    it('sets the due date and time', async () => {
        analyze.mockResolvedValue(tomorrow);
        const resolved = await resolveTaskTokens(
            'Call mom tomorrow at 3pm',
            [],
            []
        );
        expect(tokenChanges('', resolved, []).changes).toEqual({
            name: 'Call mom',
            due_date: '2026-09-26',
            due_time: '15:00',
        });
    });

    it('does not read a date that was already in the name', async () => {
        analyze
            .mockResolvedValueOnce(
                analysis({
                    cleaned_content: 'Plan dinner party',
                    parsed_due_date: '2026-09-27',
                    parsed_date_phrases: ['Sunday'],
                })
            )
            .mockResolvedValueOnce(
                analysis({ cleaned_content: 'Plan Sunday dinner party' })
            );
        const resolved = await resolveTaskTokens(
            'Plan Sunday dinner party',
            [],
            [],
            [],
            { previousName: 'Plan Sunday dinner' }
        );
        expect(analyze).toHaveBeenLastCalledWith(
            'Plan Sunday dinner party',
            expect.objectContaining({ ignoreDatePhrases: ['Sunday'] })
        );
        expect(resolved).toMatchObject({
            name: 'Plan Sunday dinner party',
            dueDate: null,
        });
    });

    it('keeps a project or area that does not exist in the name', async () => {
        analyze.mockResolvedValue(
            analysis({
                parsed_projects: ['New Home'],
                parsed_area: { uid: null, name: 'Garden' },
            })
        );
        expect(
            await resolveTaskTokens('Call mom +"New Home" ~Garden', [], [])
        ).toMatchObject({ name: 'Call mom +"New Home" ~Garden' });
    });

    it('puts the name, due date and repeat back', async () => {
        analyze.mockResolvedValueOnce({
            ...tomorrow,
            parsed_recurrence: { recurrence_type: 'daily' },
        });
        const resolved = await resolveTaskTokens('text', [], []);
        analyze.mockResolvedValueOnce(
            analysis({ cleaned_content: 'Call mom tomorrow at 3pm' })
        );
        expect(
            await undoDates('Call mom tomorrow at 3pm', resolved!, {
                due_date: '2026-09-20',
            })
        ).toMatchObject({
            name: 'Call mom tomorrow at 3pm',
            due_date: '2026-09-20',
            due_time: null,
            recurrence_type: 'none',
        });
    });
});
