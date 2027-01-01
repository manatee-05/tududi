'use strict';

// Sent to a member an owner or admin added without a password, with the
// link that lets them join: with single sign-on when the server has it
// (`provider` is its name), else by setting a password.
module.exports = ({ t }, { url, expiryHours, provider = null }) => ({
    subject: t('memberInvite.subject'),
    blocks: [
        { p: t('memberInvite.intro') },
        {
            p: provider
                ? t('memberInvite.actionProvider', { provider })
                : t('memberInvite.action'),
        },
        {
            button: provider
                ? t('memberInvite.buttonProvider')
                : t('memberInvite.button'),
            url,
        },
        { p: t('common.copyLink') },
        { link: url },
        {
            p: t('memberInvite.expires', { count: expiryHours }),
            strong: true,
        },
    ],
});
