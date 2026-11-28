# Deployment worker

`apps/worker` does every change to the cluster. It polls PostgreSQL for jobs the API
created: **deploy** jobs (apply the app's Kubernetes objects, wait for the rollout, record
the result) and **delete** jobs (remove an app's or project's objects, then its record). The
API never writes to the cluster.

## Running locally

Needs PostgreSQL (`pnpm db:up`), the local cluster (`pnpm cluster:up`), and Node 24.

```bash
pnpm build:packages
pnpm --filter @minipaas/worker dev      # JSON logs to stdout
```

Run it next to the API (`pnpm --filter @minipaas/api dev`), queue a deployment (see
[api.md](api.md)), and open `http://<app-slug>.localhost:8080` once it is `READY`.
`Ctrl+C` stops the worker cleanly. A job in progress is handed back for the next run.

## What one deployment does

1. **Claim** the oldest due job and take a 30-second lease on it. Several workers can run
   at once. Each job goes to one of them (`FOR UPDATE SKIP LOCKED`).
2. **Render** the Namespace, Deployment, Service, and Ingress from the deployment's saved
   settings (`packages/kubernetes`), and mark the deployment `APPLYING`.
3. **Apply** them with Kubernetes server-side apply, namespace first. Applying the same
   deployment twice changes nothing. The worker refuses to touch an existing object that
   MiniPaaS didn't create for that project and app.
4. **Wait** for the rollout, checking every 2 seconds and renewing the lease each time.
   `READY` means every replica of the new revision is ready and the old pods are gone.
   It does not prove the URL is reachable from outside.
5. **Record** `READY` or `FAILED` with an error code and a message that is safe to show.

A failed update never takes down the previous revision: the old pod keeps serving until
a new one is ready. In that case the app stays `RUNNING` and the failed deployment shows in
its history.

## What a deletion does

- **App:** deletes its Ingress (so traffic stops first), Service, and Deployment, then the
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
the status change: `deployment.ready`, `deployment.failed` (with the error code),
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
| `K8S_UNAVAILABLE`        | Cluster unreachable or overloaded (or the worker lacks access)   | yes\*   |
| `INTERNAL_ERROR`         | Anything unexpected                                              | yes     |

\* Not retried when the cluster denies access (401/403).

Retries back off exponentially (5s, 10s, 20s, … up to 5 minutes), up to 5 attempts per
job. If a worker crashes, its lease expires and another worker takes the job over. The
crashed worker's late writes are rejected because every write checks the lease holder.

## Configuration

Read from the root `.env`:

| Variable                    | Default        | Purpose                                        |
| --------------------------- | -------------- | ---------------------------------------------- |
| `DATABASE_URL`              | (required)     | PostgreSQL                                     |
| `KUBE_CONTEXT`              | `k3d-minipaas` | kubectl context; the worker never uses another |
| `WORKER_POLL_INTERVAL_MS`   | `2000`         | Wait between polls when the queue is empty     |
| `WORKER_LEASE_MS`           | `30000`        | Lease length (at least 6000)                   |
| `WORKER_ROLLOUT_TIMEOUT_MS` | `180000`       | Max wait for one rollout attempt               |
| `WORKER_ID`                 | host-pid-rand  | Name recorded on claimed jobs                  |
| `LOG_LEVEL`                 | `info`         | Log level                                      |

## Current limits

- Uses your local kubeconfig credentials. A least-privilege service account comes when the
  worker runs inside the cluster.
- One job at a time per worker process, and no cancellation yet.
- No health endpoint yet. The logs show what it is doing.
