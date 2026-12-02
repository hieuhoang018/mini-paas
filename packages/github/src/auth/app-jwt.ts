import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { APP_JWT_BACKDATE_SECONDS, APP_JWT_TTL_SECONDS } from "../constants/github.constants.js";
import { GithubConfigError } from "../errors/github-config.error.js";
import { base64url } from "../utils/base64url.js";

/** Parses the App's PEM once. The error never includes the key. */
export function loadAppPrivateKey(pem: string): KeyObject {
  try {
    const key = createPrivateKey(pem);
    if (key.asymmetricKeyType !== "rsa") throw new Error("not RSA");
    return key;
  } catch {
    throw new GithubConfigError("GitHub App private key is not a readable RSA PEM");
  }
}

/**
 * A GitHub App JWT (RS256), used to call `/app/...` endpoints and to mint installation
 * tokens. Back-dated 60s for clock drift; valid for 9 minutes (GitHub's max is 10).
 */
export function createAppJwt(appId: string, key: KeyObject, now: Date = new Date()): string {
  const iat = Math.floor(now.getTime() / 1000) - APP_JWT_BACKDATE_SECONDS;
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({ iat, exp: iat + APP_JWT_BACKDATE_SECONDS + APP_JWT_TTL_SECONDS, iss: appId }),
  );
  const signature = sign("sha256", Buffer.from(`${header}.${claims}`), key);
  return `${header}.${claims}.${base64url(signature)}`;
}
