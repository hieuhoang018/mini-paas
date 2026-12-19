# GitHub integration

MiniPaaS can deploy an app from a GitHub repository. MiniPaaS never builds code itself: the
repository's own GitHub Actions workflow builds an image and pushes it to GHCR, and MiniPaaS
deploys that image when a verified webhook says the build passed.

> **Status (M3, in progress):** connecting GitHub, creating apps from a repository,
> receiving build webhooks, and deploying successful builds work, in the API and the
> dashboard. The workflow template and an end-to-end test come next.

## What you need

- A **GitHub App** that you create under your own account. MiniPaaS doesn't create it for you.
- Its **App ID**, its **URL name** (the `<slug>` in `https://github.com/apps/<slug>`), and a
  **private key** (`.pem`) downloaded from the App's settings.

### App settings

| Setting                    | Value                                                        |
| -------------------------- | ------------------------------------------------------------ |
| Setup URL                  | `http://127.0.0.1:3000/github/setup` (the dashboard)         |
| Request user authorization | Off                                                          |
| Repository permissions     | Actions: read, Contents: read, Metadata: read (nothing else) |
| Where it can be installed  | Only on this account                                         |
| Webhook                    | Active                                                       |
| Webhook URL                | Your smee.io channel URL (see below)                         |
| Webhook secret             | A long random value, e.g. `openssl rand -hex 32`             |
| Subscribe to events        | Workflow run, Repository                                     |

Installation events are always sent to GitHub Apps; you don't subscribe to them.

### Getting webhooks to your machine

GitHub can't reach `127.0.0.1`. For local development, use [smee.io](https://smee.io), the
relay GitHub documents for developing GitHub Apps:

1. Open `https://smee.io/new` and copy the channel URL into the App's **Webhook URL**.
2. Forward the channel to the API while you work:

   ```bash
   npx smee-client --url https://smee.io/<channel> \
     --target http://127.0.0.1:3001/api/v1/github/webhooks
   ```

Payloads pass through smee.io, so anyone with the channel URL can read them. They contain
repository and build details, not credentials, and MiniPaaS checks every one's signature,
so a forged or altered payload is refused. Tests and CI never use smee.

## Configure MiniPaaS

Set all four in `.env` (or none, to leave GitHub off):

```bash
GITHUB_APP_ID=123456
GITHUB_APP_SLUG=minipaas-local
GITHUB_APP_PRIVATE_KEY_PATH=/absolute/path/outside/the/repo/minipaas.private-key.pem
GITHUB_WEBHOOK_SECRET=<the same value as in the App's settings, 20+ characters>
```

- Keep the key file outside the repository and never commit it. Only its path goes in `.env`.
- The API fails to start if only some of the variables are set, if the key can't be read,
  or if the webhook secret is shorter than 20 characters. Errors name the setting, never its
  value.
- Installation tokens are created when needed and kept in memory only. MiniPaaS stores no
  GitHub credentials in its database.

Without these variables the API runs normally; GitHub endpoints answer
`503 GITHUB_NOT_CONFIGURED`.

## Connect and create an app

In the dashboard:

1. Open **GitHub** in the sidebar and choose **Install GitHub App**. On GitHub, pick the
   repositories to share. GitHub sends you back to `/github/setup`, which links the
   installation (the link is valid for 15 minutes).
2. In a project, **Create application** → **GitHub repository**, pick the repository, and
   keep or change the branch (default: the repository's default branch).
3. Push to that branch. The build shows up in the app's **Builds** tab, and a successful one
   deploys. If it can't, the tab says why (for example "Image not public").

The same steps through the API are in the [API reference](api.md#github): get an install
link, link the installation, list its repositories, and create an app with a `github` source
instead of an `image`.

A GitHub app's image is `ghcr.io/<owner>/<repo>` (lowercased). Its deployments always use an
exact digest (`@sha256:…`) of that image, so a deployment always means the same build. You
can't deploy a GitHub app's image by hand except by redeploying an earlier deployment.

## Builds

When a run of `.github/workflows/minipaas.yml` starts or finishes, GitHub sends a
`workflow_run` webhook. MiniPaaS:

1. checks the body's signature against `GITHUB_WEBHOOK_SECRET` (anything unsigned or altered
   is refused and not stored);
2. records the delivery id, so GitHub's redeliveries are ignored;
3. finds the GitHub apps on that repository, branch, and workflow file whose installation is
   still linked and not suspended;
4. records a **build** per app: queued, in progress, then succeeded, failed, or cancelled.

Only runs started by a push (or by hand) on the repository itself count. Pull request runs
and commits from forks are ignored, even on a branch with the same name.

A build only moves forward. A finished build never changes, so a late, out-of-order, or
replayed event can't undo a result. A successful build queues exactly one deploy; a failed or
cancelled build never deploys, and the running version keeps serving.

The [worker](worker.md#what-a-build-deploy-does) then looks up the image the workflow pushed
for the commit (`ghcr.io/<owner>/<repo>:<full commit sha>`), deploys it pinned to its digest,
and records why if it can't, for example `IMAGE_NOT_PUBLIC` until you make the GHCR package
public. If two builds finish close together, they deploy one after the other, and an older
build is never deployed over a newer one.

Uninstalling the App or suspending it stops builds for its apps. Renaming a repository
updates its apps, including their image path.
