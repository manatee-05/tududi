# Admin Area

Where an admin runs the instance. It lives under `/admin` with its own layout
(`frontend/components/Admin/AdminLayout.tsx`), outside the app's sidebar and top
bar, and every page has a link back to the app.

## Pages

| Page | Path | What it is for |
| --- | --- | --- |
| Overview | `/admin` | What needs attention, with a link to the page that fixes it, and the last changes admins made |
| Users | `/admin/users` | Find, add and open accounts |
| Account | `/admin/users/:id` | Everything about one account, and every action on it |
| Groups, Roles | `/admin/groups`, `/admin/roles` | See [User Groups](18-user-groups.md) and [People and Roles](19-people-and-roles.md) |
| Sign-In | `/admin/sign-in` | Registration switch (off means by invitation, also for single sign-on) and the providers |
| Activity | `/admin/activity` | Sign-ins, failed sign-ins, security changes and admin actions |
| System | `/admin/system` | Version, database, migrations, disk space, background jobs |
| Email | `/admin/email` | Mail settings, a test email, and the emails that failed |
| Feedback, Blog | `/admin/feedback`, `/admin/blog` | Messages people sent, and [the blog's front page](23-blog.md) |

Usage, Billing, AI Usage and Waitlist are listed only on a hosted instance.

## Who sees what

- **An admin of the instance** (`roles.is_admin`) sees all of it.
- **An admin of a customer account** on a hosted instance sees Users, Groups and
  Roles, for their own account only, and cannot suspend accounts or see how
  people sign in.
- **Everyone else** is sent to Today. The API answers 403 to every
  `/api/admin/*` call, whatever the interface shows.

## Suspending an account

A suspended account keeps its data and is locked out:

- It is signed out at once, and password, single sign-on, sign-in link, app
  pairing, two-factor and CalDAV sign-in are refused.
- Its API keys, connected apps and MCP access stop working.
- It gets no notifications, webhooks, Telegram messages, CalDAV syncs or Google
  syncs.

Reactivating undoes all of it. Admins cannot suspend themselves.
The rule is `users.suspended_at`, read through
`backend/services/accountSuspension.js`. Any new way to sign in or to act for a
user in the background has to check it.

## Activity

Admin actions are written to the same table as sign-ins (`auth_audit_log`) with
`logAdminAction` in `backend/modules/oidc/auditService.js`. An entry says who did
it, to whom, from where, and which fields changed. It never holds passwords, keys
or other values.

## API

All of these need an instance admin.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/admin/status` | Server details and the list of things that need attention |
| `GET /api/admin/activity` | The activity log, by category or account, in pages |
| `GET /api/admin/users/:id/access` | Sessions, API keys, connected apps, identities, recent activity |
| `POST /api/admin/users/:id/suspend`, `/reactivate` | Lock or unlock an account |
| `POST /api/admin/users/:id/sign-out` | End its sessions |
| `DELETE /api/admin/users/:id/api-keys/:keyId` | Revoke an API key |
| `DELETE /api/admin/users/:id/apps/:uid` | Disconnect an app |
| `GET /api/admin/email`, `POST /api/admin/email/test` | Mail settings and failures; the test goes only to the admin who asks |
| `POST /api/admin/oidc-config/test` | Reads a provider's discovery document |

Code: `backend/modules/admin/` (`accountControls.js`, `activity.js`, `system.js`,
`email.js`) and `frontend/components/Admin/`. Tests:
`backend/tests/integration/admin-account-controls.test.js`.
