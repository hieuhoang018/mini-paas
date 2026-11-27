import type { Prisma } from "@minipaas/db";
import { LeaseLostError } from "../errors/lease-lost.error.js";
import type { ClaimedJob } from "../types/job.types.js";

type JobUpdate = Prisma.DeploymentJobUpdateManyMutationInput;
type Client = Pick<Prisma.TransactionClient, "deploymentJob">;

/**
 * Updates the job only while this worker still holds it (status CLAIMED, locked_by = us).
 * Throws LeaseLostError otherwise, which also rolls back any surrounding transaction.
 * This fencing is what makes duplicate delivery safe: a worker whose lease was taken
 * over can't overwrite the new owner's results.
 */
export async function updateFencedJob(
  client: Client,
  job: ClaimedJob,
  data: JobUpdate,
): Promise<void> {
  const { count } = await client.deploymentJob.updateMany({
    where: { id: job.id, lockedBy: job.lockedBy, status: "CLAIMED" },
    data,
  });
  if (count === 0) throw new LeaseLostError(job.id);
}
