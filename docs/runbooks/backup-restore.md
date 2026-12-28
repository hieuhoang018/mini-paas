# Back up and restore the database

PostgreSQL holds everything MiniPaaS knows: users, projects, apps, deploy history, the audit
trail, and app variables (secret values encrypted). The cluster can be rebuilt from it by
deploying each app again; it can't be rebuilt from the cluster.

## What to keep

| What                  | Where                      | Without it                                                       |
| --------------------- | -------------------------- | ---------------------------------------------------------------- |
| A database backup     | `pnpm db:backup` output    | Everything is lost                                               |
| `ENV_ENCRYPTION_KEYS` | `.env` (not in the backup) | Secret variables can't be read; their owners must set them again |
| `.env` otherwise      | GitHub App key and secrets | Recreate them on GitHub (see [github.md](../github.md))          |

Keep the keys apart from the backups (for example in a password manager), so one leaked
folder doesn't give away both. The backup contains plain variable values, user names,
GitHub logins, and the audit trail: treat it as sensitive.

## Back up

```bash
pnpm db:backup
# Backed up "minipaas" to /Users/you/minipaas-backups/minipaas-20261228T120501Z.dump (48 KiB, 104 entries).
```

- It dumps `DATABASE_URL` in pg_dump's custom format, without owners or grants, so it
  restores under any role.
- Files go to `BACKUP_DIR` (default `~/minipaas-backups`). The command refuses a folder
  inside the repository, creates the folder readable only by you, and the file mode 600.
- The file is written as `.partial` and renamed only after it reads back, so a file without
  that suffix is complete.
- The API and worker can keep running.
- The password goes to the Postgres tools through the environment, never the command line.

**Postgres tools.** By default the commands run `pg_dump`, `pg_restore`, and `psql` from the
`postgres:18-alpine` image (the same as `docker-compose.yml`), because `pg_dump` must be at
least the server's version. `PG_TOOLS=host` uses the ones on your `PATH`; `PG_TOOLS_IMAGE`
picks another image.

There is no schedule yet: run it before upgrades, migrations, and anything risky. Copying
backups to another machine is up to you.

## Check a backup (restore into a scratch database)

Restoring into a new database proves a backup works without touching anything:

```bash
pnpm db:restore ~/minipaas-backups/minipaas-20261228T120501Z.dump --into minipaas_check
psql postgresql://minipaas:minipaas@127.0.0.1:5433/minipaas_check -c 'select count(*) from projects'
```

`--into` creates the database and fails if it already exists. If the restore fails, the
half-filled database is dropped again. Drop the scratch database yourself when done
(`DROP DATABASE minipaas_check;`).

## Restore over the live database

1. Stop the dashboard, the API, and the worker. The command refuses while anything else is
   connected.
2. Restore:

   ```bash
   pnpm db:restore ~/minipaas-backups/minipaas-20261228T120501Z.dump --replace --yes
   ```

   It restores into a side database first. Only when that worked does it rename the live
   database to `<name>_before_<time>` and the restored one to `<name>`. Nothing is deleted,
   so if something's wrong you can swap back.

3. If the backup is older than the code, apply the newer migrations:
   `pnpm --filter @minipaas/db migrate:deploy`.
4. Make sure `ENV_ENCRYPTION_KEYS` includes the key the secrets were encrypted with.
5. Start the API and worker and open the dashboard. Apps keep running in the cluster during
   all this. Anything created after the backup is missing from the database: delete those
   apps' namespaces or deploy them again.
6. Once you're happy, drop the old copy: `DROP DATABASE <name>_before_<time>;`.

## Checked by

`tests/e2e/specs/operations.e2e.test.ts` backs up the test database, restores it into a
scratch database, reads the app and its secret back with the run's key, shows another key
can't read it, and checks a restore into an existing database is refused. Unit tests in
`packages/db/test/backup/` cover the URL handling, the commands built, and the restore
steps (including that `--replace` never drops anything).
