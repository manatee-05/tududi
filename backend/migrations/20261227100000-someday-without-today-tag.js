'use strict';

// The built-in "today" tag is gone: due dates and the calendar say what is
// for today. The built-in "someday" tag stays and is written "Someday".
//
// Tasks, notes and projects that carried "today" keep everything else. A tag
// someone made themselves with that name in another case is left alone.
const JOIN_TABLES = [
    ['tasks_tags', 'task_id'],
    ['notes_tags', 'note_id'],
    ['projects_tags', 'project_id'],
];

const respell = (names) => [
    ...new Set(
        names.map((name) =>
            String(name).toLowerCase() === 'someday' ? 'Someday' : name
        )
    ),
];

module.exports = {
    async up(queryInterface) {
        const { sequelize } = queryInterface;
        await sequelize.transaction(async (transaction) => {
            const select = (sql, replacements = {}) =>
                sequelize.query(sql, {
                    replacements,
                    type: sequelize.QueryTypes.SELECT,
                    transaction,
                });
            const run = (sql, replacements = {}) =>
                sequelize.query(sql, { replacements, transaction });

            const todayOwners = new Set(
                (
                    await select(
                        `SELECT user_id FROM tags WHERE name = 'today' AND tag_type = 'system'`
                    )
                ).map((row) => row.user_id)
            );
            for (const [table] of JOIN_TABLES) {
                await run(
                    `DELETE FROM ${table} WHERE tag_id IN
                     (SELECT id FROM tags WHERE name = 'today' AND tag_type = 'system')`
                );
            }
            await run(
                `DELETE FROM tags WHERE name = 'today' AND tag_type = 'system'`
            );

            // One Someday tag per account: any other spelling is merged into
            // the built-in one, since the two always behaved the same.
            const somedayTags = await select(
                `SELECT id, user_id FROM tags WHERE LOWER(name) = 'someday'
                 ORDER BY user_id, (tag_type = 'system') DESC, id`
            );
            const keepers = new Map();
            for (const { id, user_id: userId } of somedayTags) {
                if (!keepers.has(userId)) {
                    keepers.set(userId, id);
                    continue;
                }
                const keeper = keepers.get(userId);
                for (const [table, owner] of JOIN_TABLES) {
                    await run(
                        `UPDATE ${table} SET tag_id = :keeper
                         WHERE tag_id = :id AND ${owner} NOT IN
                         (SELECT ${owner} FROM ${table} WHERE tag_id = :keeper)`,
                        { keeper, id }
                    );
                    await run(`DELETE FROM ${table} WHERE tag_id = :id`, {
                        id,
                    });
                }
                await run('DELETE FROM tags WHERE id = :id', { id });
            }
            for (const id of keepers.values()) {
                await run(
                    `UPDATE tags SET name = 'Someday', tag_type = 'system', pinned = FALSE
                     WHERE id = :id`,
                    { id }
                );
            }

            // Saved views and the Focus hold tag names. A view that asked for
            // "today" comes back empty, like one for any deleted tag. The
            // Focus narrows every list, so it lets go of the name.
            const views = await select(
                `SELECT id, tags FROM views WHERE tags ILIKE '%someday%'`
            );
            for (const view of views) {
                let names;
                try {
                    names = JSON.parse(view.tags);
                } catch {
                    continue;
                }
                if (!Array.isArray(names)) continue;
                await run('UPDATE views SET tags = :tags WHERE id = :id', {
                    tags: JSON.stringify(respell(names)),
                    id: view.id,
                });
            }
            const users = await select(
                `SELECT id, ui_settings::jsonb -> 'focus' AS focus FROM users
                 WHERE jsonb_typeof(ui_settings::jsonb -> 'focus' -> 'tags') = 'array'`
            );
            for (const user of users) {
                const tags = respell(user.focus.tags).filter(
                    (name) => name !== 'today' || !todayOwners.has(user.id)
                );
                const focus = { ...user.focus, tags };
                if (tags.length === 0) delete focus.tags;
                const empty =
                    !focus.area_uid && !focus.project_uid && !focus.tags;
                await run(
                    `UPDATE users SET ui_settings =
                     jsonb_set(ui_settings::jsonb, '{focus}', :focus::jsonb)::json
                     WHERE id = :id`,
                    { focus: JSON.stringify(empty ? null : focus), id: user.id }
                );
            }
        });
    },

    // Which items carried "today" is not kept, so only the name goes back.
    async down(queryInterface) {
        await queryInterface.sequelize.query(
            `UPDATE tags SET name = 'someday' WHERE name = 'Someday' AND tag_type = 'system'`
        );
    },
};
