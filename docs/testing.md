# Testing

| Layer       | Command                 | Needs                           | What it covers                                                      |
| ----------- | ----------------------- | ------------------------------- | ------------------------------------------------------------------- |
| Unit        | `pnpm test`             | nothing                         | Validation, manifest builders, services (with fakes), rollout logic |
| Integration | `pnpm test:integration` | `pnpm db:up`                    | Prisma schema, API routes, worker job claiming against a real DB    |
| End-to-end  | `pnpm test:e2e`         | `pnpm db:up`, `pnpm cluster:up` | The whole platform on the local cluster                             |

`pnpm check` runs formatting, lint, typecheck, and unit tests. Integration and end-to-end
tests use the separate `minipaas_test` database and empty it first, so they never touch
your dev data.

## End-to-end test

`tests/e2e` builds everything, then starts the real API (on port 3101, so a dev API on
3001 can keep running) and the real worker as separate processes. It drives them over HTTP
like a user would:

1. Create a project and an app (`nginx:1.28-alpine`).
2. Deploy, wait for `READY`, and request the app through Traefik on `127.0.0.1:8080`.
3. Read the app's logs through the API and find the access-log line of that request.
4. Deploy a missing image, expect `FAILED` / `IMAGE_PULL_FAILED`, and check the running
   version still serves.
5. Redeploy `nginx:1.29-alpine` and check the new version serves.
6. Try to delete the project while it still has the app (expect 409).
7. Delete the app: its record, Service, and Ingress are gone and Traefik returns 404.
8. Delete the project: its record is gone and its namespace is terminating.

Each run uses a random app name (`e2e-xxxxxx`) and removes everything through the API in
its last steps. As a fallback (e.g. when a step fails), it also deletes its own namespace,
after checking the namespace belongs to its project. If a prerequisite is missing (built
apps, the cluster, Traefik), it fails right away and says what to run. When a step fails,
the API and worker logs are printed.

A run takes about 30 seconds once the images are cached. CI runs it in the
`cluster-e2e` job.

Overrides: `E2E_API_PORT`, `KUBE_CONTEXT`, `APP_PUBLIC_PORT`.
