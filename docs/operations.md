# Operations

How to tell whether MiniPaaS is healthy. There's no metrics stack (Prometheus, Grafana) yet;
these endpoints and the admin overview cover a small installation.

## Health endpoints

Both processes answer the same two paths, without authentication and without secrets:

| Process | Address (default) | `/health/live`    | `/health/ready`                                                      |
| ------- | ----------------- | ----------------- | -------------------------------------------------------------------- |
| API     | `127.0.0.1:3001`  | 200 while it runs | 200 when the database answers, else 503                              |
| Worker  | `127.0.0.1:3002`  | 200 while it runs | 200 when the database and cluster answered in the last 30s, else 503 |

```bash
curl -s localhost:3002/health/ready
# {"status":"ok","checks":{"database":{"status":"ok"},"kubernetes":{"status":"ok"}}}
```

The worker's address is `WORKER_HEALTH_HOST` and `WORKER_HEALTH_PORT`. A second worker on
the same machine needs its own port; a taken port stops the worker at startup.

## Heartbeats

Every 10 seconds each worker checks the Kubernetes API and writes a row to
`worker_heartbeats` (its id, when it started, when it was last seen, and whether the cluster
answered). This runs beside the job loop, so a long rollout doesn't delay it. Rows of workers
unseen for a day are deleted.

## Admin overview

**Overview** in the dashboard sidebar (admins only; `GET /api/v1/admin/overview`) shows:

- Projects, apps, running and failed apps, and jobs waiting in the queue.
- Deployments finished in the last 14 days: success rate, the median time from queued to
  ready, and a per-day chart.
- Whether the API reaches the cluster, and each worker with its last heartbeat. A worker
  unseen for 30 seconds is offline; with none online, deploys wait in the queue.
- The latest jobs (deploys, build deploys, deletions) and the latest failed deployments.

It refreshes every 10 seconds while open.

## Deploy durations

Each deployment's `durationMs` is the time from queued to finished (ready, failed, or
cancelled), including time waiting for a worker. Deploy history and the deployment page show
it as "Duration".

## When something goes wrong

See the [runbooks](runbooks/README.md): backing up and restoring the database, image-pull
failures, and deployments stuck in Queued or Applying.
