# Deployment worker

`apps/worker` does every change to the cluster. It polls PostgreSQL for jobs the API
created: **deploy** jobs (apply the app's Kubernetes objects, wait for the rollout, record
the result), **build deploy** jobs (turn a successful GitHub build into a deploy job), and
**delete** jobs (remove an app's or project's objects, then its record). The API never
writes to the cluster.

## Running locally

Needs PostgreSQL (`pnpm db:up`), the local cluster (`pnpm cluster:up`), and Node 24.

```bash
pnpm build:packages
pnpm --filter @minipaas/worker dev      # JSON logs to stdout
```

Run it next to the API (`pnpm --filter @minipaas/api dev`), queue a deployment (see
[api.md](api.md)), and open `http://<app-slug>.localhost:8080` once it is `READY`.
`Ctrl+C` stops the worker cleanly. A job in progress is handed back for the next run.

It serves `/health/live` and `/health/ready` on `127.0.0.1:3002` and writes a heartbeat
every 10 seconds ([operations.md](operations.md)).

## What one deployment does

1. **Claim** the oldest due job and take a 30-second lease on it. Several workers can run
   at once. Each job goes to one of them (`FOR UPDATE SKIP LOCKED`).
2. **Render** the Namespace, NetworkPolicy, ResourceQuota, LimitRange, variables Secret,
   Deployment, Service, and Ingress from the deployment's saved settings (`packages/kubernetes`), and mark the
   deployment `APPLYING`. Secret variables are decrypted here, in memory
   ([env-vars.md](env-vars.md)).
3. **Apply** them with Kubernetes server-side apply, namespace first, then the network
   policy, quota, limits, and the Secret. Applying the same
   deployment twice changes nothing. The worker refuses to touch an existing object that
   MiniPaaS didn't create for that project and app.
4. **Wait** for the rollout, checking every 2 seconds and renewing the lease each time.
   `READY` means every replica of the new revision is ready and the old pods are gone.
   It does not prove the URL is reachable from outside.
5. **Record** `READY` or `FAILED` with an error code and a message that is safe to show.

A failed update never takes down the previous revision: the old pod keeps serving until
a new one is ready. In that case the app stays `RUNNING` and the failed deployment shows in
its history.

## Workload security

Every project namespace and app gets the same settings (`packages/kubernetes`):

- **Pod Security Admission:** `enforce=baseline`, `warn` and `audit=restricted`. The cluster
  refuses privileged pods, host networking/PID/IPC, `hostPath` volumes, and host ports.
- **Containers:** no service account token, seccomp `RuntimeDefault`, no privilege
  escalation, all Linux capabilities dropped except `NET_BIND_SERVICE`, `CHOWN`, `SETUID`, and
  `SETGID` (root images such as `nginx:alpine` need the last three to start).
- **Network:** a `minipaas-ingress` NetworkPolicy lets traffic in only from apps in the same
  project and from Traefik. Other projects can't reach the app. Outbound traffic is open.
- **Quota:** a `minipaas-quota` ResourceQuota caps the project's CPU, memory, and pods, and a
  `minipaas-limits` LimitRange bounds each container ([limits.md](limits.md)).

Namespaces created before these settings get them on their next deploy.

## What a build deploy does

A successful GitHub build (see [github.md](github.md#builds)) creates a build deploy job. The
worker:

1. **Checks** the build still needs deploying: skips it if the app is being deleted, and
   records it as `SUPERSEDED` if a newer build of the app was already deployed ("newer" means
   GitHub reported it later).
   It also records `PROJECT_QUOTA_EXCEEDED` if the rollout wouldn't fit the project quota
   (the same check as the API's, [limits.md](limits.md)).
2. **Resolves** the image `ghcr.io/<owner>/<repo>:<commit sha>` to its digest with an
   anonymous registry request, so the image must be public.
3. **Queues** a normal deployment of `ghcr.io/<owner>/<repo>@sha256:…` with the app's current
   settings (`trigger: GITHUB_BUILD`, the commit), which the steps above then roll out. The
   digest never changes, so a re-pushed tag can't change what was deployed.

If the app already has a deployment queued or rolling out, the job waits and checks again
every 5 seconds, without using up an attempt. All checks are repeated under the app's
database lock, so two builds finishing together queue one deployment at a time.

When a build can't be deployed, the reason is saved on the build and the running version
keeps serving:

| Code                     | Meaning                                                     | Retried |
| ------------------------ | ----------------------------------------------------------- | ------- |
| `IMAGE_NOT_FOUND`        | No image is tagged with the commit (check the workflow)     | no      |
| `IMAGE_NOT_PUBLIC`       | The package is private (or missing); make it public on GHCR | no      |
| `INVALID_IMAGE`          | The app's image path isn't valid on the configured registry | no      |
| `SUPERSEDED`             | A newer build was already deployed                          | no      |
| `PROJECT_QUOTA_EXCEEDED` | The rollout wouldn't fit the project quota                  | no      |
| `REGISTRY_UNAVAILABLE`   | The registry couldn't be reached                            | yes     |
| `INTERNAL_ERROR`         | Anything unexpected                                         | yes     |

## What a deletion does

- **App:** deletes its Ingress (so traffic stops first), Service, Deployment, and variables
  Secret, then the
  app's database record with its deployment history. Pods are cleaned up by Kubernetes
  right after.
- **Project:** deletes the project's namespace, which takes everything left in it, then the
  project record. The namespace finishes terminating in the background; its name is never
  reused.

Before deleting anything, the worker reads the object and checks it is labelled as managed
by MiniPaaS **and** belongs to that project (and app). If not, it refuses and fails the job
without retrying. Objects that are already gone count as deleted, so a retried deletion
just finishes the job. Delete jobs use the same claim, lease, and retry rules as deploys.

## Audit trail

The worker records the outcome of each job as an audit event, in the same transaction as
the status change: `deployment.queued` (for a build), `deployment.ready`,
`deployment.failed` (with the error code), `build.not_deployed` (with the reason),
`application.deleted`, `project.deleted`, and `*.deletion_failed`. These events have no
user (`actor: null`). See [api.md](api.md#audit-events).

## Failures and retries

| Code                     | Meaning                                                          | Retried |
| ------------------------ | ---------------------------------------------------------------- | ------- |
| `INVALID_SPEC`           | Settings rejected by validation or by the cluster                | no      |
| `INVALID_IMAGE`          | The image reference is malformed                                 | no      |
| `IMAGE_PULL_FAILED`      | The image couldn't be pulled (wrong name or tag, or private)     | no      |
| `INSUFFICIENT_RESOURCES` | Not enough CPU or memory in the cluster to schedule the app      | no      |
| `ROLLOUT_TIMEOUT`        | Never became ready: crashing, wrong port, or failing health path | no      |
| `INGRESS_FAILURE`        | The cluster rejected the Ingress                                 | no      |
| `SECRETS_UNAVAILABLE`    | A secret variable couldn't be decrypted (key missing or changed) | no      |
| `QUOTA_EXCEEDED`         | The project quota still refused the new pods when time ran out   | no      |
| `K8S_UNAVAILABLE`        | Cluster unreachable or overloaded (or the worker lacks access)   | yes\*   |
| `INTERNAL_ERROR`         | Anything unexpected                                              | yes     |

\* Not retried when the cluster denies access (401/403).

Retries back off exponentially (5s, 10s, 20s, … up to 5 minutes), up to 5 attempts per
job. If a worker crashes, its lease expires and another worker takes the job over. The
crashed worker's late writes are rejected because every write checks the lease holder.

## Configuration

Read from the root `.env`:

| Variable                    | Default           | Purpose                                        |
| --------------------------- | ----------------- | ---------------------------------------------- |
| `DATABASE_URL`              | (required)        | PostgreSQL                                     |
| `KUBE_CONTEXT`              | `k3d-minipaas`    | kubectl context; the worker never uses another |
| `WORKER_POLL_INTERVAL_MS`   | `2000`            | Wait between polls when the queue is empty     |
| `WORKER_LEASE_MS`           | `30000`           | Lease length (at least 6000)                   |
| `WORKER_ROLLOUT_TIMEOUT_MS` | `180000`          | Max wait for one rollout attempt               |
| `WORKER_ID`                 | host-pid-rand     | Name recorded on claimed jobs                  |
| `REGISTRY_URL`              | `https://ghcr.io` | Registry GitHub builds push to (same as API)   |
| `WORKER_HEALTH_HOST`        | `127.0.0.1`       | Where the health endpoints listen              |
| `WORKER_HEALTH_PORT`        | `3002`            | Port of the health endpoints                   |
| `ENV_ENCRYPTION_KEYS`       | (unset)           | Decrypts secret variables (same as API)        |
| `PROJECT_QUOTA_*`           | 4000 / 8192 / 20  | Project quota: CPU (m), memory (MiB), pods     |
| `LOG_LEVEL`                 | `info`            | Log level                                      |

## Current limits

- Uses your local kubeconfig credentials. A least-privilege service account comes when the
  worker runs inside the cluster.
- One job at a time per worker process, and no cancellation yet.
- No health endpoint yet. The logs show what it is doing.
