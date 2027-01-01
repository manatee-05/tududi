'use strict';

const { safeCreateTable } = require('../utils/migration-utils');

const INDEX = 'connect_tokens_user_provider';

// Encrypted refresh tokens for calling other Manatee ID projects. Purely
// additive.
module.exports = {
    async up(queryInterface, Sequelize) {
        await safeCreateTable(queryInterface, 'connect_tokens', {
            id: {
                type: Sequelize.INTEGER,
                primaryKey: true,
                autoIncrement: true,
            },
            user_id: {
                type: Sequelize.INTEGER,
                allowNull: false,
                references: { model: 'users', key: 'id' },
                onUpdate: 'CASCADE',
                onDelete: 'CASCADE',
            },
            provider_slug: { type: Sequelize.STRING, allowNull: false },
            refresh_token: { type: Sequelize.TEXT, allowNull: false },
            scopes: {
                type: Sequelize.JSON,
                allowNull: false,
                defaultValue: [],
            },
            created_at: { type: Sequelize.DATE, allowNull: false },
            updated_at: { type: Sequelize.DATE, allowNull: false },
        });

        const indexes = await queryInterface.showIndex('connect_tokens');
        if (!indexes.some((index) => index.name === INDEX)) {
            await queryInterface.addIndex(
                'connect_tokens',
                ['user_id', 'provider_slug'],
                { unique: true, name: INDEX }
            );
        }
    },

    async down(queryInterface) {
        await queryInterface.dropTable('connect_tokens');
    },
};
