# Today and Work Time - Behavior Rules

This document explains how the Today page, work time on the calendar and calendar feeds work. For technical details see `/backend/modules/daily-plan/`, `/backend/modules/calendar-feeds/` and `/frontend/components/DailyPlan/`.

---

## Overview

Today (`/today`) is a dashboard: what is late, due, started and on the calendar. It does not ask anyone to plan the day. Deciding when to work on something happens on the calendar, for any day.

The day planner that used to live at `/today/plan` was removed, with its timeline, Now card, AI draft, tips and wrap-up. Its address and `/today_legacy` redirect to `/today`. Saved plans, wrap-ups and the API behind them are still there: the calendar and the Android app use the same `daily_plan_items` for work time.

---

## Work time on the calendar (`/calendar`)

A planned task with a start time is a block of work time. The week and day views of the calendar show the blocks of every day, tinted so they do not look like due dates or meetings, and Today lists the ones for the current day.

- Clicking an empty slot opens a dialog that adds a new task there (as work time, or due at that time) or gives an existing task work time.
- A list beside the week and day views holds the open tasks with no work time from today on. Dragging one onto the grid sets when to work on it; its due date does not change. Its estimate gives the length, or 30 minutes.
- Drops land on the quarter hour. Two blocks cannot overlap, so a block dropped on another one starts right after it. Blocks may overlap events and due dates.
- While something is dragged or resized it is drawn in the slot it would land in, at its real length, and moves from quarter hour to quarter hour. Near the top or bottom edge the grid scrolls. Escape puts it back. On touch screens, hold an item still to pick it up. This covers work time, due and deferred dates, and Google events that can be edited, in the month, week and day views (`Calendar/useCalendarDrag.ts`).
- Dragging a block back to the list removes its work time, with Undo. The task and its due date stay as they are. Done blocks, due dates and events cannot go to the list.
- A drop shows at once and is saved after (`Calendar/useWorkTime.ts` saves one change at a time, because saving rewrites the whole day). If saving fails the item goes back and a message says so.
- Making a block longer stops at the next block.
- Clicking a block changes its start and length, or removes it. The month view shows blocks too, after the due dates.
- Work time is tinted with a clock; a due date is solid with a flag, drawn short because it is a moment. A task with both shows both, and its work time says when it is due. A deferred date has its own color and a pause icon. The key above the grid names them (`Calendar/CalendarItemLabel.tsx`).
- Every task has a checkbox that completes it in place, with Undo. Work time and the due date are the same task, so ticking either completes it. Events and habits have none. On a phone the month's cells are too narrow for it; the other views have it.
- A repeating task shows on every day it falls on in the dates in view, until its end date. See [Recurring tasks](01-recurring-tasks-behavior.md#display-rules) for what the later ones can do.
- The area menu narrows tasks, work time and the list to one area. Connected calendars stay visible. When a Focus is set the calendar follows it and the menu is hidden.

---

## Today (`/today`)

From top to bottom. A part with nothing in it is left out.

- **Figures:** overdue, due today, in progress, and items in the inbox.
- **Habits** due today.
- **Schedule:** the day's events and the tasks with work time, in time order. Only with the Calendar feature on. **Open Calendar** leads to where times are set and changed.
- **For Today:** tasks picked for today without a time. **Add to Today** on a suggested task puts it here, and so does the `today` flag of the API and MCP. **Remove** takes it off, with Undo. With the Calendar feature off, tasks with work time show here too.
- **Overdue, Due Today, In Progress:** the matching open tasks, eight at a time. The order of the lists and of the tasks in them follows Account > Planning (see **Candidate order**). A task in the Schedule or For Today is not repeated here.
- **Suggested:** folded by default.

Other rules:

- **Recurring tasks:** completing one moves the same task on to its next due date and reopens it. In the Schedule and For Today it shows as done for the day, with the next date.
- **Moving a due date:** moving a For Today task from the day (or earlier, or none) to a later day takes it off Today, with an Undo toast. Work time stays, because it says when to work on the task and not when it is due.

---

## Which tasks Today shows

### Candidate order

The order comes from `backend/modules/daily-plan/ranking.js` and each user sets it in **Account > Planning**.

1. Every candidate falls in one of eight buckets: its group (overdue, including started tasks past their due date; due today; in progress; everything else) split into tasks in a project and tasks without one.
2. Groups follow the user's bucket order (drag or the arrow buttons; saved at once): a group sits where its first bucket does. The default is each group in turn, project tasks first.
3. Inside a group: higher priority first, then the bucket order (so a project task without priority never passes a higher-priority task without a project), then the earlier due date, then the user's tie-break (most recently changed by default, or newest, or oldest), then the task id.
4. The suggestion cap (Account > Planning) keeps the first suggestions in this order, so higher-priority suggestions always make the cut.

The order is stored in `users.ui_settings.planning.candidateOrder`. A saved order that is missing buckets or has unknown ones is repaired on read (missing buckets go last), and the profile form's own save keeps the stored order.

Groups follow the task's own due date. A task with no date of its own in a late or due-today project is not overdue here (the Today section lists still count the project's date).

### Which tasks are suggested

"Everything else" is shaped by settings in **Account > Planning**, stored next to `candidateOrder` in `users.ui_settings.planning` and read through `backend/modules/daily-plan/planningSettings.js`. A missing or unknown value falls back to its default on read; the API rejects unknown values.

| Setting              | Default            | Values                                                         |
| -------------------- | ------------------ | -------------------------------------------------------------- |
| `projectStatuses`    | `["in_progress"]`  | Any project statuses                                           |
| `includeNoProject`   | `true`             | Whether tasks without a project are suggested                  |
| `excludedProjectIds` | `[]`               | Projects never suggested, whatever their status                |
| `tieBreak`           | `recently_touched` | `recently_touched`, `newest`, `oldest`                         |
| `staleAfterDays`     | `null` (off)       | `null`, `90`, `180`: leave out tasks not changed for that long |
| `horizonDays`        | `3`                | `1`, `3`, `7`: nothing due further ahead is suggested          |
| `maxSuggestions`     | `20`               | `10`, `20`, `50`: how many suggestions load at first           |

These only filter the suggested group: overdue, due-today and in-progress tasks always show, even from an excluded project. Filters run before the limit, and the limit keeps the first suggestions in the final order. The limit is a first page, not a ceiling: the response carries `suggested_total`, and `?suggested_limit=N` (1 to 1000) raises the cap so a client can page through the rest. The underlying Today suggestions list keeps its own rules (50, three days ahead, no project filter).

### Day hours

The user's day is 08:00 to 18:00 by default, set in **Account > Planning** in 30-minute steps in the user's timezone. The week and day views of the calendar open at its start. Stored in `users.ui_settings.planning.dayHours` as `{ start, end }` minutes after local midnight; an invalid value falls back to the default.

## Task estimates

Tasks have an optional `estimated_minutes` (5 to 720), set from the **Estimate** card on the task page or in the calendar's work time dialog. It is the default length of work time; each block can differ from it.

---

## Calendar feeds

Account → **Calendars**, or the **Calendars** button on the Calendar page, connects read-only iCal feeds, such as Google Calendar's "Secret address in iCal format". Apple Calendar, Outlook and Fastmail links work too, and `webcal://` links are accepted. To add and change Google events as well, see [Google Calendar](33-google-calendar.md).

- **Calendar page:** each connected calendar is a chip above the month, week and day views. Click a chip to show or hide that calendar's events; the choice is saved per calendar (`show_on_calendar`, on by default). The same switch is in Account → Calendars. A hidden calendar is also left out of Today.

- **Where things sit on the Calendar page:** tasks with a due time sit at that time. Tasks without one, and all day events, go in the All day row above the hours. Dropping a task on an hour sets its due time, dropping it on All day clears it, and dropping it on a day in the month view keeps the time it had. Week and day views open at the start of the day set in Account > Planning, and events that overlap sit side by side.
- Tasks never writes to calendars connected by link.
- The address is a secret: it is stored encrypted (needs `TUDUDI_ENCRYPTION_KEY` or `TUDUDI_SESSION_SECRET`) and the API only returns its host.
- The server fetches the feed through the SSRF guard (public hosts only, every redirect checked; `CALDAV_ALLOW_PRIVATE_HOSTS=true` also allows LAN hosts, never link-local or metadata addresses), with a 10 second timeout and a 50 MB limit. One-off events that ended more than 400 days ago are dropped before parsing (series and their `RANGE=THISANDFUTURE` changes are kept), so a busy work calendar stays small in memory. It caches the result for 15 minutes per process, along with the date ranges already expanded from that copy.
- Recurring events (RRULE, RDATE, EXDATE, moved instances), time zones, all-day events and events crossing midnight are expanded in the user's timezone. Cancelled events are dropped.
- Each event carries a `link`: its `URL`, the Google Meet link Google adds (`X-GOOGLE-CONFERENCE`), or else the first meeting link (Meet, Zoom, Teams, Webex, Whereby, Jitsi) or web link in its location or description. On Today the event title opens that link in a new tab.
- If a feed stops working, Today keeps the last good copy when one is cached, and the error shows on the Calendars tab.

---

## Data model

| Table                    | Purpose                                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `daily_plans`            | One row per user per local date (`plan_date`), with `started_at` from the removed planner                                |
| `daily_plan_items`       | The tasks in a plan: `position`, `start_minute` (minutes after local midnight, null for untimed) and `duration_minutes` |
| `daily_plans.ai_wrap_up` | The stored AI wrap-up for that day (JSON, optional)                                                                     |
| `calendar_feeds`         | Name, color, encrypted URL, host, last fetch time and last error, and `show_on_calendar`                                |

Plans and feeds are not included in backups: plans are short-lived, and feed addresses are encrypted with this server's key.

---

## API

| Method                | Path                                     | Notes                                                                                                                                                                                        |
| --------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET                   | `/api/daily-plan?date=`                  | `{ date, day_hours, plan }`, the plan or `null`. The date defaults to today in the user's timezone                                                                                           |
| GET                   | `/api/daily-plan/candidates`             | `{ overdue, due_today, in_progress, suggested, suggested_total, inbox, inbox_count, ranked }`, each task in one group only; `ranked` lists task uids in the user's order. `?suggested_limit=N` (1 to 1000) sends up to N suggestions instead of the Planning setting; 400 otherwise |
| GET                   | `/api/daily-plan/ranking`                | `{ order, default_order }`, the ten bucket keys such as `overdue:project`                                                                                                                  |
| PUT                   | `/api/daily-plan/ranking`                | Body `{ order }` with every bucket key once; 400 otherwise                                                                                                                                   |
| GET                   | `/api/daily-plan/hours`                  | `{ start, end }` in minutes after local midnight                                                                                                                                             |
| GET                   | `/api/daily-plan/suggestions`            | `{ settings, defaults, options }` for the suggested group (see above)                                                                                                                        |
| PUT                   | `/api/daily-plan/suggestions`            | Body with any of the settings; unknown keys or values, and projects the user cannot see, give 400                                                                                            |
| PUT                   | `/api/daily-plan/hours`                  | Body `{ start, end }`, 30-minute steps, start before end, end at most 1440; 400 otherwise                                                                                                    |
| GET                   | `/api/daily-plan/work-time?from=&to=`    | `{ blocks, busy }` for up to 62 days: every planned item with a start time, with a short form of its task and `done`. `area_uid`, `project_uid` and `tags` narrow `blocks`; `busy` always lists every slot taken |
| GET                   | `/api/daily-plan/unscheduled`            | `{ tasks }`: up to 200 open tasks of the user with no work time from today on, soonest due first. Takes the same scope parameters |
| PUT, DELETE           | `/api/daily-plan/:date/work-time/:taskUid` | Adds or changes one block (`{ start_minute, duration_minutes, from_date }`, where `from_date` moves it off another day), or takes the task off that day. The rest of the day and the task's due date stay as they are |
| PUT                   | `/api/daily-plan/:date`                  | Replaces all items: `{ items: [{ task_uid, start_minute, duration_minutes }] }`, in order. Rejects overlaps, slots past midnight, duplicates and tasks the user cannot see                   |
| POST                  | `/api/daily-plan/:date/start`            | Marks the day started                                                                                                                                                                        |
| POST                  | `/api/daily-plan/:date/carry-over`       | Appends `{ task_uids }` to that day's plan without a time, skipping tasks already there                                                                                                      |
| DELETE                | `/api/daily-plan/:date`                  | Clears the plan. `:date` may be `today`                                                                                                                                                      |
| GET/POST/PATCH/DELETE | `/api/calendar-feeds[/:uid]`             | Manage feeds. POST fetches the feed once and refuses it if it cannot be read. PATCH also takes `show_on_calendar`                                                                            |
| GET                   | `/api/calendar-feeds/events?date=`       | `{ date, events, errors }` for that day                                                                                                                                                      |
| GET                   | `/api/calendar-feeds/events?start=&end=` | `{ start, end, events, errors }` for up to 62 days; each event carries its `date`, and a multi-day event appears once per day. Hidden calendars are included, the Calendar page filters them |

`GET /api/daily-plan` and `GET /api/daily-plan/candidates` also take the Focus scope params `area_uid`, `project_uid` and `tags` (see [Focus](25-focus.md)). Candidates are then narrowed to the scope. The plan keeps every item, since `PUT /api/daily-plan/:date` and carry-over replace the whole list from what the client holds, and marks each item `in_focus: true|false` instead; Today dims the ones outside the Focus.

---

## AI endpoints

The web app no longer calls the AI draft, length guess and wrap-up endpoints under `/api/daily-plan`. They still work for API clients, only while the **AI assistant** is on for the user, and each call counts as one AI request. See [AI Assistant](13-ai-assistant.md).

## Known limitations

- Two windows changing For Today at once overwrite each other; the last save wins.
- Tasks left in For Today are not carried over to the next day.
