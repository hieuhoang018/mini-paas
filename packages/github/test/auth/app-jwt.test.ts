import { generateKeyPairSync, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createAppJwt, loadAppPrivateKey } from "../../src/auth/app-jwt.js";
import { GithubConfigError } from "../../src/errors/github-config.error.js";
import { testKeyPair } from "../helpers/keys.js";

const { privateKeyPem, publicKey } = testKeyPair();
const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString()) as unknown;

describe("createAppJwt", () => {
  it("is an RS256 JWT for the app, back-dated 60s and valid 9 minutes", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const jwt = createAppJwt("123456", loadAppPrivateKey(privateKeyPem), now);
    const [header, claims, signature] = jwt.split(".") as [string, string, string];

    expect(decode(header)).toEqual({ alg: "RS256", typ: "JWT" });
    const iat = now.getTime() / 1000 - 60;
    expect(decode(claims)).toEqual({ iat, exp: iat + 600, iss: "123456" });
    expect(
      verify(
        "sha256",
        Buffer.from(`${header}.${claims}`),
        publicKey,
        Buffer.from(signature, "base64url"),
      ),
    ).toBe(true);
  });

  it("accepts PKCS#8 keys too", () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pkcs8 = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    expect(() => loadAppPrivateKey(pkcs8)).not.toThrow();
  });
});

describe("loadAppPrivateKey", () => {
  it("rejects unreadable and non-RSA keys without echoing them", () => {
    const secretish = "-----BEGIN RSA PRIVATE KEY-----\nnot-really\n-----END RSA PRIVATE KEY-----";
    expect(() => loadAppPrivateKey(secretish)).toThrow(GithubConfigError);
    try {
      loadAppPrivateKey(secretish);
    } catch (error) {
      expect(String(error)).not.toContain("not-really");
    }

    const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const ec = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    expect(() => loadAppPrivateKey(ec)).toThrow(GithubConfigError);
  });
});
