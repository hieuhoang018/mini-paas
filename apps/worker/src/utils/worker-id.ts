import { randomBytes } from "node:crypto";
import { hostname } from "node:os";

/** `<host>-<pid>-<random>`: unique per process, readable in `locked_by`. */
export function generateWorkerId(): string {
  return `${hostname()}-${process.pid}-${randomBytes(3).toString("hex")}`;
}
