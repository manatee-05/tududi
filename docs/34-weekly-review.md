# Weekly Review

A page that walks through six short lists once a week: **Reports → Weekly review** in the sidebar, or the app launcher (`/insights/weekly-review`). It works without any AI provider.

| Step | What it lists |
| --- | --- |
| Inbox | Everything still in the inbox, oldest first (the first 10, with the total) |
| Stalled projects | Your projects in progress or planned with no open task, or with no change to the project or its tasks for 14 days. A project without open tasks gets a field to add the next one. |
| Waiting | Tasks and projects with the status Waiting, longest unchanged first |
| Areas | Tasks finished in the last seven days and tasks still open, per area. A task in a project counts for the project's area. |
| Week ahead | Overdue tasks, then due tasks, calendar events and birthdays for seven days starting today |
| Goals | Active goals with the tasks finished in the last seven days and those still open, through their projects as well |

Finished occurrences of repeating tasks count as finished tasks. Habits are left out everywhere. Calendars that are switched off on the Calendar page are left out of the week ahead.

The step is part of the address, so going to the inbox or a project and back returns to the same step. Tasks open in the side panel, and the lists load again when one is saved. **Finish review** stores the date in `users.weekly_reviewed_at`, and the page shows it next time. Nothing reminds you to do a review.

## In the code

- `GET /api/reports/weekly-review` returns all six lists, `POST /api/reports/weekly-review/finish` stores the date. Both are in `backend/modules/reports/weeklyReview.js`.
- The page is `frontend/components/Review/WeeklyReviewPage.tsx`, the lists are in `ReviewSteps.tsx`.
- The Reports page has its own, older numbers (`GET /api/reports/gtd`). Its area balance covers 30 days and counts only tasks with an area of their own.
