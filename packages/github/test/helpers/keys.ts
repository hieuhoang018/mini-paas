import { generateKeyPairSync } from "node:crypto";

/** A throwaway RSA key pair, PKCS#1 PEM like the ones GitHub hands out. */
export function testKeyPair() {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  return {
    privateKeyPem: privateKey.export({ type: "pkcs1", format: "pem" }).toString(),
    publicKey,
  };
}
