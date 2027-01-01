'use strict';

const { getTaskStatusName, getTaskPriorityName } = require('./names');
const entitlements = require('../../services/entitlementsService');
const { buildTaskAttributes } = require('../tasks/core/builders');
const {
    getSafeTimezone,
    processDueDateForResponse,
    utcToUserTimeString,
} = require('../../utils/timezone-utils');
const repository = require('./repository');
const { ConnectError } = require('./errors');

const iso = (date) => (date ? new Date(date).toISOString() : null);

function serializeTask(task, user) {
    const timezone = getSafeTimezone(user.timezone);
    const project = task.Project;
    return {
        uid: task.uid,
        name: task.name,
        note: task.note || null,
        status: getTaskStatusName(task.status),
        priority: getTaskPriorityName(task.priority),
        due_date: processDueDateForResponse(task.due_date, timezone) || null,
        due_time: task.due_has_time
            ? utcToUserTimeString(task.due_date, timezone)
            : null,
        // A project someone else shared is theirs, so its name stays here.
        project:
            project && project.user_id === user.id
                ? { uid: project.uid, name: project.name }
                : null,
        tags: (task.Tags || []).map((tag) => tag.name).sort(),
        completed_at: iso(task.completed_at),
        created_at: iso(task.created_at),
        updated_at: iso(task.updated_at),
    };
}

async function listTasks(user, query) {
    const { rows, count } = await repository.listTasks(user.id, query);
    return {
        tasks: rows.map((task) => serializeTask(task, user)),
        pagination: {
            total: count,
            limit: query.limit,
            offset: query.offset,
            has_more: query.offset + rows.length < count,
        },
    };
}

async function getTask(user, uid) {
    const task = await repository.findTask(user.id, uid);
    // Someone else's task gets the same answer as one that does not exist.
    if (!task) {
        throw new ConnectError(404, 'not_found', 'There is no such task.');
    }
    return {
        ...serializeTask(task, user),
        subtasks: (task.Subtasks || []).map((subtask) => ({
            uid: subtask.uid,
            name: subtask.name,
            status: getTaskStatusName(subtask.status),
        })),
    };
}

async function createTask(user, input) {
    await entitlements.assertCanCreate(user.id, 'task');
    const { uid } = await repository.createTask(
        buildTaskAttributes(input, user.id, getSafeTimezone(user.timezone))
    );
    // Creating does not open up reading: the answer is what was sent, plus
    // where to find it.
    return serializeTask(await repository.findTask(user.id, uid), user);
}

module.exports = { listTasks, getTask, createTask };
