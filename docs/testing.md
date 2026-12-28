# Testing

| Layer       | Command                 | Needs                           | What it covers                                                                                                               |
| ----------- | ----------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Unit        | `pnpm test`             | nothing                         | Validation, manifest builders, services (with fakes), rollout logic, dashboard components (jsdom), backup commands           |
| Integration | `pnpm test:integration` | `pnpm db:up`                    | Prisma schema, API routes, worker job claiming against a real DB                                                             |
| End-to-end  | `pnpm test:e2e`         | `pnpm db:up`, `pnpm cluster:up` | The whole platform on the local cluster, including GitHub builds and sign-in (with a fake GitHub), backups, and access rules |

`pnpm check` runs formatting, lint, typecheck, and unit tests. Integration and end-to-end
tests use the separate `minipaas_test` database and empty it first, so they never touch
your dev data.

## End-to-end test

`tests/e2e` builds everything, then starts the real API (on port 3101, so a dev API on
3001 can keep running) and the real worker as separate processes, sharing a throwaway
`ENV_ENCRYPTION_KEYS` made for the run and a 1 vCPU project quota. It drives them over HTTP like a user would:

1. Create a project and an app (`nginx:1.28-alpine`).
2. Deploy, wait for `READY`, and request the app through Traefik on `127.0.0.1:8080`.
3. Check the worker's `/health/ready` and `/health/live`, and that the admin overview
   shows it online with one ready deployment and a median deploy time.
4. Check live runtime status (1 of 1 pods ready), then read the app's logs through the
   API and find the access-log line of that request.
5. Check the workload policies: the project namespace has its `minipaas-ingress`
   NetworkPolicy, privileged, host-network, and host-path pods are refused (server-side dry
   runs, nothing is created), and
   its `minipaas-quota` ResourceQuota (counting the app) and `minipaas-limits` LimitRange
   are in place.
6. Deploy with more CPU than the project quota leaves room for (expect
   `409 PROJECT_QUOTA_EXCEEDED`).
7. Deploy a missing image, expect `FAILED` / `IMAGE_PULL_FAILED`, and check the running
   version still serves, and that the overview lists the failure.
8. Save a plain and a secret environment variable; the secret's value never comes back.
9. Redeploy `nginx:1.29-alpine` and check the new version serves.
10. Check the app's Deployment loads its variables Secret and the Secret holds both values.
11. Check the app's audit trail: three deploys by the user, their outcomes by the worker,
    and the variable change.
12. Try to delete the project while it still has the app (expect 409).
13. Delete the app: its record, Service, and Ingress are gone, the project's events show
    the deletion, and Traefik returns 404.
14. Delete the project: its record is gone and its namespace is terminating.

A second spec checks the built dashboard. It starts `next start` (port 3102) against the
same API and worker, deploys an app, and then checks that:

- the projects, project, app, deploy history, and deployment pages show that app's real
  data (status, URL, image, deployment id, activity);
- the page's scripts and styles are served;
- the browser's `/api` path reaches the API through the dashboard (cluster status, live
  runtime, logs), and API errors come through unchanged;
- the admin overview renders for the dev admin;
- an unknown app answers 404 with the not-found page.

Clicking through the UI isn't part of it: the component tests in `apps/web` cover that.

### GitHub builds

A third spec runs the GitHub flow without github.com. Each piece stands in for one real one:

- **GitHub's API:** a small fake server in the test (`helpers/fake-github.ts`), passed to the
  API as `GITHUB_API_URL`. It answers the four calls the API makes (installation, token,
  repositories, branch) and requires a bearer token on each.
- **The App's key:** a throwaway RSA key the test generates in a temp folder and deletes.
- **Webhooks:** `workflow_run` bodies signed with HMAC-SHA256 like GitHub signs them, posted
  straight to the API.
- **GHCR:** the local registry on `127.0.0.1:5050` that `pnpm cluster:up` creates. The test
  pushes `nginx` there tagged with the commit sha, as the workflow template would push to
  GHCR. The cluster pulls from it through the mirror in `infra/local/registries.yaml`.
  A cluster created before the registry existed is restarted once by `pnpm cluster:up` to
  pick up the mirror; its apps and data are kept.

Steps:

1. Link an installation using the `state` from the install link, and list its repository.
2. Create an app from the repository; its image is `127.0.0.1:5050/<owner>/<repo>`.
3. A webhook with a wrong signature is refused (`401`) and records nothing.
4. A successful build is deployed pinned to the digest that was pushed (`READY`,
   `GITHUB_BUILD`, its commit and message) and serves through Traefik.
5. A redelivered event is ignored.
6. A failed build is recorded and not deployed; the app keeps running.
7. A successful build without a pushed image is recorded as `IMAGE_NOT_FOUND`.
8. The next successful build (`nginx:1.29-alpine`) rolls out.
9. The app's audit trail lists the builds and deploys in order.
10. Delete the app and the project.

Not covered here: a private package (`IMAGE_NOT_PUBLIC`; the local registry has no auth, unit
tests cover it) and a real run on GitHub, which is a manual check ([github.md](github.md#check-it-end-to-end)).

### Sign-in and access

`specs/access.e2e.test.ts` runs the API with `AUTH_MODE=github` against a fake GitHub
(`helpers/fake-github-oauth.ts`: authorize, code exchange with PKCE, user lookup, token
revocation, public profiles). Steps:

1. Without a session, the API answers 401.
2. An uninvited GitHub user is sent back to `/sign-in?error=not_invited`, gets no session,
   and their GitHub token is revoked.
3. The bootstrap admin signs in; the token is revoked, `/me` says `ADMIN`.
4. Changes without the dashboard's `Origin`, or with another site's, get
   `403 ORIGIN_REJECTED`.
5. The admin invites a developer, who signs in as `DEVELOPER`.
6. The developer gets 404 for the admin's project and app (read, deploy, variables, logs,
   delete) and 403 for admin pages and for everyone's projects.
7. The admin sees the developer's project but gets `403 NOT_OWNER` deploying or adding apps.
8. Disabling the developer ends their session and refuses their next sign-in.
9. The admin deletes both projects, then signs out; the session no longer works.

### Operations

`specs/operations.e2e.test.ts` runs the [runbooks](runbooks/README.md)' scenarios:

1. Back up the test database with the built `db:backup`, restore it into a scratch
   database, read the app's secret back with the run's key (another key can't), and check
   a restore into an existing database is refused. The scratch database is dropped at the
   end.
2. Stop the worker, queue a deploy, check it stays `QUEUED` and the Overview counts it, then
   start a worker and check it becomes `READY`.

Each run uses a random app name (`e2e-xxxxxx`) and removes everything through the API in
its last steps. As a fallback (e.g. when a step fails), it also deletes its own namespace,
after checking the namespace belongs to its project. If a prerequisite is missing (built
apps including the dashboard, the cluster, Traefik, the local registry), it fails right away
and says what to run. When a step fails,
the API, worker, and dashboard logs are printed.

A run takes about a minute once the images are cached. CI runs it in the
`cluster-e2e` job.

Overrides: `E2E_API_PORT`, `E2E_WEB_PORT`, `E2E_WORKER_HEALTH_PORT` (default 3103), `KUBE_CONTEXT`, `APP_PUBLIC_PORT`.
