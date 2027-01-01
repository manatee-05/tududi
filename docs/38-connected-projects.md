# Connected Projects

Other projects that sign in with Manatee ID can read or add tasks here once the user allows it, and this app can call them the same way. The code is in `backend/modules/connect`. It is off until it is configured, and an empty setting accepts nobody.

This is separate from the MCP connection ([MCP Integration](14-mcp-integration.md)) and from personal API keys, which open the whole account.

## What other projects can do

| Scope | Shown to the user | Endpoints |
|-------|-------------------|-----------|
| `tududi:tasks.read` | See your tasks | `GET /api/connect/v1/tasks`, `GET /api/connect/v1/tasks/:uid` |
| `tududi:tasks.create` | Add tasks for you | `POST /api/connect/v1/tasks` |

Neither scope includes the other. A scope covers only tasks the user owns. Left out on purpose:

- Tasks and project names that someone else shared with the user, because that person has not agreed to pass them on
- Habits, notes, people and birthdays
- Calendar events, and anything else that comes from Google
- Changing, completing or deleting tasks

### `GET /tasks`

Main tasks, earliest due date first. Query: `status` (`open`, `done` or `all`; default `open`), `project_uid`, `limit` (1 to 100, default 50), `offset`. The answer is `{ tasks, pagination: { total, limit, offset, has_more } }`.

A task has `uid`, `name`, `note`, `status`, `priority`, `due_date`, `due_time`, `project` (`uid` and `name`), `tags`, `completed_at`, `created_at` and `updated_at`. Due dates and times are in the user's time zone.

### `GET /tasks/:uid`

The same fields, plus `subtasks` (`uid`, `name`, `status`).

### `POST /tasks`

JSON with `name` (required, up to 500 characters) and optionally `note` (up to 20,000), `due_date` (`YYYY-MM-DD`), `due_time` (`HH:mm`, needs a date) and `priority` (`low`, `medium`, `high`). Any other field is refused. Answers 201 with the task. There is no protection against sending the same task twice, so do not repeat a call that may have worked.

## How a call is checked

1. The JWT signature, against the keys in the issuer's `/.well-known/openid-configuration`. Only issuers from the settings are looked up, and only asymmetric algorithms count.
2. `iss`, `exp` (required), `nbf`, and that `aud` contains this app's audience.
3. The calling client (`azp`, or `client_id`) is on the list.
4. The user, by `sub` at the sign-in provider. Never by email, and nothing in the request can name a user. The person must have signed in here with Manatee ID once.
5. The scope of the endpoint, and that the account is not suspended.
6. Limits per calling project and user: 60 reads and 20 creates a minute.

Every call with a genuine token is in the activity log (Admin > Activity) with the client ID, the user, the action and the result.

| Status | `error` | Meaning |
|--------|---------|---------|
| 400 | `invalid_request` | The input is wrong; `message` names the field |
| 401 | `missing_token`, `invalid_token` | No token, or one that failed a check; get a new one |
| 403 | `insufficient_scope` | The user has not allowed this |
| 403 | `untrusted_client` | The calling project is not on the list |
| 403 | `account_not_linked` | The person has not signed in here with Manatee ID yet |
| 403 | `account_suspended` | The account is suspended |
| 404 | `not_found`, `not_enabled` | No such task or endpoint, or the API is off |
| 429 | `rate_limited` | Wait for `Retry-After` seconds |
| 503 | `temporarily_unavailable` | Manatee ID could not be reached |

The general API limits also apply and answer 429 with a different body.

## Settings

| Variable | Default | |
|----------|---------|---|
| `TUDUDI_CONNECT_ISSUERS` | empty | Issuers whose tokens count, comma-separated. By default every Authentik provider has its own, so list the one of each calling project, for example `https://id.manatee-labs.com/application/o/printscrip/`. |
| `TUDUDI_CONNECT_AUDIENCE` | empty | The audience that marks a token as meant for this API: `tududi-api` |
| `TUDUDI_CONNECT_CLIENT_IDS` | empty | Client IDs of the trusted projects, comma-separated |
| `TUDUDI_CONNECT_PROVIDER_SLUG` | `manatee-id` | The sign-in provider the users are linked to |
| `TUDUDI_CONNECT_REQUEST_SCOPES` | empty | Scopes of other projects that sign-in asks for, for example `printscrip:print` |
| `RATE_LIMIT_CONNECT_WINDOW_MS`, `RATE_LIMIT_CONNECT_READ_MAX`, `RATE_LIMIT_CONNECT_WRITE_MAX` | `60000`, `60`, `20` | Limits per project and user |

The API needs the first three. With the Helm chart, put them in `extraEnv`.

## Setting up Authentik

- **Subject mode** must be *Based on the User's UUID* on this app's provider and on every calling project's provider, or `sub` will not match. Changing it on this app changes everyone's `sub`. At their next sign-in people are matched by email once and linked again, so their email in Manatee ID must be the one on their account here, and `OIDC_AUTO_PROVISION` must be on. Until that sign-in, calls for them answer `account_not_linked`.
- Create a scope mapping for each scope, and add it to the providers of the projects that may ask for it. An Authentik token is otherwise only meant for the client that asked for it, so the mapping has to add this app's audience and keep the client's own:

  ```python
  return {"aud": [provider.client_id, "tududi-api"], "azp": provider.client_id}
  ```

  Authentik puts mapped claims in tokens only with **Include claims in id_token** on. The same claims end up in the ID token, where OpenID Connect wants `azp` once there is more than one audience. Check a real token before relying on this; the expression has not been tried against Manatee ID.
- Use an authorization flow with a consent step, or nobody is asked.

## Calling other projects

With `TUDUDI_CONNECT_REQUEST_SCOPES` set, signing in with Manatee ID also asks for those scopes and `offline_access`. The refresh token is stored encrypted in `connect_tokens`, one per user. People who are already signed in have to sign in once more.

`tokenStore.getAccessToken(userId, scope)` gives a fresh access token to call the other project with. When the user has not agreed or has taken consent back, it deletes the stored token and throws an error with the code `consent_required`; signing in again asks anew. Unlinking Manatee ID or deleting the account deletes the token too.

Nothing calls it yet. Printing a task through Printscrip needs that project's address and endpoints first.

## The app's own API

`/api` also accepts Manatee ID tokens when `OIDC_ENABLED` is on, for MCP clients that sign in there. Those tokens open the whole account, so they count only when `OIDC_ACCESS_TOKEN_AUDIENCE` is set and the token is meant for nobody else. Otherwise a project that receives a token from this app could use it to come back in. Do not use the same value as `TUDUDI_CONNECT_AUDIENCE`.
