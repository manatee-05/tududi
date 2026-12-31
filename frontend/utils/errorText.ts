// Errors from the server and from failed requests often only name what
// failed. People also need to know what to do, so those get a next step.
// Messages that already have one, or that are not English, stay as they are.
export const errorText = (message: string): string => {
    // "Users could not be loaded." and "The account was not saved."
    if (
        /^[^.]+ (could not be|was not|were not) [^.]+\.$/.test(message.trim())
    ) {
        return `${message.trim()} Try again.`;
    }
    const match =
        /^(?:Failed to|Could not|Couldn't|Unable to|Cannot) (.+?)\.?$/s.exec(
            message.trim()
        );
    if (!match) return message;
    const what = match[1].replace(/^fetch /, 'load ');
    const hasNextStep = /[.;:,] /.test(what);
    return `Couldn't ${what}.${hasNextStep ? '' : ' Try again.'}`;
};
