# GitHub integration

MiniPaaS can deploy an app from a GitHub repository. MiniPaaS never builds code itself: the
repository's own GitHub Actions workflow builds an image and pushes it to GHCR, and MiniPaaS
deploys that image when a verified webhook says the build passed.

> **Status (M3, in progress):** connecting GitHub and creating apps from a repository work.
> Webhooks, automatic deploys, the dashboard screens, and the workflow template come in the
> next steps; this page grows with them.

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

Webhook settings are added with the webhook step.

## Configure MiniPaaS

Set all three in `.env` (or none, to leave GitHub off):

```bash
GITHUB_APP_ID=123456
GITHUB_APP_SLUG=minipaas-local
GITHUB_APP_PRIVATE_KEY_PATH=/absolute/path/outside/the/repo/minipaas.private-key.pem
```

- Keep the key file outside the repository and never commit it. Only its path goes in `.env`.
- The API fails to start if only some of the variables are set, or if the key can't be read.
  Errors name the setting, never the key.
- Installation tokens are created when needed and kept in memory only. MiniPaaS stores no
  GitHub credentials in its database.

Without these variables the API runs normally; GitHub endpoints answer
`503 GITHUB_NOT_CONFIGURED`.

## Connect and create an app

The API steps are in the [API reference](api.md#github): get an install link, install the App
on the repositories you choose, link the installation, list its repositories, and create an
app with a `github` source instead of an `image`.

A GitHub app's image is `ghcr.io/<owner>/<repo>` (lowercased). Its deployments always use an
exact digest (`@sha256:…`) of that image, so a deployment always means the same build. You
can't deploy a GitHub app's image by hand except by redeploying an earlier deployment.
