import type { Prisma } from "../generated/prisma/client.js";
import type { EnvVarSnapshot } from "./env-snapshot.js";

type EnvClient = Pick<Prisma.TransactionClient, "appEnvVar">;

/**
 * The app's current variables, ready for `deployments.env_vars`. Call inside the transaction
 * that creates the deployment, so the snapshot matches what was saved at that moment.
 */
export async function snapshotEnvVars(
  client: EnvClient,
  applicationId: string,
): Promise<EnvVarSnapshot[]> {
  const rows = await client.appEnvVar.findMany({
    where: { applicationId },
    orderBy: { name: "asc" },
    select: { name: true, secret: true, value: true, encryptedValue: true },
  });
  return rows.map((row) =>
    row.secret
      ? { name: row.name, encryptedValue: row.encryptedValue! }
      : { name: row.name, value: row.value! },
  );
}
