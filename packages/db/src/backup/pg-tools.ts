import type { PgConnection, PgTool, PgToolsOptions, ToolCommand } from "../types/backup.types.js";
import { DOCKER_HOST_ALIAS, LOOPBACK_HOSTS } from "./backup.constants.js";

/**
 * How to run a Postgres client tool against a server. In docker mode the tool runs in a
 * throwaway container (`-i` for piping dumps through stdin/stdout); variables are passed by
 * name only (`-e PGPASSWORD`), so their values stay out of the arguments.
 */
export function pgToolCommand(
  tool: PgTool,
  args: string[],
  connection: PgConnection,
  options: PgToolsOptions,
): ToolCommand {
  if (options.mode === "host") return { command: tool, args, env: connection.env };

  const env = { ...connection.env };
  const network: string[] = [];
  if (LOOPBACK_HOSTS.has(connection.host)) {
    if (options.platform === "linux") {
      network.push("--network", "host");
    } else {
      // Docker Desktop: the host's loopback is reachable under this name.
      env.PGHOST = DOCKER_HOST_ALIAS;
      network.push("--add-host", `${DOCKER_HOST_ALIAS}:host-gateway`);
    }
  }
  const passEnv = Object.keys(env).flatMap((name) => ["-e", name]);
  return {
    command: "docker",
    args: ["run", "--rm", "-i", ...network, ...passEnv, options.image, tool, ...args],
    env,
  };
}
