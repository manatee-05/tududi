const { DataTypes } = require('sequelize');
const { uid } = require('../utils/uid');

// One calendar of a linked Google account. Every calendar is listed so the
// person can choose; only the selected ones have their events copied.
module.exports = (sequelize) => {
    const flag = (defaultValue) => ({
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue,
    });
    return sequelize.define(
        'GoogleCalendar',
        {
            id: {
                type: DataTypes.INTEGER,
                primaryKey: true,
                autoIncrement: true,
            },
            uid: {
                type: DataTypes.STRING,
                allowNull: false,
                unique: true,
                defaultValue: uid,
            },
            google_account_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                references: { model: 'google_accounts', key: 'id' },
                onDelete: 'CASCADE',
            },
            google_id: { type: DataTypes.STRING, allowNull: false },
            name: { type: DataTypes.STRING, allowNull: false },
            color: { type: DataTypes.STRING, allowNull: true },
            time_zone: { type: DataTypes.STRING, allowNull: true },
            // owner, writer, reader or freeBusyReader
            access_role: { type: DataTypes.STRING, allowNull: false },
            is_primary: flag(false),
            selected: flag(false),
            counts_as_busy: flag(true),
            is_default: flag(false),
            show_on_calendar: flag(true),
            sync_token: { type: DataTypes.TEXT, allowNull: true },
            last_synced_at: { type: DataTypes.DATE, allowNull: true },
            last_error: { type: DataTypes.TEXT, allowNull: true },
        },
        {
            tableName: 'google_calendars',
            indexes: [
                {
                    fields: ['google_account_id', 'google_id'],
                    name: 'google_calendars_account_id_google_id',
                    unique: true,
                },
            ],
        }
    );
};
