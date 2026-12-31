# Conformance with the Manatee Labs Standards

Checked against contract version 0.4.0 of `manatee-05/manatee-labs-standards` on 2026-12-27. This covers the web app. The Android app lives in its own repository and needs its own file.

Statuses: **meets**, **partly**, **doesn't**, **n.a.** (not applicable). A MUST that is not met needs either work or a waiver from the owner. Waivers are listed at the end.

The brand stays the product's own: the Tasks mark, the blue accent, Outfit and Inter, and light and dark surfaces.

## Quality

| Rule | Status | Where | Notes |
| --- | --- | --- | --- |
| QUAL-1 | partly | whole app | Shared pieces and Today are done. Older pages have not been reviewed one by one. |
| QUAL-2 | partly | `public/locales/en` | English copy was cleaned of banned words. The other 25 languages were not reviewed. |
| QUAL-3 | partly | whole app | An audit of the design tells exists. Its fixes are not all made. |
| QUAL-4 | partly | `styles/tailwind.css`, `Shared/Skeleton.tsx` | Endless pulses removed. Today loads with skeletons. About 24 files still use a spinner, some of them for page content. |
| QUAL-5 | partly | `tailwind.config.js` | The motion tokens are the defaults, and reduced motion is respected everywhere. Not every state change is animated. |
| QUAL-6 | partly | whole app | Today has loading, empty and error states. Other pages vary. |
| QUAL-7 | meets | app screens | No made-up figures or quotes. |
| QUAL-8 | doesn't | | A person has to run the tell test before a release. |

## Platforms

| Rule | Status | Where | Notes |
| --- | --- | --- | --- |
| PLAT-1 to PLAT-5 | n.a. | | These cover native apps. |

## Navigation

| Rule | Status | Where | Notes |
| --- | --- | --- | --- |
| NAV-1 | meets | `Sidebar/`, `Sidebar/SidebarRail.tsx` | Items have icons and labels. In the rail the label is a tooltip and the accessible name. |
| NAV-2 | meets | `Sidebar.tsx`, `PhoneBar.tsx`, `Navbar.tsx` | A sidebar from 600px, a bottom bar below it. The slim bar over the page holds search and tools, no destinations. |
| NAV-2a | meets | `Sidebar/` | More than five destinations, so a sidebar. |
| NAV-3 | meets | `Sidebar.tsx`, `PhoneBar.tsx`, `Navbar.tsx` | 6px from the edges, 12px corners. |
| NAV-4 | meets | `Sidebar/ActivePill.tsx` | Glides in the sidebar, the rail and the phone bar. Instant with reduced motion. |
| NAV-5 | meets | `Sidebar/SidebarFooter.tsx`, `Account/` | Bottom left, above the button that collapses the sidebar. The last tab on phones. |
| NAV-6 | meets | `Shared/SignOutDialog.tsx` | Sign Out is in the account menu and always asks. |
| NAV-7, NAV-7a | meets | `utils/navMode.ts`, `Sidebar.tsx` | Notes and tasks start as a rail, everything else open. The choice is kept per kind of page and per person, in the browser, so a second device starts from the default. The content moves for the peek too. |
| NAV-8, NAV-8b | meets | `PhoneBar.tsx` | Today, Calendar, Browse and Account, with the button that adds things in the middle. Upcoming takes Calendar's place when the calendar is off. |
| NAV-8a | meets | `PhoneBar.tsx` | Adding is the one action people use all day. |
| NAV-9 | n.a. | `backend/modules/landing` | The landing pages are the original project's hosted service and are not used here. |
| NAV-10 | partly | | The Android app has Tasks, Calendar, Projects, Inbox and Notes as tabs, and no Account tab. |
| NAV-11 | n.a. | | Android only. |

## Feedback

| Rule | Status | Where | Notes |
| --- | --- | --- | --- |
| FEED-1 | partly | `Shared/ToastContext.tsx` | Results are toasts. Page notices have not been reviewed. |
| FEED-2 to FEED-5 | meets | `Shared/ToastContext.tsx` | Top centre, dark surface, 4, 6 and 8 seconds, up to three. |
| FEED-6 | partly | | Undo is offered where the server can reverse the action. |
| FEED-7 | meets | `Shared/ToastContext.tsx` | Status and alert roles. |
| FEED-8 | partly | `public/locales/en` | Many older errors still say what failed without saying what to do. |

## Confirmations

| Rule | Status | Where | Notes |
| --- | --- | --- | --- |
| CONF-1 | partly | `Task/TaskRow`, `Project` | Completing a blocked task and saving a project as a template ask first though they can be reversed. |
| CONF-2 | meets | `Shared/ConfirmDialog.tsx` | |
| CONF-3 | meets | `Shared/ConfirmDialog.tsx` | |
| CONF-4 | meets | `Shared/ConfirmDialog.tsx` | |
| CONF-5 | meets | `Shared/ConfirmDialog.tsx` | |
| CONF-6 | partly | `Admin/AdminUserPage.tsx`, `Profile/tabs/SecurityTab.tsx` | The admin area asks for the tick. Deleting your own account asks for your sign-in details and not for the tick. |
| CONF-7 | doesn't | `Shared/DiscardChangesDialog.tsx` | Notes and the side panel ask before discarding. The rule wants a draft kept silently. |
| CONF-8 | meets | `Shared/Dialog.tsx` | A bottom sheet under 600px. |

## Sign-in

| Rule | Status | Where | Notes |
| --- | --- | --- | --- |
| AUTH-1 | doesn't | `Login.tsx` | Email with password, single sign-on, and QR pairing for the Android app are all offered. The owner chose these before this check, so this needs a waiver or a new decision. |
| AUTH-2 | partly | `Auth/AuthPageShell.tsx` | The pages have their own layout, not compared with the split layout in detail. |
| AUTH-3, AUTH-4 | n.a. | | They depend on the method chosen under AUTH-1. |
| AUTH-5 | partly | `Register.tsx` | One flow with single sign-on, two with a password. |
| AUTH-6 | partly | `Login.tsx` | Not checked for every link. |
| AUTH-7 | n.a. | | Native apps. |
| AUTH-8 | doesn't | `Auth/OIDCCallback.tsx` | No Manatee ID video. |
| AUTH-9 | meets | `docs/35-admin-area.md` | Single sign-on accepts the provider's email as it is. |

## Consent

| Rule | Status | Where | Notes |
| --- | --- | --- | --- |
| CONSENT-1 to CONSENT-3, CONSENT-6 | doesn't | `Auth/LegalLinks.tsx` | Policy links are shown when set, with no gate and no record. The policies are drafts the owner has not approved. |
| CONSENT-4, CONSENT-5 | n.a. | | No minimum age has been set. |
| CONSENT-7 | n.a. | | No optional cookies. |
| CONSENT-8 | doesn't | `Profile/` | No Privacy and Terms section. |

## Account

| Rule | Status | Where | Notes |
| --- | --- | --- | --- |
| ACCT-1 to ACCT-3 | doesn't | `Profile/` | Profile has its own list of sections, some about the workspace. |
| ACCT-4 | partly | `Profile/tabs/SecurityTab.tsx` | Changing the email has not been compared with the rule in detail. |
| ACCT-5 | doesn't | `Profile/tabs/SecurityTab.tsx` | Deletes at once, not an hour later. |
| ACCT-6 | partly | `backend/modules/users/service.js` | The last administrator cannot delete their account. Shared projects and areas are not checked. |
| ACCT-7, ACCT-8 | partly | `Onboarding/` | Setup can be skipped. The name step was not checked. |

## Forms

| Rule | Status | Where | Notes |
| --- | --- | --- | --- |
| FORM-1 to FORM-9 | partly | forms across the app | Forms have not been moved to one shared pattern. Some mark required fields and check early, others do not. |

## Copy

| Rule | Status | Where | Notes |
| --- | --- | --- | --- |
| COPY-1 | partly | `public/locales/en` | |
| COPY-2 | partly | `public/locales/en` | Title Case in the navigation, confirmations and Today. Other buttons still use sentence case. |
| COPY-3 | partly | `public/locales/en` | Done for confirmations. |
| COPY-4 | partly | `public/locales/en` | See FEED-8. |
| COPY-5 | meets | `public/locales/en` | English only. |
| COPY-6 | partly | | A 12 or 24 hour setting exists beside the locale's default. |
| COPY-7 | partly | `public/locales/en` | Sign Out is used in the app. |
| COPY-8 | meets | | |

## Versions

| Rule | Status | Where | Notes |
| --- | --- | --- | --- |
| VER-1 | meets | `package.json` | Continues the original project's numbers. |
| VER-2, VER-3 | meets | `package.json` | 2.1.7 became 2.2.0 with this work. A later release of the original project may use the same number. |

## Suggested additions to the standards

- Where a version may be shown. The contract covers numbering only. The owner's decision for this app: people do not see it in the navigation, and admins find it in the admin area.
- What a sidebar product does with search, notifications and quick capture, which now sit in the top bar.

## Waivers

| Pattern | Granted | What is allowed |
| --- | --- | --- |
| Sidebar groups never fold (`patterns/navigation`) | By the owner, 2026-12-27 | Projects, Areas, Notes, Tags, People, Boards, Reports and Views unfold their own items inside the sidebar. The groups themselves (Organize, Track, Favorites) are always open. |
