/** Where the platform API is, read at request time (not baked in at build time). */
export const apiUrl = (): string => process.env.API_URL ?? "http://127.0.0.1:3001";
