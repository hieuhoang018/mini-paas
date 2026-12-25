# App environment variables

Apps get settings and credentials as environment variables, set per app in the dashboard
(**Settings → Environment variables**) or through the API ([api.md](api.md#environment-variables)).

- **Plain** variables are stored and shown as they are. Use them for settings such as
  `LOG_FORMAT`.
- **Secret** variables are encrypted in the database and are write-only: nobody can read
  them back, in the dashboard or the API. To change one, replace it with a new value.

Changes take effect with a new deployment. In the dashboard, **Save and deploy** does both.
A deployment keeps the variables as they were when it was queued, so a retry deploys the
same values. A rollback deploys the older image with the current variables.

## Turn them on

Variables need an encryption key, shared by the API and the worker. Add one to `.env`:

```bash
echo "ENV_ENCRYPTION_KEYS=k1:$(openssl rand -base64 32)" >> .env
```

Then restart the API and the worker. Without the key, the dashboard says variables are
turned off and the API answers `503 ENV_VARS_NOT_CONFIGURED`.

**Back the key up.** Without it, stored secrets can't be decrypted: they would have to be
entered again. A deployment whose secrets can't be decrypted fails with
`SECRETS_UNAVAILABLE`, and the running version keeps serving.

## Change the key

`ENV_ENCRYPTION_KEYS` holds one or more `<id>:<key>` pairs, comma-separated. The first key
encrypts new values; every listed key can decrypt.

1. Put a new key first: `ENV_ENCRYPTION_KEYS=k2:<new key>,k1:<old key>`.
2. Restart the API and worker, then run `pnpm env:reencrypt`. It moves every stored secret
   (and the copies kept by deployments) to the first key, and lists any it couldn't decrypt.
3. Remove the old key and restart again.

## How they reach the app

The worker decrypts the deployment's variables and writes them into one Kubernetes Secret
per app (`app-<id>-env`), which the container loads with `envFrom`. Plain and secret
variables go into the same Secret.

Kubernetes Secrets are only base64-encoded. The local K3s cluster stores them unencrypted
in its own datastore; a remote setup should turn on K3s secrets encryption
(`--secrets-encryption`). `kubectl describe pod` shows only the Secret's name.

## Rules

- Names: `A–Z`, `0–9`, and `_`, not starting with a digit, at most 128 characters.
  `KUBERNETES_*` and `MINIPAAS_*` are reserved.
- At most 50 variables per app, 8 KiB per value, 64 KiB in total.
- Values are never logged or written to the audit trail; the audit trail lists only the
  names that changed.
