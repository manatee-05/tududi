# Changelog

Notable changes to tududi. Versions match the git tags and the
`chrisvel/tududi` image tags (without the `v`).

## Unreleased

### Removed

- The day planner on Today: the timeline, the Now card, the AI draft, planning
  tips and the wrap-up. Today is a dashboard and the calendar is where work
  gets a time. Saved work time and its API are unchanged, and `/today/plan`
  opens Today.
- The version number in the sidebar and on the About page. Admins find it under
  Admin, System.

### Changed

- All English texts, emails and notifications follow the Manatee Labs copy
  rules: short, no exclamation marks, Title Case on buttons and titles, and
  errors that say what to do next. The other languages were cleaned the same
  way where the rules apply to them.
- Pages load as skeletons instead of spinners, and problems that last, such as
  being offline, show as a notice in the page.
- An action that cannot be saved now always says so. About 50 of them failed
  in silence before.
- Archiving, unpinning, completing a project, moving to Someday and taking
  something off a list can be undone from the message that confirms it.
- Empty pages say what goes there and offer the button that adds it.
- Areas, tags, goals and people show their color as a dot instead of a stripe,
  and tasks show their priority only as a badge.
- Profile Settings is called Account.

### Added

- An Add button on every list: each tab of an area, a goal and a tag, a
  project's goal and notes, All Tasks, Upcoming, Kanban, Someday, a person and
  the shared boards. What it adds already belongs to the place it was added
  from. People who can only view an area, goal or project do not see it.
- On phones a bar at the bottom holds Today, Calendar, Browse and Account, with
  the button that adds things in the middle. Browse is the sidebar as a page.
- The Eisenhower matrix has an Edit Categories button: rename the four
  categories, pick their colors, and choose which tags, due dates and
  priorities make a task urgent or important. See
  [docs/36-eisenhower-matrix.md](docs/36-eisenhower-matrix.md).
- Add tasks inside an Eisenhower category. The task gets the tag, priority or
  due date that keeps it there.
- [CONFORMANCE.md](CONFORMANCE.md) records which Manatee Labs Standards rules
  the web app meets.
- The admin pages are an area of their own, with their own navigation and a
  way back to the app. It opens on what needs attention. See
  [docs/35-admin-area.md](docs/35-admin-area.md).
- Suspend and reactivate an account. A suspended account keeps its data and
  cannot sign in or use an API key, and gets no notifications.
- An account page with its sign-in methods, open sessions, API keys, connected
  apps and recent activity. An admin can sign it out everywhere, revoke a key
  or disconnect an app.
- An activity log of sign-ins, failed sign-ins, security changes and what
  admins did.
- System and email pages: database, migrations, disk space, background jobs,
  a test email and the emails that failed.
- The registration switch is back in the app, under Admin, Sign-In.

### Changed

- The sidebar floats beside the page, its items sit in labelled groups that stay
  open, and your account is at its bottom left. Collapsed, it shows icons and
  opens while the pointer is on it. Notes and tasks start with it collapsed;
  your own choice is remembered.
- On a phone the Eisenhower categories stack in one column.
- Toasts sit at the top centre, stay longer for errors, wait while the pointer
  is on them and stack up to three.
- Confirmations name the item, say what is lost and what is kept, and open as a
  bottom sheet on phones. Signing out asks first.
- Single sign-on settings moved from Profile to Admin, Sign-In, and can check
  a provider's address before saving. Saving is refused when it would leave
  nobody a way to sign in.
- Usage figures, billing, AI usage and the waitlist show only on a hosted
  instance. `/admin/users?tab=groups` and `?tab=roles` open `/admin/groups` and
  `/admin/roles`.
- SSO sign-in no longer needs the provider to report the email as verified.
  Set `OIDC_REQUIRE_VERIFIED_EMAIL=true` (or
  `OIDC_PROVIDER_<n>_REQUIRE_VERIFIED_EMAIL`) to require it; this replaces
  `OIDC_TRUST_UNVERIFIED_EMAIL`, which is no longer read.

### Fixed

- Project owners see the tasks and notes other people add to their projects in
  every list, search, export, CalDAV and MCP, not only on the project page.
  Today, Upcoming, metrics and plan suggestions still show only your own work
  (#1968).
- Someone you shared a project or goal with loses access to a task or note once
  it moves out, and cannot refile your items somewhere only they can reach.
- A recurring task includes the occurrence on its end date.
- Buttons on an attachment no longer close the task.
- New accounts start in the time zone of the browser they signed up with.

## 1.6.0

### Changed

- tududi Cloud is open: the marketing page links every Cloud call to action
  to registration and announces the launch in the hero. The waitlist, its
  "opening soon" copy and the `cloudOpen` pricing flag are gone; hosted
  registration follows the admin toggle alone. The page's email signup is
  now for release notes only.

## 1.5.0

### Security

- Sharing a project, task, or note now creates an invitation that the
  recipient accepts from a notification; nothing appears in their workspace
  before that. The share endpoint answers the same way for known and unknown
  emails (#1472).
- `GET /api/users` is admin only; the share dialog takes an exact email
  (#1472).
- Avatars are visible to their owner and collaborators only; Telegram
  polling status is per user (#1472).
- Passwords must be at least 8 characters. Password logins are recorded in
  the auth audit log, and login is rate limited per email address as well as
  per IP (#1474).
- CalDAV Basic auth is rate limited and no longer fails with 500 for accounts
  without a password. CalDAV endpoints are off unless `FF_ENABLE_CALDAV=true`
  (#1475).

### Added

- Self-service password reset by email (`/forgot-password`) (#1474).
- Self-service account deletion (Profile > Security), with a complete
  erasure shared with admin deletion: attachments, backups, contacts,
  calendars, identities, audit log, sessions (#1475).
- `POST /api/resend-verification` for unverified accounts (#1475).
- `TUDUDI_HOSTED_MODE` for public multi-user instances: no implicit first
  admin, no bootstrap role assignment, SSO auto-provisioning respects the
  registration toggle, and the server refuses to start half-configured
  (#1473, #1476).
- Several app processes can share one PostgreSQL database: schema and
  migrations run under an advisory lock, scheduled jobs and Telegram polling
  elect one runner, and rate limits are stored in the database (#1476).
- `GET /api/health/ready` reports database reachability and pending
  migrations; `GET /api/health` stays a liveness probe.
- Structured JSON logging (pino) with `LOG_LEVEL` and `LOG_FORMAT`;
  health probes are not logged.
- Docker images are published by CI on release tags
  (`.github/workflows/docker-publish.yml`).
- Plans and limits for hosted instances: a Free and a Pro tier defined in
  `backend/config/plans.js` and overridable with `TUDUDI_PLANS_JSON`.
  Only creating is ever limited; reading, editing, completing, deleting and
  exporting always work, so an account over its limits loses nothing
  (#1478, #1479).
- Subscriptions, a billing tab in the profile, and an admin billing page
  with per-account plan overrides (#1482, #1483, #1484).
- `TUDUDI_REQUIRE_SUBSCRIPTION` makes a hosted instance sell access rather
  than upgrades: without a subscription the app answers `402`
  `SUBSCRIPTION_REQUIRED` and the browser lands on a subscription page.
  Billing, the profile and data export stay reachable.
- A public demo sandbox (`TUDUDI_DEMO_ENABLED`): one shared account, seeded
  and wiped on a timer, opened in a click with no password to publish.
- A Cloud waitlist on the marketing page, stored on the instance itself, and
  an admin dashboard at `/admin` with users, billing, waitlist and content.
- Cloudflare Turnstile captcha on registration, password reset and
  verification resend, on when `TURNSTILE_SITE_KEY` and
  `TURNSTILE_SECRET_KEY` are set.
- Lemon Squeezy as a payment provider beside Stripe, chosen with
  `BILLING_PROVIDER`. The `billing_accounts` and `billing_events` columns
  that named Stripe are now `provider_*`.
- Backup format 2: an export now carries goals, people, habit completions
  and the attachments themselves, and an import into another account
  rewires every reference (#1486).
- The marketing page can be served by the same image: hostnames listed in
  `TUDUDI_LANDING_HOSTS` get it, in 25 languages, and product paths on those
  hosts redirect to `FRONTEND_URL`. Off unless the variable is set.

### Fixed

- The entrypoint no longer resets the bootstrap admin's password on every
  start; pass `--update-password` to `scripts/user-create.js` to do that
  (#1473).
- The nightly token cleanup job had been failing on a wrong require path
  (#1476).
- Owners can share tasks and notes directly, not only projects (#1472).
- `GET /api/tasks` pages in the database instead of slicing in memory, so a
  large task list no longer loads in full on every request (#1487).
- The login page rendered its password form twice (#1493).

### Changed

- Translations for all 24 non-English locales cover the new billing,
  password reset, share invitation and account deletion strings (#1488).

## 1.4.2

See the GitHub release notes for this and earlier versions.
