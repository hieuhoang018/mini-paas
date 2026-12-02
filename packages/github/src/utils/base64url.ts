export const base64url = (input: string | Buffer): string =>
  Buffer.from(input).toString("base64url");
