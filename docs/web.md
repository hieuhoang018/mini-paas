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
| `/projects/:id/settings`          | Name, slug, namespace, and delete (only once the project has no apps)                                             |
| `/projects/:id/apps/new`          | Four-step wizard: source (public image or GitHub repository), image or repository and branch, settings, review    |
| `/apps/:id`                       | Live health (pods, restarts, reasons), latest deployment, source, and recent activity                             |
| `/apps/:id/deploys`               | Deploy history with status filter, search, older pages, and "Roll back to this"                                   |
| `/apps/:id/deploys/:deploymentId` | Timeline, settings used, the commit and digest for builds, the failure code with a hint and "Retry", and its logs |
| `/apps/:id/builds`                | GitHub apps only: builds with status, commit, run link, and the deployment or why it wasn't deployed              |
| `/apps/:id/logs`                  | Recent output per pod: line count, previous container, search, follow or pause, copy, download                    |
| `/apps/:id/settings`              | Image, port, health check, CPU and memory ("Save and deploy"), GitHub source (read-only), the URL, and delete     |
| `/github`                         | Linked GitHub accounts and their repositories, "Install GitHub App", and the App's permissions                    |
| `/github/setup`                   | The GitHub App's setup URL: links the installation GitHub sends back, then confirms or explains why it couldn't   |

The sidebar links to Projects (highlighted inside any project or app) and GitHub, shows
whether the cluster is reachable (`GET /api/v1/cluster`, every 15s), and has the theme
toggle (dark by default, light, remembered per browser).

Pages refresh by themselves while a deploy or deletion is in progress. Live health
refreshes every 4s and followed logs every 3s; polling pauses while the tab is hidden.

Settings only change through a deploy, as in the API: "Save and deploy", "Retry", and
"Roll back" all start a new deployment with the chosen settings. Deleting asks you to type
the slug.

GitHub apps deploy their successful builds ([github.md](github.md)). Their Deploy button and
"Save and deploy" redeploy the current pinned image (`…@sha256:…`); before the first build is
deployed there is nothing to redeploy, so both wait. The repository, branch, and workflow
can't be changed after creating the app.

Not in the dashboard yet, because the platform doesn't support them: environment variables
and secrets, custom domains, changing an app's GitHub repository or branch, usage metrics,
renaming, quotas, users, and login.

## How it talks to the API

- Pages are server components that call the API directly, so they render with data.
- Forms and live panels run in the browser and call `/api/v1/...` on the dashboard's own
  origin; a route handler (`src/app/api/[...path]/route.ts`) forwards those calls to the
  API, passing only the method, path, query, body, and content headers (no cookies). The
  browser never needs the API's address, and no API or Kubernetes credentials reach it. If
  the API is down, the proxy answers `502` with `API_UNREACHABLE`.
- Response types come from `@minipaas/contracts`, the same package the API's mappers use,
  so a changed response shape fails the dashboard's typecheck.
- Errors are shown with the API's own `message` (which never contains internals) or with
  the dashboard's wording if the API can't be reached. Validation errors appear next to the
  field they belong to.

The dashboard works with dev auth (`AUTH_MODE=dev`), where everyone is the local admin. The
API already supports GitHub sign-in ([auth.md](auth.md)); the dashboard's sign-in page and
cookie forwarding come in the next step.

## Design

The look follows the "MiniPaaS Obsidian" design system: tonal dark surfaces with 1px
borders, one indigo accent, status colours used only for operational state and always
paired with a word, Geist for the interface, and JetBrains Mono for ids, images, URLs, and
logs. Tokens and shared classes are in `src/app/globals.css`; component-specific styles are
CSS modules next to each component.

## Layout

```text
apps/web/src/
  app/              routes only: a page.tsx per route, layouts, not-found, error, and the
                    api/ proxy route
  components/       shell/ (sidebar, top bar, theme), ui/ (shared pieces), and one folder per
                    feature: projects, applications, deployments, logs, activity
  lib/api/          typed API calls, one file per resource; http.ts, api-error.ts, proxy.ts
  lib/format/       pure display helpers (time, status, ids, resources, audit, failure hints)
  hooks/            use-polling.ts
apps/web/test/      mirrors src/ (Vitest, jsdom, Testing Library, user-event)
```
