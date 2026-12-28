# Docs

Reader-facing documentation for MiniPaaS. Setup is in the [root README](../README.md).

- [API reference](api.md): endpoints, request fields, errors, examples
- [Deployment worker](worker.md): how deploys run, failure codes, retries, configuration
- [Sign-in, users, and roles](auth.md): GitHub sign-in, invites, roles, sessions, CSRF
- [GitHub integration](github.md): connecting a GitHub App and building apps from a repository
- [Environment variables](env-vars.md): plain and secret variables, the encryption key
- [Operations](operations.md): health endpoints, worker heartbeats, the admin overview
- [Runbooks](runbooks/README.md): backups and restores, image-pull failures, stuck deployments
- [Security checklist](security-checklist.md): what's protected today and the known gaps
- [Limits and quotas](limits.md): projects per user, apps per project, CPU and memory per project
- [Testing](testing.md): unit, integration, and end-to-end test layers
