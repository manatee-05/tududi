# Google Calendar

People can link their own Google account and see, add, change and delete events from Tasks. Tasks, due dates and planned work time stay in Tasks and are never sent to Google.

Linking is separate from signing in. Someone who signs in with a password or SSO can link any Google account.

## Setting it up on the server

Until both variables below are set, nothing about linking Google shows anywhere.

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and enable the **Google Calendar API**. For birthdays from Google Contacts, enable the **Google People API** as well.
2. Open **Google Auth Platform** and fill in **Branding**: the app name `Tasks`, a support email, and the addresses under [What to enter at Google](37-public-pages.md#what-to-enter-at-google). Under **Audience** choose **External**.
3. Under **Data Access** add the scopes `openid`, `email`, `.../auth/calendar.events` and `.../auth/calendar.calendarlist.readonly`. For birthdays add `.../auth/contacts.readonly`.
4. Under **Audience**, publish the app so its status is **In production**. While it is in **Testing**, Google ends every link after 7 days.
5. Under **Clients**, create a client of the type **Web application** with this authorized redirect URI:

    ```
    https://<your server>/api/google-calendar/callback
    ```

6. Set these on the server and restart it:

    | Variable | Value |
    | --- | --- |
    | `TUDUDI_GOOGLE_CLIENT_ID` | The client ID |
    | `TUDUDI_GOOGLE_CLIENT_SECRET` | The client secret |
    | `TUDUDI_ENCRYPTION_KEY` | A long random string, if neither it nor `TUDUDI_SESSION_SECRET` is set yet. Google's tokens are encrypted with it, so changing it means everyone links again. |
    | `BASE_URL` | The public address of the server, if it is not set yet. It has to match the redirect URI. |

An app Google has not verified shows a warning page before the permissions, and Google limits it to 100 users. That is fine for a family or a small team. Verification is only needed beyond that.

## Linking and choosing calendars

Profile → **Calendars**, or the **Calendars** button on the Calendar page.

- Every calendar of the account is listed. Only the main one is used until others are ticked.
- **Counts as busy time** decides if its events count as busy time for API clients that plan around them. It is on by default.
- **New events go to** picks the calendar for new events. Calendars shared for viewing only are marked and cannot be picked.
- If a calendar is also connected by a read-only link, its events would show twice, and the page offers to remove the link.
- When Google stops accepting the link, for example after a password change, the Calendar page and Profile show **Link again**. Events already here stay visible.
- **Unlink** revokes the access at Google and deletes the copy of the events. Nothing in Google Calendar changes.

## Events

- Click an empty time slot and choose **Event** to add one. Click an event to change or delete it.
- Drag an event to move it. Drag its bottom edge to change how long it takes.
- Changing one event of a series asks if it is about that event or the whole series. Changing how it repeats always applies to the whole series.
- When an event has guests, Tasks asks if Google should email them. The box is off by default.
- Repeat rules the form cannot show, such as "the last Friday of the month", stay as they are and read **As set in Google**.
- Events that cannot be changed from here open as details with a link: calendars shared for viewing, invitations only the organizer can change, birthdays and other events Google writes itself.

## Birthdays from Google Contacts

Someone who linked Google can also bring birthdays over: People → **Google birthdays**. Google asks for the contacts permission separately, and only then. Tasks can read contacts and never changes them.

- The list shows the contacts that have a birthday. Only the ones that are ticked are added to People. The rest are not stored.
- A ticked contact with the same name as someone already on People fills in that person's birthday.
- Names stay as they are here. Birthdays are updated once a day. Changing a birthday on People stops the updates for that person.
- Unticking someone removes their birthday and keeps the person. **Stop using contacts** ends the updates and keeps the people and birthdays already here.
- Google cannot take back one permission alone. After **Stop using contacts** Tasks no longer reads them, but Google lists the permission until the whole account is unlinked.
- Google keeps a birthday calendar of its own. A birthday that is also on People is shown once.

Birthdays themselves are described in [People, Members and Roles](19-people-and-roles.md).

## Staying up to date

The server keeps a copy of the chosen calendars and asks Google only for what changed: every 5 minutes, when the Calendar page opens, and every 5 minutes while it stays open. Changes made in Tasks go to Google at once.

If an event changed in Google in the meantime, Google's version wins. The change made here is refused with a message and the newer version is shown.

Google events and birthdays are left out of what the AI features send to the model. A drafted plan is still checked against them on the server, so nothing is placed on top of a meeting.

## In the code

`backend/modules/google-calendar/`:

| File | What it does |
| --- | --- |
| `client.js` | OAuth, token renewal and requests |
| `link.js` | Linking and unlinking |
| `sync.js`, `eventRows.js` | Incremental sync into `google_events` |
| `expand.js` | Repeating events to occurrences, through the same code as the read-only links |
| `events.js`, `repeat.js` | Creating, changing and deleting events |
| `scheduler.js` | The 5 minute sync |

| Endpoint | |
| --- | --- |
| `GET /api/google-calendar` | Account and calendars |
| `POST /api/google-calendar/link` | Returns the Google address to open |
| `GET /api/google-calendar/callback` | Where Google sends people back |
| `POST /api/google-calendar/sync` | Asks Google for changes now |
| `PATCH /api/google-calendar/calendars/:uid` | `selected`, `counts_as_busy`, `is_default`, `show_on_calendar` |
| `POST /api/google-calendar/events` | Adds an event |
| `GET`, `PATCH`, `DELETE /api/google-calendar/calendars/:uid/events/:eventId` | One event |
| `DELETE /api/google-calendar` | Unlinks |

The events themselves come from `GET /api/calendar-feeds/events`, together with those of read-only links. Google's have `source: "google"`.

`backend/tests/helpers/fakeGoogle.js` stands in for Google in the tests.
