# MiniPaaS

A small self-hosted platform for deploying containerized web apps to Kubernetes: give it an
image and a port, get back a URL, and see status, logs, and history, without writing
Kubernetes manifests yourself.

## Prerequisites

| Tool                                               | Version used          |
| -------------------------------------------------- | --------------------- |
| [Node.js](https://nodejs.org)                      | 24 LTS (see `.nvmrc`) |
| [pnpm](https://pnpm.io)                            | 12 (`packageManager`) |
| Docker Desktop (or compatible)                     | 29                    |
| [k3d](https://k3d.io)                              | 5.9                   |
| [kubectl](https://kubernetes.io/docs/tasks/tools/) | 1.34+                 |

Install pnpm with `npm install -g pnpm@12`, or `corepack enable` if your Corepack is recent
enough to fetch pnpm 12 (older versions fail signature checks).
Run `pnpm doctor` to check your setup.

## Quick start

```bash
cp .env.example .env
pnpm install
pnpm db:up            # PostgreSQL on 127.0.0.1:5433 (docker compose)
pnpm db:migrate       # apply Prisma migrations
pnpm check            # format, lint, typecheck, unit tests
pnpm test:integration # DB, API, and worker tests (uses the separate minipaas_test DB)

pnpm cluster:up       # k3d cluster "minipaas" (host :8080 -> Traefik :80) + test registry :5050
pnpm demo:deploy      # deploy nginx:alpine with a Service and Ingress
pnpm demo:smoke       # curl it through Traefik and show logs
open http://hello.localhost:8080
pnpm test:e2e         # deploy through the real API + worker and check it serves
```

To use the dashboard, run the API, worker, and web app as described in
[docs/web.md](docs/web.md), then open http://127.0.0.1:3000.

Running the platform yourself is covered in [docs/api.md](docs/api.md) and
[docs/worker.md](docs/worker.md); test layers in [docs/testing.md](docs/testing.md).

Cleanup:

```bash
pnpm demo:clean       # remove only the demo resources
pnpm cluster:down     # delete the k3d cluster and its test registry
pnpm db:down          # stop PostgreSQL (data is kept in a Docker volume)
```

`cluster:up` adds a `k3d-minipaas` kubectl context. It won't switch away from a context you
already have selected (k3d only selects it if none is set). All scripts pass
`--context k3d-minipaas` explicitly. To inspect by hand:

```bash
kubectl --context k3d-minipaas -n minipaas-demo get deploy,svc,ingress,pods
kubectl --context k3d-minipaas -n minipaas-demo logs deploy/hello
```

## Repository layout

```text
apps/api/                     Fastify platform API (see docs/api.md)
apps/worker/                  Deploys queued apps to the cluster (see docs/worker.md)
apps/web/                     Next.js dashboard (see docs/web.md)
packages/contracts/           API response types shared by the API and dashboard
packages/db/                  Prisma schema, migrations, and database client
packages/github/              GitHub App auth, webhook checks and parsing, image digest lookup
packages/kubernetes/          Builds an app's Kubernetes objects (pure, no cluster I/O)
packages/secrets/             Encrypts app secret variables (AES-256-GCM, versioned keys)
tests/e2e/                    End-to-end test against the local cluster
infra/local/k3d-config.yaml   Local cluster definition
infra/local/registries.yaml   Lets the cluster pull from the local test registry
infra/local/manifests/hello/  M0 demo: Namespace, Deployment, Service, Ingress
docker-compose.yml            Local PostgreSQL
scripts/                      Cluster and demo helpers (used by pnpm scripts and CI)
templates/github/minipaas.yml Build workflow for apps deployed from GitHub (see docs/github.md)
docs/                         Reader-facing documentation
.github/workflows/ci.yml      Static checks, DB integration tests, k3d smoke + e2e
```
