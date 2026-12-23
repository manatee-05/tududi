const { DataTypes } = require('sequelize');

// A copy of one Google event: a single event, a repeating series, or one
// occurrence of a series that was changed or cancelled on its own. Google
// holds the original; this table can be emptied and filled again.
module.exports = (sequelize) =>
    sequelize.define(
        'GoogleEvent',
        {
            id: {
                type: DataTypes.INTEGER,
                primaryKey: true,
                autoIncrement: true,
            },
            google_calendar_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                references: { model: 'google_calendars', key: 'id' },
                onDelete: 'CASCADE',
            },
            google_id: { type: DataTypes.STRING(1024), allowNull: false },
            // The series this occurrence belongs to.
            series_google_id: {
                type: DataTypes.STRING(1024),
                allowNull: true,
            },
            is_series: {
                type: DataTypes.BOOLEAN,
                allowNull: false,
                defaultValue: false,
            },
            starts_at: { type: DataTypes.DATE, allowNull: true },
            ends_at: { type: DataTypes.DATE, allowNull: true },
            etag: { type: DataTypes.STRING, allowNull: true },
            // The parts of Google's event that Tasks shows or edits.
            data: { type: DataTypes.JSON, allowNull: false },
        },
        {
            tableName: 'google_events',
            indexes: [
                {
                    fields: ['google_calendar_id', 'google_id'],
                    name: 'google_events_calendar_id_google_id',
                    unique: true,
                },
            ],
        }
    );
