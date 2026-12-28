/** Same image as docker-compose.yml, so pg_dump is never older than the server. */
export const DEFAULT_PG_TOOLS_IMAGE = "postgres:18-alpine";

/** Under the home folder, so backups never land in the repository. */
export const DEFAULT_BACKUP_DIR_NAME = "minipaas-backups";

export const BACKUP_FILE_EXTENSION = ".dump";

/** Postgres identifiers we create: lower case, no quoting needed. */
export const DATABASE_NAME_PATTERN = /^[a-z_][a-z0-9_]{0,62}$/;

/** Hosts that mean "this machine" and need rewriting inside a container. */
export const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

export const DOCKER_HOST_ALIAS = "host.docker.internal";
