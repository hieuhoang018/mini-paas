# API reference (v1)

Base URL: `http://127.0.0.1:3001`. All resource routes are under `/api/v1` and return JSON.

> **Auth:** there is no login yet. Every request acts as a local admin user, and the API
> only listens on `127.0.0.1`. Real authentication comes before any remote deployment.

## Running locally

```bash
pnpm db:up && pnpm db:migrate
pnpm build:packages
pnpm --filter @minipaas/api dev   # http://127.0.0.1:3001
curl http://127.0.0.1:3001/api/v1/me
```

Settings come from the root `.env` (see `.env.example`): `API_HOST`, `API_PORT`,
`APP_DOMAIN`, `APP_PUBLIC_PORT`, `DEV_ADMIN_EMAIL`, and `KUBE_CONTEXT` (read-only cluster
access for logs and runtime status; without it the API still starts and those return 503).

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
| 401    | `UNAUTHORIZED`                                                  | No user (not reachable with dev auth)            |
| 404    | `NOT_FOUND`                                                     | Missing, or owned by another user                |
| 409    | `SLUG_TAKEN`, `HOSTNAME_TAKEN`, `DEPLOYMENT_IN_PROGRESS`        | Conflicts                                        |
| 409    | `APPLICATION_DELETING`, `PROJECT_DELETING`, `PROJECT_NOT_EMPTY` | Conflicts with a deletion                        |
| 500    | `INTERNAL_ERROR`                                                | Unexpected; details are logged, never returned   |
| 503    | `CLUSTER_UNAVAILABLE`                                           | Logs or runtime requested, cluster unreachable   |

## Health

| Method | Path            | Response                                                       |
| ------ | --------------- | -------------------------------------------------------------- |
| GET    | `/health/live`  | `200 { "status": "ok" }` while the process runs                |
| GET    | `/health/ready` | `200` when all dependencies are up, `503` otherwise, per check |

## Resources

| Method | Path                                                 | Success |
| ------ | ---------------------------------------------------- | ------- |
| GET    | `/api/v1/me`                                         | 200     |
| GET    | `/api/v1/cluster`                                    | 200     |
| POST   | `/api/v1/projects`                                   | 201     |
| GET    | `/api/v1/projects`                                   | 200     |
| GET    | `/api/v1/projects/:projectId`                        | 200     |
| DELETE | `/api/v1/projects/:projectId?confirm=<slug>`         | 202     |
| POST   | `/api/v1/projects/:projectId/applications`           | 201     |
| GET    | `/api/v1/projects/:projectId/applications`           | 200     |
| GET    | `/api/v1/applications/:applicationId`                | 200     |
| DELETE | `/api/v1/applications/:applicationId?confirm=<slug>` | 202     |
| POST   | `/api/v1/applications/:applicationId/deployments`    | 202     |
| GET    | `/api/v1/applications/:applicationId/deployments`    | 200     |
| GET    | `/api/v1/deployments/:deploymentId`                  | 200     |
| GET    | `/api/v1/applications/:applicationId/logs`           | 200     |
| GET    | `/api/v1/applications/:applicationId/runtime`        | 200     |
| GET    | `/api/v1/applications/:applicationId/events`         | 200     |
| GET    | `/api/v1/projects/:projectId/events`                 | 200     |

Lists return `{ "items": [...] }`. Deployment history is paginated, newest first:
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
| `image`           | yes      | Public OCI image reference, e.g. `ghcr.io/owner/app:1.2.3`                                                                                                |
| `containerPort`   | yes      | 1–65535                                                                                                                                                   |
| `resources`       | no       | `{ "cpuMillicores": 10–2000 (100), "memoryMiB": 16–4096 (128) }`                                                                                          |
| `healthCheckPath` | no       | e.g. `/healthz`; without it, health checks are a TCP connect                                                                                              |

The response includes `hostname`, `url`, `status` (`NOT_DEPLOYED`, `DEPLOYING`, `RUNNING`,
`FAILED`, `DELETING`), `latestDeployment`, and `source`: `{"type": "IMAGE"}` for apps created
this way. Apps built from GitHub (coming in M3) have
`{"type": "GITHUB", "repository": "owner/name", "branch": "main", "workflowPath": "..."}`.

### Deploy

```bash
curl -X POST localhost:3001/api/v1/applications/$APP_ID/deployments
# 202 {"deploymentId": "...", "status": "QUEUED"}
```

The body is optional. Any of `image`, `containerPort`, `resources`, `healthCheckPath` (or
`null` to go back to TCP checks) overrides the app's settings for this deploy _and_ is saved
as the new setting. Only one deployment per app can be `QUEUED` or `APPLYING` at a time;
another request returns `409 DEPLOYMENT_IN_PROGRESS`.

Poll `GET /api/v1/deployments/:id` for `status`: `QUEUED` → `APPLYING` → `READY` | `FAILED`
(with `error.code` and a safe `error.message`). A deployment also has `trigger` (`MANUAL`, or
`GITHUB_BUILD` once GitHub builds exist) and `commitSha` (null for image apps). The [worker](worker.md) does the actual
deploy; deployments stay `QUEUED` until it is running. Error codes are listed there.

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

Who did what, newest first, paginated like deployment history:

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

| Action                                                         | Recorded by            |
| -------------------------------------------------------------- | ---------------------- |
| `project.created`, `application.created`, `deployment.queued`  | API (your user)        |
| `project.deletion_requested`, `application.deletion_requested` | API (your user)        |
| `deployment.ready`, `deployment.failed`                        | worker (`actor: null`) |
| `application.deleted`, `project.deleted`, `*.deletion_failed`  | worker (`actor: null`) |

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
