'use strict';

const { Task, sequelize } = require('../../../models');
const { Op } = require('sequelize');
const { SOMEDAY_TAG } = require('../../tags/systemTags');

const CLOSED_STATUSES = [
    Task.STATUS.DONE,
    Task.STATUS.ARCHIVED,
    Task.STATUS.CANCELLED,
];

async function fetchSomedayIds(joinTable, ownerColumn, userId) {
    const rows = await sequelize.query(
        `SELECT DISTINCT ${ownerColumn} AS owner_id FROM ${joinTable}
         JOIN tags ON ${joinTable}.tag_id = tags.id
         WHERE LOWER(tags.name) = LOWER(:name) AND tags.user_id = :userId`,
        {
            replacements: { name: SOMEDAY_TAG, userId },
            type: sequelize.QueryTypes.SELECT,
        }
    );
    return rows.map((row) => row.owner_id);
}

// Tasks that carry the Someday tag themselves.
async function fetchSomedayTaskIds(userId) {
    return fetchSomedayIds('tasks_tags', 'task_id', userId);
}

// Tasks that carry the tag, plus every task in a project that does.
async function fetchSomedayExcludedTaskIds(userId) {
    const directTaskIds = await fetchSomedayTaskIds(userId);
    const projectIds = await fetchSomedayIds(
        'projects_tags',
        'project_id',
        userId
    );
    if (projectIds.length === 0) return directTaskIds;

    const projectTasks = await Task.findAll({
        where: { project_id: { [Op.in]: projectIds } },
        attributes: ['id'],
        raw: true,
    });
    return [...new Set([...directTaskIds, ...projectTasks.map((t) => t.id)])];
}

// Finished work is no longer parked, so 'exclude' keeps it: a completed
// Someday task still shows among completed tasks.
async function somedayCondition(userId, mode) {
    const ids = await fetchSomedayExcludedTaskIds(userId);
    if (mode === 'only') return { id: { [Op.in]: ids } };
    // Sequelize drops an empty NOT IN, which would leave only the closed
    // statuses of the OR below.
    if (ids.length === 0) return {};
    return {
        [Op.or]: [
            { id: { [Op.notIn]: ids } },
            { status: { [Op.in]: CLOSED_STATUSES } },
        ],
    };
}

module.exports = {
    fetchSomedayTaskIds,
    fetchSomedayExcludedTaskIds,
    somedayCondition,
};
