const { DataTypes } = require('sequelize');
const { uid } = require('../utils/uid');

// The Google account a user linked for their calendars. It has nothing to do
// with how they sign in.
module.exports = (sequelize) =>
    sequelize.define(
        'GoogleAccount',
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
            user_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                unique: true,
                references: { model: 'users', key: 'id' },
                onDelete: 'CASCADE',
            },
            google_sub: { type: DataTypes.STRING, allowNull: false },
            email: { type: DataTypes.STRING, allowNull: false },
            // Both tokens open the person's calendars, so they are encrypted
            // at rest and never returned by the API.
            refresh_token_encrypted: { type: DataTypes.TEXT, allowNull: false },
            access_token_encrypted: { type: DataTypes.TEXT, allowNull: true },
            access_token_expires_at: { type: DataTypes.DATE, allowNull: true },
            scopes: { type: DataTypes.TEXT, allowNull: false },
            // Google stopped accepting the refresh token: the person has to
            // link again. The copied events stay until they do or unlink.
            needs_relink: {
                type: DataTypes.BOOLEAN,
                allowNull: false,
                defaultValue: false,
            },
            calendars_synced_at: { type: DataTypes.DATE, allowNull: true },
        },
        { tableName: 'google_accounts' }
    );
