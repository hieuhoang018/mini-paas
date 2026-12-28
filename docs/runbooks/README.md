# Runbooks

What to do when something goes wrong. Each one starts from what you see, lists the checks in
order, and ends with how to confirm it's fixed.

- [Back up and restore the database](backup-restore.md)
- [A deployment fails with `IMAGE_PULL_FAILED`](image-pull-failures.md)
- [A deployment is stuck in Queued or Applying](stuck-deployment.md)

The first place to look is the admin **Overview** page (`/admin`, see
[operations.md](../operations.md)): workers, the job queue, and recent failures.

`tests/e2e` runs the backup/restore and the stuck-deployment scenarios against the real
API, worker, and cluster (`specs/operations.e2e.test.ts`), and the image-pull failure in
`specs/deploy-lifecycle.e2e.test.ts`.
