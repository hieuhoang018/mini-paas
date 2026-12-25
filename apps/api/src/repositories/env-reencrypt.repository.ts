import { parseEnvSnapshot, type PrismaClient } from "@minipaas/db";
import { DecryptError, type Keyring } from "@minipaas/secrets";
import {
  needsReencrypt,
  reencryptSnapshot,
  reencryptValue,
} from "../services/env-reencrypt.service.js";

export interface ReencryptResult {
  variables: number;
  deployments: number;
  /** "<application id>/<name>" of values no listed key could decrypt. */
  failed: string[];
}

/**
 * Moves every stored secret (app variables and deployment snapshots) to the keyring's current
 * key, one row per write. Safe to run again: values already on the current key are skipped.
 */
export async function reencryptAll(
  prisma: PrismaClient,
  keyring: Keyring,
): Promise<ReencryptResult> {
  const result: ReencryptResult = { variables: 0, deployments: 0, failed: [] };
  const fail = (err: unknown, where: string) => {
    if (!(err instanceof DecryptError)) throw err;
    result.failed.push(where);
  };

  const secrets = await prisma.appEnvVar.findMany({
    where: { secret: true },
    select: { id: true, applicationId: true, name: true, encryptedValue: true },
  });
  for (const row of secrets) {
    if (!row.encryptedValue || !needsReencrypt(keyring, row.encryptedValue)) continue;
    try {
      const encryptedValue = reencryptValue(keyring, {
        ...row,
        encryptedValue: row.encryptedValue,
      });
      // Only if nobody changed it meanwhile.
      const { count } = await prisma.appEnvVar.updateMany({
        where: { id: row.id, encryptedValue: row.encryptedValue },
        data: { encryptedValue },
      });
      result.variables += count;
    } catch (err) {
      fail(err, `${row.applicationId}/${row.name}`);
    }
  }

  const deployments = await prisma.deployment.findMany({
    where: { NOT: { envVars: { equals: [] } } },
    select: { id: true, applicationId: true, envVars: true },
  });
  for (const row of deployments) {
    try {
      const { snapshot, changed } = reencryptSnapshot(
        keyring,
        row.applicationId,
        parseEnvSnapshot(row.envVars),
      );
      if (!changed) continue;
      await prisma.deployment.update({ where: { id: row.id }, data: { envVars: snapshot } });
      result.deployments += 1;
    } catch (err) {
      fail(err, `deployment ${row.id}`);
    }
  }
  return result;
}
