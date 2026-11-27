import { pino, type Logger } from "pino";

/** JSON logs; every line carries the worker ID so concurrent workers can be told apart. */
export function createLogger(level: string, workerId: string): Logger {
  return pino({ level, base: { service: "worker", workerId } });
}
