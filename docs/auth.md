# Sign-in, users, and roles

MiniPaaS keeps its own accounts and sessions. People sign in with GitHub through the same
GitHub App that builds their code; signing in grants no repository access (that still comes
from installing the App, see [github.md](github.md)). Other sign-in methods can be added later
without changing accounts.

> **Status:** done in the API and the dashboard (sign-in page, user menu with sign-out, admin
> Users page). Not yet tried against a real GitHub App: follow the setup below.

## Modes

`AUTH_MODE` in `.env` picks how requests are authenticated:

| Mode            | Who you are                                     | Where it may run                                                       |
| --------------- | ----------------------------------------------- | ---------------------------------------------------------------------- |
| `dev` (default) | Every request is the local admin                | Loopback only (`API_HOST=127.0.0.1`), never with `NODE_ENV=production` |
| `github`        | Whoever signed in; a session cookie per browser | Anywhere; the only mode allowed off loopback                           |

Dev mode keeps `curl` working locally. Browsers on other websites are refused even in dev
mode (see [CSRF](#csrf)).

## Setting up GitHub sign-in

1. In your GitHub App's settings (**Settings → Developer settings → GitHub Apps → your app**):
   - **Callback URL:** `<dashboard origin>/api/v1/auth/github/callback`, e.g.
     `http://localhost:3000/api/v1/auth/github/callback`.
   - Leave **Request user authorization (OAuth) during installation** off.
   - Under **Client secrets**, generate a secret. GitHub shows it once.
2. In `.env`:

   ```bash
   AUTH_MODE=github
   GITHUB_APP_CLIENT_ID=Iv23...            # "Client ID" on the App's page, not the App ID
   GITHUB_APP_CLIENT_SECRET=...            # the secret from step 1; never commit it
   DASHBOARD_ORIGIN=http://localhost:3000  # https unless it's localhost
   BOOTSTRAP_ADMIN_GITHUB_LOGIN=your-login # becomes the first admin
   ```

3. Restart the API and the dashboard, open `http://localhost:3000` (the same origin as
   `DASHBOARD_ORIGIN`; `127.0.0.1` would be a different origin), and sign in as
   `BOOTSTRAP_ADMIN_GITHUB_LOGIN`. That account becomes an
   admin. The variable only works while there is no active admin, so it does nothing once
   you've signed in (a renamed or reused GitHub login can't take it over later).

If you used dev mode before, hand your projects and GitHub installations to your new account
once, after your first sign-in:

```bash
pnpm auth:claim-dev-data your-login
```

## Inviting people

Only invited people can sign in. An admin invites a GitHub username with a role on the
dashboard's Users page (`POST /api/v1/invites`, see [api.md](api.md#users-and-invites)). MiniPaaS looks the username
up on GitHub at that moment and stores GitHub's numeric user id, so the invite stays with
that account even if the name changes hands. Invites last 7 days and are used up by the first
sign-in. Anyone else who signs in is refused and nothing is created for them.

## Roles

| Role        | Can                                                                                                      |
| ----------- | -------------------------------------------------------------------------------------------------------- |
| `DEVELOPER` | Create projects; see and change only their own projects, apps, and GitHub installations                  |
| `ADMIN`     | Everything a developer can, plus manage users and invites, and see and delete anyone's projects and apps |

Admins don't deploy, add apps to, or change settings in projects they don't own. Admins
can't change their own role or disable themselves, and MiniPaaS always keeps at least one
active admin.

Disabling a user signs them out everywhere and blocks sign-in. Their apps keep running until
an admin deletes them. Users are never deleted, because projects and the audit history refer
to them.

## Sessions

- The cookie `mp_session` holds a random token; the database only stores its SHA-256, so a
  database leak doesn't give anyone a working session.
- The cookie is `HttpOnly` (page scripts can't read it), `SameSite=Lax`, and `Secure` unless
  the dashboard runs on plain-http localhost.
- A session ends after 7 days without use, or 30 days after sign-in, whichever comes first.
  Signing out ends it at once.
- The GitHub token from signing in is used once to read your GitHub id and username, then
  revoked. MiniPaaS never stores it.

Sign-in start and callback are limited to 20 attempts per client address per 10 minutes.

## CSRF

Every request that changes something (anything but GET, HEAD, OPTIONS) must carry an
`Origin` header:

- In `github` mode it must equal `DASHBOARD_ORIGIN`, or the API answers
  `403 ORIGIN_REJECTED`.
- In `dev` mode a missing `Origin` is fine, so curl works. A browser page on any non-local
  site is refused.

## What gets audited

Sign-ins (`auth.signed_in`), refused sign-ins (`auth.sign_in_refused`, with the reason),
sign-outs, invites and revoked invites, role changes, and disabling or enabling users. These
events store the GitHub username, never tokens, codes, or cookies.
