/** This worker no longer holds the job's lease; another worker may own it now. Stop without writing. */
export class LeaseLostError extends Error {
  constructor(readonly jobId: string) {
    super(`Lease lost for job ${jobId}`);
    this.name = "LeaseLostError";
  }
}
