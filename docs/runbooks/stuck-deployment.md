# A deployment is stuck in Queued or Applying

**What you see:** a deployment stays `QUEUED` or `APPLYING` for more than a few minutes.

A rollout gives up by itself after `WORKER_ROLLOUT_TIMEOUT_MS` (3 minutes) and fails with a
code, so "stuck" almost always means no worker is working on it.

## Stuck in Queued

1. **Is a worker running?** On the admin Overview page, under **Cluster and workers**: with
   no worker online it says so. Or ask the worker:

   ```bash
   curl -s localhost:3002/health/ready
   ```

   No answer: start one (`pnpm build:packages && pnpm --filter @minipaas/worker dev`). It
   picks up the queued job within a couple of seconds; nothing needs to be queued again.

2. **Is the worker ready?** `/health/ready` answers 503 with the failing check:
   - `kubernetes` down (or **No cluster** on the Overview): the cluster isn't reachable.
     `pnpm cluster:up`, then check `kubectl --context k3d-minipaas get nodes`.
   - `database` down: `pnpm db:up`.

3. **Is the job waiting to retry?** In **Recent jobs**, **Retrying** with `K8S_UNAVAILABLE`
   or `INTERNAL_ERROR` means an attempt failed and it backs off (up to 5 minutes, 5
   attempts). Fix the cause above; it continues by itself.

4. **Is the worker busy?** A worker runs one job at a time, so a long rollout of another
   app (up to 3 minutes) delays the next job. Start a second worker on another
   `WORKER_HEALTH_PORT` if that happens often.

## Stuck in Applying

The worker took the job and is waiting for the rollout. Within 3 minutes it either becomes
`READY` or fails (`ROLLOUT_TIMEOUT`, `QUOTA_EXCEEDED`, `INSUFFICIENT_RESOURCES`, ...). If it
stays `APPLYING` longer, the worker that took it probably died: its 30-second lease expires
and the next running worker continues. Start a worker if none is running.

To see what the pods are doing meanwhile:

```bash
kubectl --context k3d-minipaas -n <project namespace> get pods
kubectl --context k3d-minipaas -n <project namespace> describe pod <pod>
```

Don't edit deployment or job rows by hand: every write is checked against the worker's
lease, and the worker reconciles from them.

## Confirm

The deployment reaches `READY` (or a clear failure code), **Pending jobs** on the Overview
goes back to 0, and the worker shows **Online**.

## Checked by

`tests/e2e/specs/operations.e2e.test.ts` stops the worker, queues a deploy, checks that it
stays `QUEUED`, that the worker's health endpoint doesn't answer, and that the Overview
counts a pending job, then starts a worker and checks the deploy becomes `READY`.
