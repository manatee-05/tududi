'use strict';

const {
    safeAddColumns,
    safeRemoveColumn,
} = require('../utils/migration-utils');

module.exports = {
    async up(queryInterface, Sequelize) {
        await safeAddColumns(queryInterface, 'people', [
            {
                // YYYY-MM-DD, or --MM-DD when the year is not known.
                name: 'birthday',
                definition: { type: Sequelize.STRING(10), allowNull: true },
            },
            {
                // The birthday the last reminder was about.
                name: 'birthday_reminded_for',
                definition: { type: Sequelize.DATEONLY, allowNull: true },
            },
            {
                // Set while the birthday is kept up to date from this contact.
                name: 'google_contact_id',
                definition: { type: Sequelize.STRING, allowNull: true },
            },
        ]);
        await safeAddColumns(queryInterface, 'users', [
            {
                name: 'birthday_reminder_days',
                definition: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 7,
                },
            },
        ]);
    },

    async down(queryInterface) {
        await safeRemoveColumn(
            queryInterface,
            'users',
            'birthday_reminder_days'
        );
        for (const column of [
            'google_contact_id',
            'birthday_reminded_for',
            'birthday',
        ]) {
            await safeRemoveColumn(queryInterface, 'people', column);
        }
    },
};
