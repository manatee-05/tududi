# Public Pages

[← Back to Index](../CLAUDE.md)

---

Three pages open without signing in. The server writes them as plain HTML, so they also work without scripts.

| Address | What it shows |
| --- | --- |
| `/` | The name Tasks, what the app does, links to your policies and a **Sign in** button. When [Google linking](33-google-calendar.md) is set up, also how Google data is used. Someone who is signed in goes to the app instead. |
| `/privacy` | Your privacy policy |
| `/terms` | Your terms of service |

The pages are in English only.

## Adding your policies

Tasks comes without policies, because only the person who runs the server can say what they promise. The ones in `backend/modules/landing` belong to tududi Cloud and are not yours to use.

Write each one in a Markdown file, starting with a `# Title`, and name the files:

| Variable | Value |
| --- | --- |
| `TUDUDI_PRIVACY_FILE` | Path of the privacy policy, for example `/app/legal/privacy.md` |
| `TUDUDI_TERMS_FILE` | Path of the terms of service |

- With Docker Compose, put the files in a folder and mount it: `./legal:/app/legal:ro`.
- With Helm, add `--set-file legal.privacyPolicy=privacy.md --set-file legal.terms=terms.md`. The chart sets the variables.
- With plain Kubernetes manifests, run `kubectl create configmap tududi-legal --from-file=privacy.md --from-file=terms.md`, mount it at `/app/legal` and set the variables.

A file that is missing, is empty or still has a gap in capitals, such as `[LEGAL NAME]`, is not shown, and the server log says why. Changes to a file show without a restart.

If your policies are on another site, set `TUDUDI_PRIVACY_URL` and `TUDUDI_TERMS_URL` to their addresses instead. An address wins over a file in the links.

The links are at the bottom of the main page, the sign-in pages and the Android app's sign-in screen.

## What to enter at Google

Google Cloud console → Google Auth Platform → **Branding**. With the server at `https://tasks.example.com`:

| Field | Value |
| --- | --- |
| App name | `Tasks` |
| Application home page | `https://tasks.example.com/` |
| Application privacy policy link | `https://tasks.example.com/privacy` |
| Application terms of service link | `https://tasks.example.com/terms` |
| Authorized domains | `example.com` |

Google's rules for [the home page](https://support.google.com/cloud/answer/13807376) and [the privacy policy](https://support.google.com/cloud/answer/13806988) ask for this:

- The home page is not only a sign-in form. It says what the app does and why it asks for Google data, and links the same privacy policy as the consent screen.
- The domain is yours, and an owner or editor of the Google Cloud project has verified it in [Search Console](https://search.google.com/search-console).
- The privacy policy says which Google data is read, how it is used, stored, shared and deleted, and that it is not used to train AI models. Google turns down templates and policies with gaps.
