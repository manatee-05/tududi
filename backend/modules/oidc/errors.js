'use strict';

// Errors whose message is safe to show on the login page. Anything else that
// goes wrong during the OIDC flow (discovery failures, IdP error descriptions,
// database errors) is logged and reported to the user as a generic failure,
// so the callback URL cannot be used to put arbitrary text on the login page.
class OidcUserError extends Error {
    constructor(message) {
        super(message);
        this.name = 'OidcUserError';
    }
}

const GENERIC_AUTH_ERROR = 'Authentication failed. Try again.';

function toUserMessage(error, fallback = GENERIC_AUTH_ERROR) {
    return error instanceof OidcUserError ? error.message : fallback;
}

// Shown to someone who signs in for the first time while the admin keeps
// "Let anyone create an account" off.
const NEEDS_INVITATION =
    'You need an invitation to join Tasks. Ask the person who runs this server to invite you.';
// With OIDC_AUTO_PROVISION=false only connected sign-ins get in.
const NOT_CONNECTED =
    'No Tasks account is connected to this sign-in. Sign in with your password and connect it under Account, or ask for an invitation.';
const USE_INVITATION_LINK =
    'Open the link in your invitation email to join. Ask for a new invitation if it has expired.';
const INVITATION_INVALID =
    'This invitation does not work any more. Ask the person who sent it for a new one.';
const IDENTITY_TAKEN =
    'This sign-in already belongs to another Tasks account. Use a different one, or sign in to that account.';

module.exports = {
    NEEDS_INVITATION,
    NOT_CONNECTED,
    USE_INVITATION_LINK,
    INVITATION_INVALID,
    IDENTITY_TAKEN,
    OidcUserError,
    GENERIC_AUTH_ERROR,
    toUserMessage,
};
