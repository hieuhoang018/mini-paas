# Security checklist

Where MiniPaaS stands before anyone but its owner uses it. Each line says what's true today
and where it's checked. **Partial** and **No** lines are known gaps, not oversights.
Reviewed 2026-12-28, at the end of the local hardening work (before any remote pilot).

**Bottom line:** fine for its owner on one machine and for trusted people on a private
network. Not ready for the public internet: no TLS yet, cluster credentials aren't
least-privilege, and the Kubernetes Secrets aren't encrypted at rest. Those are planned for
the remote pilot.

## Accounts and sessions

| Check                                                                                       | Status  | Evidence                                            |
| ------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------- |
| Sign-in with GitHub (OAuth with `state` and PKCE); invite-only, nobody else gets an account | Yes     | e2e `access`: an uninvited login is refused         |
| The GitHub token from sign-in is used once, revoked, never stored                           | Yes     | e2e `access` checks the revocation                  |
| Sessions are random 256-bit tokens; only their SHA-256 is stored                            | Yes     | `docs/auth.md`, API integration tests               |
| Cookie `HttpOnly`, `SameSite=Lax`, `Secure` off localhost; 7-day idle and 30-day limits     | Yes     | API integration tests                               |
| CSRF: every change needs the dashboard's `Origin`                                           | Yes     | e2e `access`: missing or foreign `Origin` gets 403  |
| Disabling a user ends their sessions and blocks sign-in                                     | Yes     | e2e `access`                                        |
| Dev mode (everyone is admin) only on loopback, refused with `NODE_ENV=production`           | Yes     | API config unit tests                               |
| Rate limits                                                                                 | Partial | Sign-in routes only (20 per 10 minutes per address) |
| Tried against a real GitHub App                                                             | No      | Only against the fake; do it before the pilot       |

## Who can see and change what

| Check                                                                              | Status | Evidence                                                              |
| ---------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------- |
| Developers see and change only their own projects; others' answer 404              | Yes    | e2e `access` (read, deploy, env, logs, delete), API integration tests |
| Admin pages and lists of everyone's data are admin-only (403)                      | Yes    | e2e `access`                                                          |
| Admins can read and delete others' projects but not deploy into them (`NOT_OWNER`) | Yes    | e2e `access`                                                          |
| The last active admin can't be demoted or disabled                                 | Yes    | API integration tests                                                 |
| Every change is in the audit trail, with who did it                                | Yes    | e2e `deploy-lifecycle` checks the trail                               |

## Workloads (user apps on the cluster)

| Check                                                                                                                       | Status  | Evidence                                                                  |
| --------------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------- |
| Pod Security `baseline` enforced per project: privileged, host network, host path refused                                   | Yes     | e2e `deploy-lifecycle` (server-side dry runs)                             |
| Containers drop all capabilities except four root `nginx` needs, no privilege escalation, seccomp, no service account token | Yes     | `packages/kubernetes` unit tests                                          |
| Pod Security `restricted` (non-root)                                                                                        | Partial | Warned and audited, not enforced: root images like `nginx` must still run |
| Network: only Traefik and the same project reach an app                                                                     | Yes     | e2e checks the NetworkPolicy                                              |
| Egress from apps                                                                                                            | No      | Open: apps can reach the internet and other cluster addresses             |
| CPU, memory, and pod quotas per project; app and project count limits                                                       | Yes     | e2e `deploy-lifecycle`, [limits.md](limits.md)                            |
| Image references validated; any public registry allowed                                                                     | Partial | No allow-list of registries                                               |
| The worker only changes objects labelled as MiniPaaS's for that project and app                                             | Yes     | worker unit tests                                                         |

## Secrets and keys

| Check                                                                                              | Status  | Evidence                                                                                                                         |
| -------------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Secret variables encrypted in Postgres (AES-256-GCM, bound to app and name), write-only in the API | Yes     | `packages/secrets` tests, e2e `deploy-lifecycle`                                                                                 |
| Values never logged or written to the audit trail                                                  | Partial | Audit metadata holds names only (API integration test); worker errors never include values (unit test); logs by code review only |
| Key rotation                                                                                       | Yes     | `pnpm env:reencrypt`, [env-vars.md](env-vars.md)                                                                                 |
| Kubernetes Secrets encrypted at rest in the cluster                                                | No      | K3s `--secrets-encryption` is a remote-pilot item                                                                                |
| GitHub webhooks verified (HMAC-SHA256) and de-duplicated                                           | Yes     | e2e `github-builds` (wrong signature is refused)                                                                                 |
| `.env`, keys, kubeconfigs, and backups kept out of Git                                             | Yes     | `.gitignore`; backups refuse a folder inside the repository                                                                      |
| Secret scanning or dependency audit in CI                                                          | No      | Not set up                                                                                                                       |

## Platform

| Check                                                                     | Status  | Evidence                                                                                                                       |
| ------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TLS for the dashboard, API, and apps                                      | No      | Local only (plain http on localhost); cert-manager is a remote-pilot item                                                      |
| Least-privilege cluster credentials for the API (read) and worker (write) | No      | Both use the owner's kubeconfig context `k3d-minipaas`                                                                         |
| Kubernetes credentials never reach browsers                               | Yes     | Only the API and worker read the kubeconfig                                                                                    |
| Health endpoints expose no data and listen on loopback by default         | Yes     | [operations.md](operations.md)                                                                                                 |
| Security headers on the dashboard (CSP, frame options)                    | No      | Not set                                                                                                                        |
| Backups: documented, tested restore, encryption keys kept separately      | Partial | [runbooks/backup-restore.md](runbooks/backup-restore.md), e2e `operations`; no schedule, no off-site copy, files not encrypted |

## Before wider access

Turn every **No** above that matters for the setting into **Yes**, at least:

1. TLS on the public endpoints, and `DASHBOARD_ORIGIN` on https.
2. ServiceAccounts with only the rights the API and worker need, instead of an admin kubeconfig.
3. K3s secrets encryption.
4. Sign-in tried once with the real GitHub App.
5. A backup schedule with copies off the machine.
6. Egress rules for apps and security headers for the dashboard, or a written decision not
   to add them for the pilot.
