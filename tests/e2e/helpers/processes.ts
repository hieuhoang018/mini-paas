import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { E2E } from "./e2e-env.js";

const MAX_LOG_CHARS = 20_000;

export interface PlatformProcess {
  name: string;
  /** Recent combined stdout/stderr, for diagnostics when a test fails. */
  logs(): string;
  /** Rejects if the process exits before `stop()` is called. */
  readonly exited: Promise<never>;
  stop(): Promise<void>;
}

/**
 * Runs a built entry point (e.g. apps/api/dist/server.js) with the current Node. `args` are
 * passed to the script (e.g. `next start <dir>`).
 */
export function startProcess(
  name: string,
  entry: string,
  env: Record<string, string>,
  args: string[] = [],
): PlatformProcess {
  // Explicit env only (plus PATH/HOME for kubeconfig lookup): no .env file, no dev DB.
  const child: ChildProcess = spawn(process.execPath, [join(E2E.repoRoot, entry), ...args], {
    env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let output = "";
  const append = (chunk: Buffer) => {
    output = (output + chunk.toString()).slice(-MAX_LOG_CHARS);
  };
  child.stdout?.on("data", append);
  child.stderr?.on("data", append);

  let stopping = false;
  const exited = once(child, "exit").then(([code]) => {
    if (stopping) return new Promise<never>(() => {});
    throw new Error(`${name} exited early with code ${String(code)}:\n${output}`);
  });
  exited.catch(() => {}); // Observed by callers that race against it.

  return {
    name,
    logs: () => output,
    exited,
    async stop() {
      if (child.exitCode !== null) return;
      stopping = true;
      child.kill("SIGTERM");
      const timer = setTimeout(() => child.kill("SIGKILL"), 10_000);
      await once(child, "exit");
      clearTimeout(timer);
    },
  };
}
