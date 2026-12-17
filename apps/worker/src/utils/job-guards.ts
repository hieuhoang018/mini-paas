import type {
  ClaimedJob,
  DeleteApplicationJob,
  DeleteJob,
  DeleteProjectJob,
  DeployBuildJob,
  DeployJob,
} from "../types/job.types.js";

// The DB CHECK constraint guarantees these fields per kind; the guards make TypeScript agree.

export const isDeployJob = (job: ClaimedJob): job is DeployJob =>
  job.kind === "DEPLOY" && job.deploymentId !== null;

export const isDeployBuildJob = (job: ClaimedJob): job is DeployBuildJob =>
  job.kind === "DEPLOY_BUILD" && job.buildId !== null;

export const isDeleteApplicationJob = (job: ClaimedJob): job is DeleteApplicationJob =>
  job.kind === "DELETE_APPLICATION" &&
  job.projectId !== null &&
  job.applicationId !== null &&
  job.namespace !== null;

export const isDeleteProjectJob = (job: ClaimedJob): job is DeleteProjectJob =>
  job.kind === "DELETE_PROJECT" && job.projectId !== null && job.namespace !== null;

export const isDeleteJob = (job: ClaimedJob): job is DeleteJob =>
  isDeleteApplicationJob(job) || isDeleteProjectJob(job);
