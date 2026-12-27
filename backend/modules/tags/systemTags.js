'use strict';

// Parks a task or project for later. Every surface that treats parked work
// differently looks for this tag, so its name is the same for every account.
const SOMEDAY_TAG = 'Someday';

const SYSTEM_TAGS = [SOMEDAY_TAG];

// Tag names are matched exactly in the database. A system tag typed in any
// case ("someday") means the system tag, never a second one beside it.
function canonicalTagName(name) {
    if (typeof name !== 'string') return name;
    const lower = name.trim().toLowerCase();
    return SYSTEM_TAGS.find((tag) => tag.toLowerCase() === lower) ?? name;
}

async function seedSystemTagsForUser(userId, transaction) {
    const { Tag } = require('../../models');

    for (const name of SYSTEM_TAGS) {
        await Tag.findOrCreate({
            where: { user_id: userId, name },
            defaults: {
                name,
                user_id: userId,
                tag_type: 'system',
                pinned: false,
            },
            transaction,
        });
    }
}

module.exports = {
    SOMEDAY_TAG,
    SYSTEM_TAGS,
    canonicalTagName,
    seedSystemTagsForUser,
};
