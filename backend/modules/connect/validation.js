'use strict';

const { z } = require('zod');
const { invalidRequest } = require('./errors');

const uid = z.string().regex(/^[0-9a-z]{1,32}$/, 'is not a valid uid');

const wholeNumber = (min, max, fallback) =>
    z
        .string()
        .regex(/^\d{1,9}$/, 'must be a whole number')
        .transform(Number)
        .pipe(z.number().min(min).max(max))
        .default(fallback);

const listQuery = z.strictObject({
    status: z.enum(['open', 'done', 'all']).default('open'),
    project_uid: uid.optional(),
    limit: wholeNumber(1, 100, 50),
    offset: wholeNumber(0, 1000000, 0),
});

const taskParams = z.strictObject({ uid });

const newTask = z
    .strictObject({
        name: z.string().trim().min(1).max(500),
        note: z.string().max(20000).optional(),
        due_date: z.iso.date().optional(),
        due_time: z
            .string()
            .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be HH:mm')
            .optional(),
        priority: z.enum(['low', 'medium', 'high']).optional(),
    })
    .refine((task) => !task.due_time || task.due_date, {
        path: ['due_time'],
        message: 'needs a due_date',
    });

function parse(schema, value) {
    const result = schema.safeParse(value);
    if (result.success) return result.data;
    const [issue] = result.error.issues;
    const field = issue.path.join('.');
    throw invalidRequest(field ? `${field}: ${issue.message}` : issue.message);
}

module.exports = { listQuery, taskParams, newTask, parse };
