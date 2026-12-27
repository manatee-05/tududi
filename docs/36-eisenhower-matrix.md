# Eisenhower Matrix

[← Back to Index](../CLAUDE.md)

`/boards/eisenhower` sorts open tasks into four categories by two questions: is it urgent, and is it important? Every task answers both, so it is always in exactly one category. Turn the page on in Profile, Features.

## Categories

**Edit Categories** changes, for your account only:

- The name and color of each category. An empty name goes back to the default, which follows your language.
- What counts as urgent: any of a list of tags, a due date within a number of days (overdue always counts), or both.
- What counts as important: any of a list of tags, a lowest priority, or both.

Each question needs at least one rule, and one tag cannot answer both. Until you change something, a task is urgent when it is tagged `urgent` and important at medium priority or higher.

## Adding and moving tasks

A task added inside a category, or dragged to it, gets the smallest change that makes it belong there:

| To become | Change |
|---|---|
| Urgent | The first urgent tag. With only a due date rule, a task without a date becomes due on the last day that counts |
| Not urgent | The urgent tags are removed |
| Important | The lowest priority that counts. With only a tag rule, the first important tag |
| Not important | The important tags are removed, and the priority drops to just below the one that counts |

A due date that is already set is never changed. When only a different date would put the task in the category, it stays where it is and a message says why.

## Code

- `frontend/utils/eisenhower.ts`: the rules (`quadrantOf`) and the changes (`changesForQuadrant`)
- `frontend/components/Eisenhower/`: the page and the settings dialog
- `backend/modules/users/eisenhowerSettings.js`: checks what is saved to `ui_settings.eisenhower` through `PUT /api/profile/ui-settings`. `null` restores the defaults
