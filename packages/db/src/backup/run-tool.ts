import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import type { ToolCommand } from "../types/backup.types.js";

export interface RunOptions {
  /** Feed this file to stdin (pg_restore). */
  stdinFile?: string;
  /** Write stdout to this file, created with mode 600 (pg_dump). */
  stdoutFile?: string;
}

export interface RunResult {
  code: number;
  /** Captured when stdout isn't going to a file. */
  stdout: string;
}

/** Spawns the tool; its stderr goes to ours (Postgres errors name hosts, never passwords). */
export function runTool(tool: ToolCommand, options: RunOptions = {}): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(tool.command, tool.args, {
      env: { ...process.env, ...tool.env },
      stdio: [options.stdinFile ? "pipe" : "ignore", "pipe", "inherit"],
    });
    const out = child.stdout!;
    let stdout = "";
    const outputDone = new Promise<void>((done, fail) => {
      if (options.stdoutFile) {
        const file = createWriteStream(options.stdoutFile, { mode: 0o600 });
        file.on("error", fail).on("finish", done);
        out.pipe(file);
      } else {
        out.setEncoding("utf8").on("data", (chunk: string) => (stdout += chunk));
        out.on("end", done);
      }
    });
    if (options.stdinFile) {
      const input = createReadStream(options.stdinFile);
      input.on("error", reject);
      // The tool may exit early on bad input; that shows up as its exit code.
      child.stdin!.on("error", () => undefined);
      input.pipe(child.stdin!);
    }
    child.on("error", (err) =>
      reject(new Error(`Could not run ${tool.command}: ${(err as Error).message}`)),
    );
    child.on("close", (code) => {
      outputDone.then(() => resolve({ code: code ?? 1, stdout }), reject);
    });
  });
}
