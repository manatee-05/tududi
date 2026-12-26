'use strict';

const { safeCreateTable, safeAddIndex } = require('../utils/migration-utils');

// Linked Google accounts, their calendars, and copies of the events in the
// calendars people chose. Purely additive.
module.exports = {
    async up(queryInterface, Sequelize) {
        const id = {
            type: Sequelize.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        };
        const uid = { type: Sequelize.STRING, allowNull: false, unique: true };
        const text = { type: Sequelize.TEXT, allowNull: true };
        const string = { type: Sequelize.STRING, allowNull: true };
        const date = { type: Sequelize.DATE, allowNull: true };
        const required = (type) => ({ ...type, allowNull: false });
        const flag = (defaultValue) => ({
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue,
        });
        const parent = (table) => ({
            type: Sequelize.INTEGER,
            allowNull: false,
            references: { model: table, key: 'id' },
            onDelete: 'CASCADE',
        });
        const timestamps = {
            created_at: required(date),
            updated_at: required(date),
        };

        await safeCreateTable(queryInterface, 'google_accounts', {
            id,
            uid,
            user_id: { ...parent('users'), unique: true },
            google_sub: required(string),
            email: required(string),
            refresh_token_encrypted: required(text),
            access_token_encrypted: text,
            access_token_expires_at: date,
            scopes: required(text),
            needs_relink: flag(false),
            calendars_synced_at: date,
            ...timestamps,
        });

        await safeCreateTable(queryInterface, 'google_calendars', {
            id,
            uid,
            google_account_id: parent('google_accounts'),
            google_id: required(string),
            name: required(string),
            color: string,
            time_zone: string,
            access_role: required(string),
            is_primary: flag(false),
            selected: flag(false),
            counts_as_busy: flag(true),
            is_default: flag(false),
            show_on_calendar: flag(true),
            sync_token: text,
            last_synced_at: date,
            last_error: text,
            ...timestamps,
        });
        await safeAddIndex(
            queryInterface,
            'google_calendars',
            ['google_account_id', 'google_id'],
            { name: 'google_calendars_account_id_google_id', unique: true }
        );

        await safeCreateTable(queryInterface, 'google_events', {
            id,
            google_calendar_id: parent('google_calendars'),
            google_id: { type: Sequelize.STRING(1024), allowNull: false },
            series_google_id: {
                type: Sequelize.STRING(1024),
                allowNull: true,
            },
            is_series: flag(false),
            starts_at: date,
            ends_at: date,
            etag: string,
            data: { type: Sequelize.JSON, allowNull: false },
            ...timestamps,
        });
        await safeAddIndex(
            queryInterface,
            'google_events',
            ['google_calendar_id', 'google_id'],
            { name: 'google_events_calendar_id_google_id', unique: true }
        );
    },

    async down(queryInterface) {
        await queryInterface.dropTable('google_events');
        await queryInterface.dropTable('google_calendars');
        await queryInterface.dropTable('google_accounts');
    },
};
