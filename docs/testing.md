# Testing

| Layer       | Command                 | Needs                           | What it covers                                                                                    |
| ----------- | ----------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------- |
| Unit        | `pnpm test`             | nothing                         | Validation, manifest builders, services (with fakes), rollout logic, dashboard components (jsdom) |
| Integration | `pnpm test:integration` | `pnpm db:up`                    | Prisma schema, API routes, worker job claiming against a real DB                                  |
| End-to-end  | `pnpm test:e2e`         | `pnpm db:up`, `pnpm cluster:up` | The whole platform on the local cluster                                                           |

`pnpm check` runs formatting, lint, typecheck, and unit tests. Integration and end-to-end
tests use the separate `minipaas_test` database and empty it first, so they never touch
your dev data.

## End-to-end test

`tests/e2e` builds everything, then starts the real API (on port 3101, so a dev API on
3001 can keep running) and the real worker as separate processes. It drives them over HTTP
like a user would:

1. Create a project and an app (`nginx:1.28-alpine`).
2. Deploy, wait for `READY`, and request the app through Traefik on `127.0.0.1:8080`.
3. Check live runtime status (1 of 1 pods ready), then read the app's logs through the
   API and find the access-log line of that request.
4. Deploy a missing image, expect `FAILED` / `IMAGE_PULL_FAILED`, and check the running
   version still serves.
5. Redeploy `nginx:1.29-alpine` and check the new version serves.
6. Check the app's audit trail: three deploys by the user, their outcomes by the worker.
7. Try to delete the project while it still has the app (expect 409).
8. Delete the app: its record, Service, and Ingress are gone, the project's events show
   the deletion, and Traefik returns 404.
9. Delete the project: its record is gone and its namespace is terminating.

A second spec checks the built dashboard. It starts `next start` (port 3102) against the
same API and worker, deploys an app, and then checks that:

- the projects, project, app, deploy history, and deployment pages show that app's real
  data (status, URL, image, deployment id, activity);
- the page's scripts and styles are served;
- the browser's `/api` path reaches the API through the dashboard (cluster status, live
  runtime, logs), and API errors come through unchanged;
- an unknown app answers 404 with the not-found page.

Clicking through the UI isn't part of it: the component tests in `apps/web` cover that.

Each run uses a random app name (`e2e-xxxxxx`) and removes everything through the API in
its last steps. As a fallback (e.g. when a step fails), it also deletes its own namespace,
after checking the namespace belongs to its project. If a prerequisite is missing (built
apps including the dashboard, the cluster, Traefik), it fails right away and says what to run. When a step fails,
the API, worker, and dashboard logs are printed.

A run takes about 40 seconds once the images are cached. CI runs it in the
`cluster-e2e` job.

Overrides: `E2E_API_PORT`, `E2E_WEB_PORT`, `KUBE_CONTEXT`, `APP_PUBLIC_PORT`.
