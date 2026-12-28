# Dashboard (apps/web)

A Next.js dashboard for the platform: create projects and apps, deploy, and see what is
running, what happened, and what the app is printing.

## Running locally

The dashboard needs the API (and the worker, for deploys to actually happen):

```bash
pnpm build:packages
pnpm --filter @minipaas/api dev      # http://127.0.0.1:3001
pnpm --filter @minipaas/worker dev   # needs the cluster (pnpm cluster:up)
pnpm --filter @minipaas/web dev      # http://127.0.0.1:3000
```

It listens on `127.0.0.1` only. `API_URL` (default `http://127.0.0.1:3001`) is where it
finds the API; set it in the environment if your API runs elsewhere. It's read when the
server runs, so a built dashboard can point at any API without rebuilding.

## Pages

| Page                              | Shows                                                                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `/`                               | Projects as a grid or list with app status summaries, a filter, and "Create project"                              |
| `/projects/:id`                   | The project's apps, its recent activity, and "Create application"                                                 |
| `/projects/:id/settings`          | Name, slug, namespace, resource quota (CPU, memory, apps in use), and delete (only once the project has no apps)  |
| `/projects/:id/apps/new`          | Four-step wizard: source (public image or GitHub repository), image or repository and branch, settings, review    |
| `/apps/:id`                       | Live health (pods, restarts, reasons), latest deployment, source, and recent activity                             |
| `/apps/:id/deploys`               | Deploy history with status filter, search, older pages, and "Roll back to this"                                   |
| `/apps/:id/deploys/:deploymentId` | Timeline, settings used, the commit and digest for builds, the failure code with a hint and "Retry", and its logs |
| `/apps/:id/builds`                | GitHub apps only: builds with status, commit, run link, and the deployment or why it wasn't deployed              |
| `/apps/:id/logs`                  | Recent output per pod: line count, previous container, search, follow or pause, copy, download                    |
| `/apps/:id/settings`              | Image, port, health check, CPU and memory, environment variables, GitHub source (read-only), the URL, and delete  |
| `/github`                         | Linked GitHub accounts and their repositories, "Install GitHub App", and the App's permissions                    |
| `/github/setup`                   | The GitHub App's setup URL: links the installation GitHub sends back, then confirms or explains why it couldn't   |
| `/admin`                          | Admins only: platform overview (tiles, 14-day deploy chart, cluster and workers, recent jobs and failures)        |
| `/users`                          | Admins only: users (role, disable/enable, last sign-in), pending invites, and "Invite user"                       |
| `/sign-in`                        | "Sign in with GitHub", with the reason when the last sign-in failed; skipped when you're already signed in        |

The sidebar links to Projects (highlighted inside any project or app), GitHub, and, for
admins, Overview and Users. It shows whether the cluster is reachable (`GET /api/v1/cluster`, every 15s),
who you are (name, `@login`, an Admin badge; in dev mode a "Dev mode" badge), a menu with
"Sign out", and the theme toggle (dark by default, light, remembered per browser).

Admins get a Mine / All switch on `/` that lists every user's projects with their owner. On
someone else's project or app they see a notice, and "Create application", Deploy, Retry,
Roll back, and "Save and deploy" are disabled: admins can view and delete, but only the owner
changes a project ([auth.md](auth.md#roles)).

Pages refresh by themselves while a deploy or deletion is in progress. Live health
refreshes every 4s and followed logs every 3s; polling pauses while the tab is hidden.

Settings only change through a deploy, as in the API: "Save and deploy", "Retry", and
"Roll back" all start a new deployment with the chosen settings. Deleting asks you to type
the slug.

GitHub apps deploy their successful builds ([github.md](github.md)). Their Deploy button and
"Save and deploy" redeploy the current pinned image (`…@sha256:…`); before the first build is
deployed there is nothing to redeploy, so both wait. The repository, branch, and workflow
can't be changed after creating the app.

Environment variables ([env-vars.md](env-vars.md)) have their own "Save and deploy" in
Settings. Plain values are edited in place; secrets show as dots, with Replace to set a new
value. A variable's kind is chosen when it's added. A never-deployed app, a GitHub app
without a deployed build, or an app with a deployment running only saves; the variables
apply with the next deploy. Admins see others' variables read-only. Without
`ENV_ENCRYPTION_KEYS` the section says variables are turned off.

At the projects or apps limit ([limits.md](limits.md)), "Create project" or "Create
application" is disabled with a line saying why. A deploy over the project quota shows the
API's message; the quota card in project settings turns amber when a resource is 90% used.

Not in the dashboard yet, because the platform doesn't support them: custom domains, changing an app's GitHub repository or branch, usage metrics,
renaming, changing limits per user or project, listing or revoking your other sessions.

## How it talks to the API

- Pages are server components that call the API directly, so they render with data.
- Forms and live panels run in the browser and call `/api/v1/...` on the dashboard's own
  origin; a route handler (`src/app/api/[...path]/route.ts`) forwards those calls to the
  API. It passes the method, path, query, body, content headers, `Origin` (for the API's
  CSRF check), `X-Forwarded-For` (for the sign-in rate limit), and only the `mp_session` and
  `mp_oauth` cookies. Back to the browser it passes the status, body, `Location` (sign-in
  redirects to GitHub and back), and `Set-Cookie`. The browser never needs the API's address,
  and no API or Kubernetes credentials reach it. If the API is down, the proxy answers `502`
  with `API_UNREACHABLE`.
- Server components send the session cookie of the request they're rendering, and nothing
  else.
- Response types come from `@minipaas/contracts`, the same package the API's mappers use,
  so a changed response shape fails the dashboard's typecheck.
- Errors are shown with the API's own `message` (which never contains internals) or with
  the dashboard's wording if the API can't be reached. Validation errors appear next to the
  field they belong to.

Every page except `/sign-in` lives in the `app/(dashboard)/` route group, whose layout asks
the API who you are (`GET /api/v1/me`) and redirects to `/sign-in` without a session. A
session that ends while a page is open (a `401` in the browser) also goes to `/sign-in`.
In dev mode (`AUTH_MODE=dev`) everyone is the local admin, so the sign-in page never shows.
Setting up GitHub sign-in: [auth.md](auth.md).

## Design

The look follows the "MiniPaaS Obsidian" design system: tonal dark surfaces with 1px
borders, one indigo accent, status colours used only for operational state and always
paired with a word, Geist for the interface, and JetBrains Mono for ids, images, URLs, and
logs. Tokens and shared classes are in `src/app/globals.css`; component-specific styles are
CSS modules next to each component.

## Layout

```text
apps/web/src/
  app/              routes only: (dashboard)/ (every signed-in page, its layout, not-found,
                    error), sign-in/, and the api/ proxy route
  components/       shell/ (sidebar, user menu, top bar, theme), ui/ (shared pieces), and one
                    folder per feature: projects, applications, deployments, logs, activity,
                    github, users, auth
  lib/api/          typed API calls, one file per resource; http.ts, api-error.ts, proxy.ts
  lib/auth/         the API's cookie names and the proxy's cookie filter
  lib/format/       pure display helpers (time, status, ids, resources, audit, failure hints)
  hooks/            use-polling.ts
apps/web/test/      mirrors src/ (Vitest, jsdom, Testing Library, user-event)
```
