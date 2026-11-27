/** The worker is shutting down mid-job; the job is released for another attempt. */
export class ShutdownError extends Error {
  constructor() {
    super("Worker is shutting down");
    this.name = "ShutdownError";
  }
}
