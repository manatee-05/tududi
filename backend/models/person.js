const { DataTypes } = require('sequelize');
const { uid } = require('../utils/uid');

module.exports = (sequelize) => {
    const Person = sequelize.define(
        'Person',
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
                references: {
                    model: 'users',
                    key: 'id',
                },
            },
            linked_user_id: {
                type: DataTypes.INTEGER,
                allowNull: true,
                defaultValue: null,
                references: {
                    model: 'users',
                    key: 'id',
                },
            },
            name: {
                type: DataTypes.STRING,
                allowNull: false,
            },
            relationship_type: {
                type: DataTypes.STRING,
                allowNull: true,
                defaultValue: 'other',
            },
            email: {
                type: DataTypes.STRING,
                allowNull: true,
            },
            phone: {
                type: DataTypes.STRING,
                allowNull: true,
            },
            notes: {
                type: DataTypes.TEXT,
                allowNull: true,
            },
            archived: {
                type: DataTypes.BOOLEAN,
                allowNull: false,
                defaultValue: false,
            },
            color: {
                type: DataTypes.STRING(20),
                allowNull: true,
            },
            // YYYY-MM-DD, or --MM-DD when the year is not known.
            birthday: {
                type: DataTypes.STRING(10),
                allowNull: true,
            },
            // The birthday the last reminder was about.
            birthday_reminded_for: {
                type: DataTypes.DATEONLY,
                allowNull: true,
            },
            // Set while the birthday is kept up to date from this contact.
            google_contact_id: {
                type: DataTypes.STRING,
                allowNull: true,
            },
        },
        {
            tableName: 'people',
            indexes: [
                { fields: ['user_id', 'archived'] },
                { fields: ['user_id', 'name'], unique: true },
                { fields: ['linked_user_id'] },
            ],
        }
    );

    return Person;
};
