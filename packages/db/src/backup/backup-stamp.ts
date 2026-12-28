/** "20261228t120501z": a lower-case UTC stamp usable in database names. */
export const databaseStamp = (now: Date) =>
  now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z")
    .toLowerCase();
