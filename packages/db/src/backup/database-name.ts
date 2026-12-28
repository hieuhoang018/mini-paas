import { DATABASE_NAME_PATTERN } from "./backup.constants.js";

/** A database name we can create without quoting tricks. */
export const isDatabaseName = (name: string) => DATABASE_NAME_PATTERN.test(name);

/** Double-quoted identifier, for names already checked with isDatabaseName. */
export const quoteIdentifier = (name: string) => `"${name.replaceAll('"', '""')}"`;
