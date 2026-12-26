'use strict';

// Work time on the calendar. A block of work time is a day plan item with a
// start time, so the calendar and the Today planner always show the same
// thing. These routes read a run of days and change one block at a time.

const moment = require('moment-timezone');
const { Task } = require('../../models');
const repository = require('./repository');
const service = require('./service');
const permissionsService = require('../../services/permissionsService');
const scopeService = require('../../services/scopeService');
const {
    getSafeTimezone,
    getCurrentDateInTimezone,
    getDayBoundsInUTC,
    processDueDateForResponse,
} = require('../../utils/timezone-utils');
const { ValidationError } = require('../../shared/errors');

const MAX_RANGE_DAYS = 62;
const UNSCHEDULED_LIMIT = 200;
const CLOSED_STATUSES = [Task.STATUS.DONE, Task.STATUS.ARCHIVED];

function requireDate(value, name) {
    if (
        typeof value !== 'string' ||
        !moment(value, 'YYYY-MM-DD', true).isValid()
    ) {
        throw new ValidationError(`${name} must be a YYYY-MM-DD date`);
    }
    return value;
}

function parseRange(from, to) {
    requireDate(from, 'from');
    requireDate(to, 'to');
    const days = moment.utc(to).diff(moment.utc(from), 'days');
    if (days < 0) throw new ValidationError('to must not be before from');
    if (days >= MAX_RANGE_DAYS) {
        throw new ValidationError(
            `A range covers at most ${MAX_RANGE_DAYS} days`
        );
    }
    return { from, to };
}

function serializeTask(task, timezone) {
    return {
        uid: task.uid,
        name: task.name,
        status: task.status,
        priority: task.priority,
        due_date: processDueDateForResponse(task.due_date, timezone),
        estimated_minutes: task.estimated_minutes,
        project: task.Project
            ? { uid: task.Project.uid, name: task.Project.name }
            : null,
    };
}

async function scopeWhereFor(user, query) {
    return scopeService.taskScopeWhere(
        await scopeService.resolveScope(query, user.id)
    );
}

// Every block between two dates. A scope leaves out the blocks outside it,
// but `busy` still lists their hours, so nothing gets dropped on top of them.
async function getWorkBlocks(user, query) {
    const timezone = getSafeTimezone(user.timezone);
    const { from, to } = parseRange(query.from, query.to);
    const items = await repository.findTimedItemsBetween(user.id, from, to);
    const ids = [...new Set(items.map((item) => item.task_id))];
    const visibleWhere = await permissionsService.ownershipOrPermissionWhere(
        'task',
        user.id
    );
    const [visible, scopeWhere, completions] = await Promise.all([
        repository.findTasksForCalendar({ id: ids }, visibleWhere),
        scopeWhereFor(user, query),
        repository.findCompletionsBetween(
            ids,
            getDayBoundsInUTC(from, timezone).start,
            getDayBoundsInUTC(to, timezone).end
        ),
    ]);
    const byId = new Map(visible.map((task) => [task.id, task]));
    const inScope = scopeWhere
        ? new Set(
              (
                  await repository.findTasksForCalendar(
                      { id: ids },
                      visibleWhere,
                      scopeWhere
                  )
              ).map((task) => task.id)
          )
        : null;
    const completedOn = new Set(
        completions.map(
            (row) =>
                `${row.task_id}|${moment
                    .tz(row.completed_at, timezone)
                    .format('YYYY-MM-DD')}`
        )
    );

    // Finishing a recurring task moves the same row on to its next due date,
    // so its status alone would show the finished block as still to do.
    const isDone = (task, date) => {
        if (CLOSED_STATUSES.includes(task.status)) return true;
        if (!completedOn.has(`${task.id}|${date}`)) return false;
        if (task.habit_mode) return true;
        return (
            !!task.due_date &&
            processDueDateForResponse(task.due_date, timezone) > date
        );
    };

    const blocks = [];
    const busy = [];
    items.forEach((item) => {
        const task = byId.get(item.task_id);
        if (!task) return;
        const slot = {
            date: item.date,
            task_uid: task.uid,
            start_minute: item.start_minute,
            duration_minutes: item.duration_minutes,
        };
        busy.push(slot);
        if (inScope && !inScope.has(task.id)) return;
        blocks.push({
            ...slot,
            done: isDone(task, item.date),
            task: serializeTask(task, timezone),
        });
    });
    return { blocks, busy };
}

const toInput = (item) => ({
    task_uid: item.task_uid,
    start_minute: item.start_minute,
    duration_minutes: item.duration_minutes,
});

// Adds a block or changes its time. from_date moves it off another day.
async function setWorkBlock(user, date, taskUid, body = {}) {
    requireDate(date, 'date');
    if (body.start_minute === undefined || body.start_minute === null) {
        throw new ValidationError('start_minute is required');
    }
    const fromDate = body.from_date
        ? requireDate(body.from_date, 'from_date')
        : date;

    const { plan } = await service.getPlan(user, date);
    const items = plan?.items || [];
    const current = items.find((item) => item.task_uid === taskUid);
    const next = {
        task_uid: taskUid,
        start_minute: body.start_minute,
        duration_minutes: body.duration_minutes ?? current?.duration_minutes,
    };
    const saved = await service.replaceItems(
        user,
        date,
        current
            ? items.map((item) => (item === current ? next : toInput(item)))
            : [...items.map(toInput), next]
    );
    if (fromDate !== date) await removeWorkBlock(user, fromDate, taskUid);

    const item = saved.plan.items.find((i) => i.task_uid === taskUid);
    return { date, ...toInput(item) };
}

// Takes the task off that day's plan. The task itself stays as it is.
async function removeWorkBlock(user, date, taskUid) {
    requireDate(date, 'date');
    const { plan } = await service.getPlan(user, date);
    const items = plan?.items || [];
    if (items.some((item) => item.task_uid === taskUid)) {
        await service.replaceItems(
            user,
            date,
            items.filter((item) => item.task_uid !== taskUid).map(toInput)
        );
    }
    return { date, task_uid: taskUid };
}

// Open tasks of mine with no work time from today on, soonest due first.
async function getUnscheduled(user, query) {
    const timezone = getSafeTimezone(user.timezone);
    const today = getCurrentDateInTimezone(timezone);
    const [visibleWhere, myWork, scopeWhere, scheduledIds] = await Promise.all([
        permissionsService.ownershipOrPermissionWhere('task', user.id),
        permissionsService.myWorkWhere(user.id),
        scopeWhereFor(user, query),
        repository.findTaskIdsWithTimeFrom(user.id, today),
    ]);
    const tasks = await repository.findUnscheduledTasks(
        [visibleWhere, myWork, scopeWhere].filter(Boolean),
        scheduledIds,
        UNSCHEDULED_LIMIT
    );
    return { tasks: tasks.map((task) => serializeTask(task, timezone)) };
}

module.exports = {
    getWorkBlocks,
    setWorkBlock,
    removeWorkBlock,
    getUnscheduled,
};
