const { DataTypes } = require('sequelize');

// The refresh token for calling other Manatee ID projects for a user,
// encrypted (shared/crypto/secretCipher.js), with the scopes they allowed.
module.exports = (sequelize) =>
    sequelize.define(
        'ConnectToken',
        {
            id: {
                type: DataTypes.INTEGER,
                primaryKey: true,
                autoIncrement: true,
            },
            user_id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                references: { model: 'users', key: 'id' },
                onDelete: 'CASCADE',
            },
            provider_slug: {
                type: DataTypes.STRING,
                allowNull: false,
            },
            refresh_token: {
                type: DataTypes.TEXT,
                allowNull: false,
            },
            scopes: {
                type: DataTypes.JSON,
                allowNull: false,
                defaultValue: [],
            },
        },
        {
            tableName: 'connect_tokens',
            indexes: [
                {
                    unique: true,
                    fields: ['user_id', 'provider_slug'],
                    name: 'connect_tokens_user_provider',
                },
            ],
        }
    );
