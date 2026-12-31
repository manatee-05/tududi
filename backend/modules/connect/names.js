'use strict';

const { Task } = require('../../models');

const invert = (values) =>
    Object.fromEntries(
        Object.entries(values).map(([name, value]) => [
            value,
            name.toLowerCase(),
        ])
    );

const STATUS_NAMES = invert(Task.STATUS);
const PRIORITY_NAMES = invert(Task.PRIORITY);

module.exports = {
    getTaskStatusName: (value) => STATUS_NAMES[value] ?? null,
    getTaskPriorityName: (value) => PRIORITY_NAMES[value] ?? 'low',
};
