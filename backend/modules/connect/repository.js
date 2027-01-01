'use strict';

const { Op } = require('sequelize');
const { Task, Project, Tag } = require('../../models');
const taskRepository = require('../tasks/repository');

// The columns that leave the app. Nothing else is loaded, so a new column on
// tasks is not shared by accident.
const ATTRIBUTES = [
    'id',
    'uid',
    'name',
    'note',
    'status',
    'priority',
    'due_date',
    'due_has_time',
    'completed_at',
    'created_at',
    'updated_at',
];

const INCLUDE = [
    { model: Project, attributes: ['uid', 'name', 'user_id'], required: false },
    { model: Tag, attributes: ['name'], through: { attributes: [] } },
];

const CLOSED = [Task.STATUS.DONE, Task.STATUS.ARCHIVED, Task.STATUS.CANCELLED];

// The user's own tasks only. What someone else shared with them stays out:
// that person has not agreed to pass it on to another project. Habits are
// stored as tasks and are left out as well.
const ownTasks = (userId) => ({ user_id: userId, habit_mode: false });

function listTasks(userId, { status, project_uid, limit, offset }) {
    const where = {
        ...ownTasks(userId),
        parent_task_id: null,
        recurring_parent_id: null,
    };
    if (status === 'open') where.status = { [Op.notIn]: CLOSED };
    if (status === 'done') {
        where.status = { [Op.in]: [Task.STATUS.DONE, Task.STATUS.ARCHIVED] };
    }

    const include = project_uid
        ? [
              {
                  ...INCLUDE[0],
                  where: { uid: project_uid, user_id: userId },
                  required: true,
              },
              INCLUDE[1],
          ]
        : INCLUDE;

    return Task.findAndCountAll({
        attributes: ATTRIBUTES,
        where,
        include,
        order: [
            ['due_date', 'ASC NULLS LAST'],
            ['id', 'ASC'],
        ],
        distinct: true,
        limit,
        offset,
    });
}

function findTask(userId, uid) {
    return Task.findOne({
        attributes: ATTRIBUTES,
        where: { ...ownTasks(userId), uid },
        include: [
            ...INCLUDE,
            {
                model: Task,
                as: 'Subtasks',
                attributes: ['uid', 'name', 'status', 'order', 'created_at'],
                where: ownTasks(userId),
                required: false,
                separate: true,
                order: [
                    ['order', 'ASC NULLS FIRST'],
                    ['created_at', 'ASC'],
                ],
            },
        ],
    });
}

module.exports = {
    listTasks,
    findTask,
    createTask: (attributes) => taskRepository.create(attributes),
};
