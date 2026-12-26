'use strict';

// Accounts were created with these three switched on, which reads the same as
// having chosen them. Without the stored default they follow the sidebar's own
// (see resolveVisibleSections); an item someone switched off stays off.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.query(`
            UPDATE users
            SET sidebar_settings = jsonb_set(
                sidebar_settings::jsonb,
                '{visibleSections}',
                (
                    SELECT COALESCE(jsonb_object_agg(key, value), '{}'::jsonb)
                    FROM jsonb_each(sidebar_settings::jsonb -> 'visibleSections')
                    WHERE NOT (
                        key IN ('upcomingTasks', 'assignedToMe', 'everyone')
                        AND value = 'true'::jsonb
                    )
                )
            )::json
            WHERE jsonb_typeof(sidebar_settings::jsonb -> 'visibleSections') = 'object'
        `);
    },

    async down() {
        // Nothing to restore: a missing choice means the default.
    },
};
