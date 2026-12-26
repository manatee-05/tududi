'use strict';

// Everything the weekly review page walks through, in one answer. It only
// reads and counts: no AI provider is involved.

const { Op } = require('sequelize');
const moment = require('moment-timezone');
const {
    Area,
    Goal,
    InboxItem,
    Project,
    RecurringCompletion,
    Task,
    User,
} = require('../../models');
const permissionsService = require('../../services/permissionsService');
const calendarFeedsService = require('../calendar-feeds/service');
const {
    getSafeTimezone,
    utcToUserDateString,
} = require('../../utils/timezone-utils');

const QUIET_DAYS = 14;
const WEEK_DAYS = 7;
const INBOX_PREVIEW = 10;

const CLOSED = [Task.STATUS.DONE, Task.STATUS.ARCHIVED, Task.STATUS.CANCELLED];
const OPEN_TASK = { status: { [Op.notIn]: CLOSED }, habit_mode: false };
const PROJECT = { model: Project, attributes: ['uid', 'name', 'area_id'] };

const daysSince = (date) => moment().diff(moment(date), 'days');

const serializeTask = (task) => ({
    uid: task.uid,
    name: task.name,
    project: task.Project
        ? { uid: task.Project.uid, name: task.Project.name }
        : null,
});

const serializeProject = (project) => ({
    id: project.id,
    uid: project.uid,
    name: project.name,
    area: project.Area ? project.Area.name : null,
});

const countBy = (rows, key) => {
    const counts = new Map();
    for (const row of rows) {
        const id = key(row);
        if (id) counts.set(id, (counts.get(id) || 0) + 1);
    }
    return counts;
};

async function loadInbox(userId) {
    const { count, rows } = await InboxItem.findAndCountAll({
        where: { user_id: userId, status: 'added' },
        attributes: ['uid', 'title', 'content'],
        order: [['created_at', 'ASC']],
        limit: INBOX_PREVIEW,
    });
    return {
        count,
        items: rows.map((item) => ({
            uid: item.uid,
            title: item.title || item.content,
        })),
    };
}

// Projects under way that have nothing left to do, or where nothing changed
// for two weeks.
async function loadStalled(userId) {
    const projects = await Project.findAll({
        where: { user_id: userId, status: ['in_progress', 'planned'] },
        include: [{ model: Area, attributes: ['name'] }],
    });
    const tasks = await Task.findAll({
        where: { project_id: projects.map((project) => project.id) },
        attributes: ['project_id', 'status', 'updated_at'],
        raw: true,
    });
    const activity = new Map();
    for (const task of tasks) {
        const entry = activity.get(task.project_id) || { open: 0, last: null };
        if (!CLOSED.includes(task.status)) entry.open += 1;
        if (!entry.last || task.updated_at > entry.last) {
            entry.last = task.updated_at;
        }
        activity.set(task.project_id, entry);
    }
    return projects
        .map((project) => {
            const { open = 0, last = null } = activity.get(project.id) || {};
            const changed = project.get('updated_at');
            return {
                ...serializeProject(project),
                open_tasks: open,
                days_quiet: daysSince(last && last > changed ? last : changed),
            };
        })
        .filter(
            (project) =>
                project.open_tasks === 0 || project.days_quiet >= QUIET_DAYS
        )
        .sort((a, b) => b.days_quiet - a.days_quiet);
}

async function loadWaiting(userId, visibleTasks) {
    const [tasks, projects] = await Promise.all([
        Task.findAll({
            where: {
                [Op.and]: [
                    visibleTasks,
                    { status: Task.STATUS.WAITING, habit_mode: false },
                ],
            },
            include: [PROJECT],
            order: [['updated_at', 'ASC']],
        }),
        Project.findAll({
            where: { user_id: userId, status: 'waiting' },
            include: [{ model: Area, attributes: ['name'] }],
            order: [['updated_at', 'ASC']],
        }),
    ]);
    return {
        tasks: tasks.map((task) => ({
            ...serializeTask(task),
            days: daysSince(task.get('updated_at')),
        })),
        projects: projects.map((project) => ({
            ...serializeProject(project),
            days: daysSince(project.get('updated_at')),
        })),
    };
}

// What got done in the last seven days, one row per finished task or
// finished occurrence of a repeating one.
async function loadDone(userId, today) {
    const since = today
        .clone()
        .subtract(WEEK_DAYS - 1, 'days')
        .toDate();
    const attributes = ['id', 'area_id', 'goal_id'];
    const [tasks, occurrences] = await Promise.all([
        Task.findAll({
            where: {
                user_id: userId,
                habit_mode: false,
                status: [Task.STATUS.DONE, Task.STATUS.ARCHIVED],
                completed_at: { [Op.gte]: since },
            },
            attributes,
            include: [PROJECT],
        }),
        RecurringCompletion.findAll({
            where: { skipped: false, completed_at: { [Op.gte]: since } },
            include: [
                {
                    model: Task,
                    as: 'Task',
                    where: {
                        user_id: userId,
                        habit_mode: false,
                        status: { [Op.notIn]: CLOSED },
                    },
                    attributes,
                    include: [PROJECT],
                },
            ],
        }),
    ]);
    return [...tasks, ...occurrences.map((row) => row.Task)];
}

// A task in a project belongs to the project's area.
const areaOf = (task) => task.Project?.area_id || task.area_id;

async function loadBalance(userId, openTasks, done) {
    const areas = await Area.findAll({
        where: { user_id: userId },
        attributes: ['id', 'uid', 'name', 'color'],
        order: [['name', 'ASC']],
    });
    const open = countBy(openTasks, areaOf);
    const finished = countBy(done, areaOf);
    return areas.map((area) => ({
        uid: area.uid,
        name: area.name,
        color: area.color,
        done: finished.get(area.id) || 0,
        open: open.get(area.id) || 0,
    }));
}

async function loadWeek(user, visibleTasks, today, timezone) {
    const first = today.format('YYYY-MM-DD');
    const last = today
        .clone()
        .add(WEEK_DAYS - 1, 'days')
        .format('YYYY-MM-DD');
    const [tasks, { events }] = await Promise.all([
        Task.findAll({
            where: {
                [Op.and]: [
                    visibleTasks,
                    OPEN_TASK,
                    {
                        due_date: {
                            [Op.lte]: today
                                .clone()
                                .add(WEEK_DAYS - 1, 'days')
                                .endOf('day')
                                .toDate(),
                        },
                    },
                ],
            },
            include: [PROJECT],
            order: [
                ['due_date', 'ASC'],
                ['id', 'ASC'],
            ],
        }),
        calendarFeedsService.eventsForRangeOfDays(user, first, last, {
            shownOnly: true,
        }),
    ]);
    const due = tasks.map((task) => ({
        ...serializeTask(task),
        date: utcToUserDateString(task.due_date, timezone),
    }));
    return {
        overdue: due.filter((task) => task.date < first),
        days: Array.from({ length: WEEK_DAYS }, (_, index) => {
            const date = today.clone().add(index, 'days').format('YYYY-MM-DD');
            return {
                date,
                tasks: due.filter((task) => task.date === date),
                events: events
                    .filter((event) => event.date === date)
                    .map((event) => ({
                        uid: `${event.feed_uid}-${event.uid}-${event.start}`,
                        title: event.title || event.feed_name,
                        color: event.color,
                        all_day: event.all_day,
                        start_minute: event.start_minute,
                    })),
            };
        }),
    };
}

// Tasks count for a goal through their project as well.
async function loadGoals(userId, done, timezone) {
    const goals = await Goal.findAll({
        where: { user_id: userId, status: 'active' },
        include: [{ model: Area, attributes: ['name'] }],
        order: [
            ['target_date', 'ASC NULLS LAST'],
            ['title', 'ASC'],
        ],
    });
    const projects = await Project.findAll({
        where: { goal_id: goals.map((goal) => goal.id) },
        attributes: ['id', 'uid', 'goal_id'],
        raw: true,
    });
    const goalOfProject = new Map(
        projects.map((project) => [project.id, project.goal_id])
    );
    const goalOfProjectUid = new Map(
        projects.map((project) => [project.uid, project.goal_id])
    );
    const tasks = await Task.findAll({
        where: {
            [Op.and]: [
                OPEN_TASK,
                {
                    [Op.or]: [
                        { goal_id: goals.map((goal) => goal.id) },
                        { project_id: [...goalOfProject.keys()] },
                    ],
                },
            ],
        },
        attributes: ['goal_id', 'project_id'],
        raw: true,
    });
    const open = countBy(
        tasks,
        (task) => task.goal_id || goalOfProject.get(task.project_id)
    );
    const finished = countBy(
        done,
        (task) => task.goal_id || goalOfProjectUid.get(task.Project?.uid)
    );
    const today = moment.tz(timezone).format('YYYY-MM-DD');
    return goals.map((goal) => ({
        uid: goal.uid,
        title: goal.title,
        area: goal.Area ? goal.Area.name : null,
        target_date: goal.target_date,
        is_late: !!goal.target_date && goal.target_date < today,
        open: open.get(goal.id) || 0,
        done: finished.get(goal.id) || 0,
    }));
}

async function getWeeklyReview(user) {
    const timezone = getSafeTimezone(user.timezone);
    const today = moment.tz(timezone).startOf('day');
    const visibleTasks = await permissionsService.ownershipOrPermissionWhere(
        'task',
        user.id
    );
    const [done, openTasks] = await Promise.all([
        loadDone(user.id, today),
        Task.findAll({
            where: { user_id: user.id, ...OPEN_TASK },
            attributes: ['area_id'],
            include: [PROJECT],
        }),
    ]);
    const [inbox, stalled, waiting, balance, week, goals] = await Promise.all([
        loadInbox(user.id),
        loadStalled(user.id),
        loadWaiting(user.id, visibleTasks),
        loadBalance(user.id, openTasks, done),
        loadWeek(user, visibleTasks, today, timezone),
        loadGoals(user.id, done, timezone),
    ]);
    return {
        last_reviewed_at: user.weekly_reviewed_at,
        done_count: done.length,
        inbox,
        stalled,
        waiting,
        balance,
        week,
        goals,
    };
}

async function finishWeeklyReview(userId) {
    const now = new Date();
    await User.update({ weekly_reviewed_at: now }, { where: { id: userId } });
    return { last_reviewed_at: now };
}

module.exports = { getWeeklyReview, finishWeeklyReview };
