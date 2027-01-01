import { analyzeInboxText, InboxAnalysis } from './inboxService';

// The words that were read as the date, time or repeat.
export const datePhrases = (analysis: InboxAnalysis | null): string[] =>
    analysis?.parsed_date_phrases ??
    (analysis?.parsed_date_text ? [analysis.parsed_date_text] : []);

// A project is due on a day, so a time stays in its name instead of being
// lost. options are the ones analyzeInboxText takes.
export const analyzeProjectText = async (
    content: string,
    options: Parameters<typeof analyzeInboxText>[1] = {}
): Promise<InboxAnalysis> => {
    const analysis = await analyzeInboxText(content, options);
    if (!analysis?.parsed_due_time) return analysis;
    const plain = await analyzeInboxText(content, {
        ...options,
        parseDates: false,
    });
    return { ...analysis, cleaned_content: plain.cleaned_content };
};
