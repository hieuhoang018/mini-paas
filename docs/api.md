# API reference (v1)

Base URL: `http://127.0.0.1:3001`. All resource routes are under `/api/v1` and return JSON.

> **Auth:** with the default `AUTH_MODE=dev`, every request acts as a local admin and the
> API only listens on `127.0.0.1`; the curl examples below assume this. With
> `AUTH_MODE=github`, requests need a session cookie and state changes need the dashboard's
> `Origin`. See [auth.md](auth.md).

## Running locally

```bash
pnpm db:up && pnpm db:migrate
pnpm build:packages
pnpm --filter @minipaas/api dev   # http://127.0.0.1:3001
curl http://127.0.0.1:3001/api/v1/me
```

Settings come from the root `.env` (see `.env.example`): `API_HOST`, `API_PORT`,
`APP_DOMAIN`, `APP_PUBLIC_PORT`, `AUTH_MODE` and its settings ([auth.md](auth.md)),
`DEV_ADMIN_EMAIL`, and `KUBE_CONTEXT` (read-only cluster access for logs and runtime status;
without it the API still starts and those return 503).

`GET /api/v1/me` returns the caller: `{ "id", "name", "email", "role", "githubLogin",
"authMode" }`. `name` is what the dashboard shows (display name, else GitHub username or
email); `email` can be `null`; `role` is `ADMIN` or `DEVELOPER`; `githubLogin` is the GitHub
username they sign in with (`null` for the dev admin); `authMode` is `dev` or `github`.

**Who sees what:** developers see only their own projects; anyone else's answer `404`, as if
they didn't exist. Admins see and may delete every project and app, but adding apps to or
deploying someone else's project answers `403 NOT_OWNER`. `ProjectDto.ownerId` tells the two
apart, and `ProjectDto.owner` (`{ "id", "name" }`) names the owner.

## Errors

Every error has the same shape:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Request validation failed",
    "details": { "issues": [{ "path": "image", "message": "..." }] }
  }
}
```

| Status | Code                                                            | When                                             |
| ------ | --------------------------------------------------------------- | ------------------------------------------------ |
| 400    | `VALIDATION_FAILED`                                             | Body, params, or query failed validation         |
| 400    | `BAD_REQUEST`                                                   | Malformed JSON or similar                        |
| 400    | `CONFIRMATION_MISMATCH`                                         | A delete's `?confirm=` isn't the resource's slug |
| 400    | `INVALID_INSTALL_STATE`                                         | GitHub install link expired or not started here  |
| 400    | `REPOSITORY_NOT_ACCESSIBLE`, `BRANCH_NOT_FOUND`                 | GitHub source the App can't build                |
| 400    | `UNSUPPORTED_REPOSITORY_NAME`, `GITHUB_APP_IMAGE`               | GitHub source or deploy not allowed              |
| 400    | `INVALID_WEBHOOK`                                               | Signed webhook with bad headers or body          |
| 401    | `INVALID_SIGNATURE`                                             | Webhook signature missing or wrong               |
| 400    | `GITHUB_USER_NOT_FOUND`                                         | Invite for a username GitHub doesn't know        |
| 400    | `ENV_VAR_UNKNOWN`                                               | `keep` for a variable that isn't a stored secret |
| 401    | `UNAUTHORIZED`                                                  | Not signed in (no or expired session)            |
| 403    | `ORIGIN_REJECTED`                                               | State change without the dashboard's `Origin`    |
| 403    | `ADMIN_ONLY`, `NOT_OWNER`, `CANNOT_CHANGE_SELF`                 | Signed in, but not allowed                       |
| 404    | `NOT_FOUND`                                                     | Missing, or owned by another user                |
| 409    | `SLUG_TAKEN`, `HOSTNAME_TAKEN`, `DEPLOYMENT_IN_PROGRESS`        | Conflicts                                        |
| 409    | `APPLICATION_DELETING`, `PROJECT_DELETING`, `PROJECT_NOT_EMPTY` | Conflicts with a deletion                        |
| 409    | `INSTALLATION_LINKED_ELSEWHERE`, `INSTALLATION_SUSPENDED`       | GitHub installation can't be used                |
| 409    | `LAST_ADMIN`, `ALREADY_A_USER`, `INVITE_EXISTS`                 | User or invite conflicts                         |
| 409    | `PROJECT_LIMIT_REACHED`, `APP_LIMIT_REACHED`                    | At the projects or apps limit                    |
| 409    | `PROJECT_QUOTA_EXCEEDED`                                        | The deploy wouldn't fit the project quota        |
| 500    | `INTERNAL_ERROR`                                                | Unexpected; details are logged, never returned   |
| 502    | `GITHUB_UNAVAILABLE`                                            | GitHub failed; `details.githubCode` says how     |
| 503    | `CLUSTER_UNAVAILABLE`                                           | Logs or runtime requested, cluster unreachable   |
| 503    | `GITHUB_NOT_CONFIGURED`                                         | GitHub endpoint used, no GitHub App configured   |
| 503    | `SIGN_IN_NOT_CONFIGURED`                                        | Invite created while `AUTH_MODE=dev`             |
| 503    | `ENV_VARS_NOT_CONFIGURED`                                       | Variables used without `ENV_ENCRYPTION_KEYS`     |

## Health

| Method | Path            | Response                                                       |
| ------ | --------------- | -------------------------------------------------------------- |
| GET    | `/health/live`  | `200 { "status": "ok" }` while the process runs                |
| GET    | `/health/ready` | `200` when all dependencies are up, `503` otherwise, per check |

## Resources

| Method | Path                                                  | Success |
| ------ | ----------------------------------------------------- | ------- |
| GET    | `/api/v1/auth/github/start` (browser, github mode)    | 302     |
| GET    | `/api/v1/auth/github/callback` (browser, from GitHub) | 302     |
| POST   | `/api/v1/auth/sign-out`                               | 204     |
| GET    | `/api/v1/me`                                          | 200     |
| GET    | `/api/v1/admin/overview` (admins)                     | 200     |
| GET    | `/api/v1/cluster`                                     | 200     |
| POST   | `/api/v1/projects`                                    | 201     |
| GET    | `/api/v1/projects` (`?all=true`: everyone's, admins)  | 200     |
| GET    | `/api/v1/projects/:projectId`                         | 200     |
| GET    | `/api/v1/projects/:projectId/quota`                   | 200     |
| DELETE | `/api/v1/projects/:projectId?confirm=<slug>`          | 202     |
| POST   | `/api/v1/projects/:projectId/applications`            | 201     |
| GET    | `/api/v1/projects/:projectId/applications`            | 200     |
| GET    | `/api/v1/applications/:applicationId`                 | 200     |
| DELETE | `/api/v1/applications/:applicationId?confirm=<slug>`  | 202     |
| POST   | `/api/v1/applications/:applicationId/deployments`     | 202     |
| GET    | `/api/v1/applications/:applicationId/deployments`     | 200     |
| GET    | `/api/v1/deployments/:deploymentId`                   | 200     |
| GET    | `/api/v1/applications/:applicationId/env`             | 200     |
| PUT    | `/api/v1/applications/:applicationId/env` (owner)     | 200     |
| GET    | `/api/v1/applications/:applicationId/builds`          | 200     |
| GET    | `/api/v1/applications/:applicationId/logs`            | 200     |
| GET    | `/api/v1/applications/:applicationId/runtime`         | 200     |
| GET    | `/api/v1/applications/:applicationId/events`          | 200     |
| GET    | `/api/v1/projects/:projectId/events`                  | 200     |
| GET    | `/api/v1/github/status`                               | 200     |
| GET    | `/api/v1/github/install-url`                          | 200     |
| POST   | `/api/v1/github/installations`                        | 201/200 |
| GET    | `/api/v1/github/installations`                        | 200     |
| GET    | `/api/v1/github/installations/:id/repositories`       | 200     |
| POST   | `/api/v1/github/webhooks` (GitHub only, signed)       | 202/200 |
| GET    | `/api/v1/users` (admin)                               | 200     |
| PATCH  | `/api/v1/users/:userId` (admin)                       | 200     |
| GET    | `/api/v1/invites` (admin)                             | 200     |
| POST   | `/api/v1/invites` (admin)                             | 201     |
| DELETE | `/api/v1/invites/:inviteId` (admin)                   | 204     |

Lists return `{ "items": [...] }`. Deployment history and builds are paginated, newest first:
`?limit=1..100` (default 20) and `?cursor=<nextCursor from the previous page>`.

### Cluster status

```bash
curl localhost:3001/api/v1/cluster
# {"status": "reachable", "checkedAt": "2026-11-29T10:00:00.000Z"}
```

Whether the platform can reach Kubernetes right now: `reachable`, `unreachable` (no answer
within 3 seconds), or `not_configured` (the API runs without `KUBE_CONTEXT`). Always 200.

### Create a project

```bash
curl -X POST localhost:3001/api/v1/projects -H 'content-type: application/json' \
  -d '{"name": "Demo Shop"}'
```

`slug` is optional (derived from `name`) and must be unique among your projects. The
response includes `namespace` and `status` (`ACTIVE`, or `DELETING` once deletion was
requested).

### Create an application

```bash
curl -X POST localhost:3001/api/v1/projects/$PROJECT_ID/applications \
  -H 'content-type: application/json' \
  -d '{"name": "Hello", "image": "nginx:1.28-alpine", "containerPort": 80}'
```

| Field             | Required | Notes                                                                                                                                                     |
| ----------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`            | yes      | 1–100 chars                                                                                                                                               |
| `slug`            | no       | Derived from `name`; becomes the hostname `<slug>.localhost`; must be unique across all apps; `api`, `www`, `admin`, `dashboard`, `minipaas` are reserved |
| `image`           | one of   | Public OCI image reference, e.g. `ghcr.io/owner/app:1.2.3`                                                                                                |
| `github`          | one of   | Build from a repository instead: `{ "installationId", "repositoryId", "branch"? }` (see [GitHub](#github))                                                |
| `containerPort`   | yes      | 1–65535                                                                                                                                                   |
| `resources`       | no       | `{ "cpuMillicores": 10–2000 (100), "memoryMiB": 16–4096 (128) }`                                                                                          |
| `healthCheckPath` | no       | e.g. `/healthz`; without it, health checks are a TCP connect                                                                                              |

The response includes `hostname`, `url`, `status` (`NOT_DEPLOYED`, `DEPLOYING`, `RUNNING`,
`FAILED`, `DELETING`), `latestDeployment`, and `source`: `{"type": "IMAGE"}` for apps created
this way. Apps built from GitHub have
`{"type": "GITHUB", "repository": "owner/name", "branch": "main", "workflowPath": "..."}`, and
their `image` is the repository builds push to, without a tag (e.g. `ghcr.io/owner/name`).

### Deploy

```bash
curl -X POST localhost:3001/api/v1/applications/$APP_ID/deployments
# 202 {"deploymentId": "...", "status": "QUEUED"}
```

The body is optional. Any of `image`, `containerPort`, `resources`, `healthCheckPath` (or
`null` to go back to TCP checks) overrides the app's settings for this deploy _and_ is saved
as the new setting. Only one deployment per app can be `QUEUED` or `APPLYING` at a time;
another request returns `409 DEPLOYMENT_IN_PROGRESS`. A deploy that wouldn't fit the
project's CPU, memory, or pod quota during its rollout returns `409 PROJECT_QUOTA_EXCEEDED`
with `details: { resource, needed, limit }` (see [limits.md](limits.md)).

A GitHub app deploys its builds. By hand it only accepts an `image` pinned to a digest of its
own repository (`ghcr.io/owner/name@sha256:…`, i.e. an earlier deployment: retry or roll
back), which isn't saved as the app's image; anything else is `400 GITHUB_APP_IMAGE`.

Poll `GET /api/v1/deployments/:id` for `status`: `QUEUED` → `APPLYING` → `READY` | `FAILED`
(with `error.code` and a safe `error.message`). A deployment also has `trigger` (`MANUAL`, or
`GITHUB_BUILD` for a deployed build), `commitSha` (null for image apps), and `build`
(`{id, commitMessage, runUrl}` of the build that produced it, else null), and `durationMs`
(queued to finished; null until it finishes). The [worker](worker.md) does the actual
deploy; deployments stay `QUEUED` until it is running. Error codes are listed there.

### Admin overview

`GET /api/v1/admin/overview` (admins; others get `403 ADMIN_ONLY`) returns counts of
projects and apps by status, deployments finished in the last 14 days (`ready`, `failed`,
`successRate`, `medianDurationMs`, and `daily` per UTC day), the job backlog (`pending`,
`running`, `oldestPendingAt`), `workers` from their heartbeats (`online` when seen in the
last 30s, `clusterOk`), and the 10 latest jobs and failed deployments. See
[operations.md](operations.md).

### Limits and quotas

```bash
curl localhost:3001/api/v1/projects/$PROJECT_ID/quota
# {"apps": {"used": 3, "limit": 10}, "cpuMillicores": {"used": 400, "limit": 4000},
#  "memoryMiB": {"used": 384, "limit": 8192}, "pods": {"used": 3, "limit": 20}}
```

`used` counts apps deployed at least once. `GET /api/v1/me` includes
`limits: { projectsPerUser, appsPerProject }`. Creating past them returns
`409 PROJECT_LIMIT_REACHED` or `409 APP_LIMIT_REACHED` with `details: { limit }`. See
[limits.md](limits.md).

### Environment variables

```bash
curl -X PUT localhost:3001/api/v1/applications/$APP_ID/env \
  -H 'content-type: application/json' -H 'origin: http://localhost:3000' \
  -d '{"variables": [
        {"name": "LOG_FORMAT", "secret": false, "value": "json"},
        {"name": "DATABASE_URL", "secret": true, "value": "postgres://..."},
        {"name": "API_KEY", "secret": true, "keep": true}
      ]}'
curl localhost:3001/api/v1/applications/$APP_ID/env
```

Both return `{ "variables": [{ "name", "secret", "value", "updatedAt" }] }`, sorted by name.
`value` is always `null` for a secret: secrets are write-only.

- `PUT` replaces the whole set: anything left out is removed. `{"secret": true, "keep": true}`
  leaves a stored secret as it is, since the client never has its value. Only the project
  owner can change variables; admins can read them.
- Names match `[A-Z_][A-Z0-9_]*` (at most 128 characters); `KUBERNETES_*` and `MINIPAAS_*`
  are reserved. At most 50 variables, 8 KiB per value, 64 KiB in total.
- Saving doesn't deploy. Each deployment copies the variables as they are when it's queued,
  so deploy after saving. A rollback (deploying an older image) uses the current variables.
- Needs `ENV_ENCRYPTION_KEYS` ([env-vars.md](env-vars.md)); without it, both answer `503`.

### Logs

```bash
curl "localhost:3001/api/v1/applications/$APP_ID/logs?tail=100"
```

Recent output of the app's container, per pod, newest pod first:

```json
{
  "applicationId": "...",
  "tail": 100,
  "previous": false,
  "pods": [
    {
      "pod": "app-01a21d882f4a-6d5f4f5bb5-bs5kq",
      "deploymentId": "...",
      "phase": "Running",
      "ready": true,
      "restartCount": 0,
      "lines": ["10.42.1.3 - - [28/Nov/2026:09:16:55 +0000] \"GET / HTTP/1.1\" 200 ..."],
      "truncated": false
    }
  ]
}
```

| Query      | Default | Meaning                                                          |
| ---------- | ------- | ---------------------------------------------------------------- |
| `tail`     | 200     | Last N lines per pod, 1–1000                                     |
| `previous` | false   | `true` reads the last crashed container (useful for crash loops) |

Limits: at most 3 pods, 256 KiB per pod, and lines longer than 4096 characters are cut
(`truncated: true` when anything was cut). Escape codes and control characters are
stripped. `pods` is empty when the app isn't running, and `lines` is empty when a
container has nothing to show yet (or there is no previous container). Logs are not
redacted: don't print secrets from your app.

### Runtime status

```bash
curl localhost:3001/api/v1/applications/$APP_ID/runtime
```

What is running right now, read live from the cluster (the app's `status` field is the
platform's record; this is the observed state):

```json
{
  "applicationId": "...",
  "desiredReplicas": 1,
  "readyReplicas": 0,
  "pods": [
    {
      "name": "app-01a21d882f4a-6d5f4f5bb5-bs5kq",
      "deploymentId": "...",
      "phase": "Running",
      "ready": false,
      "restartCount": 4,
      "reason": "CrashLoopBackOff",
      "createdAt": "2026-11-28T10:00:00.000Z"
    }
  ],
  "observedAt": "2026-11-28T10:05:00.000Z"
}
```

`reason` explains an unhealthy pod: a container stuck waiting (`CrashLoopBackOff`,
`ImagePullBackOff`), how the last container ended (`OOMKilled`, `Error`), or
`Unschedulable`. It is `null` when the pod is fine. Pods are listed newest first.

### Audit events

```bash
curl localhost:3001/api/v1/projects/$PROJECT_ID/events
curl localhost:3001/api/v1/applications/$APP_ID/events
```

Who did what, newest first, paginated like deployment history. `actor` is `{ "id", "name" }`
for a user's action and `null` when the platform acted:

```json
{
  "items": [
    {
      "id": "...",
      "action": "deployment.failed",
      "actor": null,
      "projectId": "...",
      "applicationId": "...",
      "deploymentId": "...",
      "metadata": { "image": "ghcr.io/example/missing:1.0", "errorCode": "IMAGE_PULL_FAILED" },
      "createdAt": "2026-11-28T10:00:00.000Z"
    }
  ],
  "nextCursor": null
}
```

| Action                                                          | Recorded by                         |
| --------------------------------------------------------------- | ----------------------------------- |
| `project.created`, `application.created`, `deployment.queued`   | API (your user)                     |
| `application.env_updated` (`added`, `updated`, `removed` names) | API (your user)                     |
| `project.deletion_requested`, `application.deletion_requested`  | API (your user)                     |
| `github.installation_linked`                                    | API (your user)                     |
| `github.installation_removed`, `_suspended`, `_unsuspended`     | API, from a webhook (`actor: null`) |
| `build.succeeded`, `build.failed`, `build.cancelled`            | API, from a webhook (`actor: null`) |
| `deployment.ready`, `deployment.failed`                         | worker (`actor: null`)              |
| `deployment.queued` for a build, `build.not_deployed`           | worker (`actor: null`)              |
| `application.deleted`, `project.deleted`, `*.deletion_failed`   | worker (`actor: null`)              |

An event is written in the same transaction as the change it records, so a failed request
leaves no event. Events are kept after their project or app is deleted, but can only be
read through these endpoints while the project or app still exists.

### Delete

```bash
curl -X DELETE "localhost:3001/api/v1/applications/$APP_ID?confirm=web"
# 202 {"status": "DELETING"}
curl -X DELETE "localhost:3001/api/v1/projects/$PROJECT_ID?confirm=demo-shop"
```

Deletes are asynchronous and need `?confirm=<slug>`, so a stray request can't remove
anything. The [worker](worker.md) does the actual removal.

- **App:** marked `DELETING` right away; new deploys get `409 APPLICATION_DELETING`. The
  worker removes the app's Ingress, Service, and Deployment, then the app and its
  deployment history. `GET` returns 404 once it's done. Not allowed while a deployment is
  in progress (`409 DEPLOYMENT_IN_PROGRESS`).
- **Project:** only once it has no apps (`409 PROJECT_NOT_EMPTY`). Marked `DELETING`, so no
  new apps can be added (`409 PROJECT_DELETING`). The worker deletes the project's
  namespace, then the project.

Repeating a delete while it's pending is safe (no second job). If a deletion fails, the
resource stays `DELETING` and sending the delete again retries it.

### GitHub

These endpoints need a GitHub App configured (see [GitHub integration](github.md)); without
one, `GET /github/status` says `"configured": false` and the others answer
`503 GITHUB_NOT_CONFIGURED`. GitHub ids are strings in JSON.

1. `GET /api/v1/github/install-url` returns `{ "url", "expiresAt" }`. Send the browser to
   `url` to install the App on chosen repositories. The link carries a `state` bound to you,
   valid for 15 minutes (and only until the API restarts).
2. GitHub sends the browser back to the App's setup URL with `installation_id` and `state`.
   Post both:

   ```bash
   curl -X POST localhost:3001/api/v1/github/installations \
     -H 'content-type: application/json' \
     -d '{"installationId": "51234567", "state": "<state>"}'
   ```

   The API checks the installation with GitHub and links it to you: `201`, or `200` when it
   was already linked to you. An installation linked to another user is
   `409 INSTALLATION_LINKED_ELSEWHERE`.

3. `GET /api/v1/github/installations/:id/repositories` lists what the installation can access
   (`id`, `fullName`, `defaultBranch`, `private`).
4. Create an app with `github` instead of `image`:

   ```bash
   curl -X POST localhost:3001/api/v1/projects/$PROJECT_ID/applications \
     -H 'content-type: application/json' \
     -d '{"name": "Hello", "containerPort": 3000,
          "github": {"installationId": "<id>", "repositoryId": "812345678", "branch": "main"}}'
   ```

   `branch` defaults to the repository's default branch and must exist. Builds of
   `.github/workflows/minipaas.yml` on that branch deploy the app (coming in the next steps).

#### Builds

`GET /api/v1/applications/:id/builds` lists a GitHub app's builds (an image app has none):
`status` (`QUEUED`, `IN_PROGRESS`, `SUCCEEDED`, `FAILED`, `CANCELLED`), `runAttempt`,
`commitSha`, `commitMessage` (first line), `branch`, `conclusion` (GitHub's raw value),
`runUrl`, `imageDigest`, `deploymentId` once deployed, and `deployErrorCode` when a successful
build wasn't deployed (`IMAGE_NOT_FOUND`, `IMAGE_NOT_PUBLIC`, `INVALID_IMAGE`,
`REGISTRY_UNAVAILABLE`, `SUPERSEDED`, `PROJECT_QUOTA_EXCEEDED`, `INTERNAL_ERROR`; see
[worker.md](worker.md)).

#### Webhooks

`POST /api/v1/github/webhooks` is for GitHub, not for clients. It isn't tied to a user: the
`X-Hub-Signature-256` signature of the raw body (with `GITHUB_WEBHOOK_SECRET`) is the only
authentication. It needs `content-type: application/json` (otherwise `415`), plus
`X-GitHub-Event` and `X-GitHub-Delivery`.

| Answer                                                     | When                                   |
| ---------------------------------------------------------- | -------------------------------------- |
| `202 {"status": "processed", "outcome": "build_recorded"}` | Handled; `outcome` says what happened  |
| `200 {"status": "duplicate"}`                              | This delivery id was already handled   |
| `401 INVALID_SIGNATURE`                                    | Unsigned or altered; nothing is stored |
| `503 GITHUB_NOT_CONFIGURED`                                | No GitHub App configured               |

Outcomes include `pong`, `build_recorded`, `build_unchanged`, `no_matching_app`,
`ignored_trigger`, `ignored_fork`, `installation_removed`, `repository_renamed`,
`ignored_event`. See [GitHub integration](github.md#builds) for how builds are recorded.

## Sign-in

The browser reaches these through the dashboard's `/api` proxy (see [auth.md](auth.md)).

- `GET /auth/github/start` sets a short-lived signed cookie (`state` and PKCE verifier) and
  redirects to GitHub. Only in `AUTH_MODE=github`; otherwise `404`.
- `GET /auth/github/callback` checks `state`, signs the user in, sets `mp_session`, and
  redirects to the dashboard. On failure it redirects to `<dashboard>/sign-in?error=<reason>`:
  `not_invited`, `disabled`, `expired` (sign-in took over 10 minutes or didn't start in this
  browser), `cancelled`, `github` (GitHub failed), or `rate_limited`.
- `POST /auth/sign-out` ends the session and clears the cookie. It always answers `204`.

## Users and invites

Admins only; everyone else gets `403 ADMIN_ONLY`.

```bash
curl localhost:3001/api/v1/users
# {"items": [{"id": "...", "name": "Octo Cat", "email": null, "role": "ADMIN",
#   "githubLogin": "octocat", "disabled": false, "createdAt": "...", "lastSignInAt": "..."}]}

curl -X PATCH localhost:3001/api/v1/users/<id> -H 'content-type: application/json' \
  -d '{"role": "ADMIN"}'          # and/or {"disabled": true}

curl -X POST localhost:3001/api/v1/invites -H 'content-type: application/json' \
  -d '{"githubLogin": "octocat", "role": "DEVELOPER"}'
# 201 {"id", "githubLogin", "role", "invitedBy": {"id", "name"}, "createdAt", "expiresAt"}
```

- `PATCH /users/:id` takes `role` and/or `disabled`. Disabling signs the user out everywhere.
  You can't change yourself (`403 CANNOT_CHANGE_SELF`), and the last active admin can't be
  demoted or disabled (`409 LAST_ADMIN`).
- `POST /invites` looks the username up on GitHub (`400 GITHUB_USER_NOT_FOUND` if unknown)
  and stores GitHub's user id. `role` defaults to `DEVELOPER`. `409 ALREADY_A_USER` if that
  account already signs in, `409 INVITE_EXISTS` if it has a pending invite. Needs
  `AUTH_MODE=github` (`503 SIGN_IN_NOT_CONFIGURED`).
- `GET /invites` lists pending invites, newest first; `DELETE /invites/:id` revokes one.
