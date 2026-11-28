-- Deletion flow (M2 step 2): one job queue for deploys and deletions.
-- Hand-written: renames deployment_jobs to jobs instead of Prisma's drop + create, so
-- existing jobs are kept.

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('ACTIVE', 'DELETING');
CREATE TYPE "JobKind" AS ENUM ('DEPLOY', 'DELETE_APPLICATION', 'DELETE_PROJECT');

-- AlterEnum
ALTER TYPE "ApplicationStatus" ADD VALUE 'DELETING';

-- AlterTable
ALTER TABLE "projects" ADD COLUMN "status" "ProjectStatus" NOT NULL DEFAULT 'ACTIVE';

-- Rename deployment_jobs -> jobs, with Prisma's default constraint and index names.
ALTER TABLE "deployment_jobs" RENAME TO "jobs";
ALTER TABLE "jobs" RENAME CONSTRAINT "deployment_jobs_pkey" TO "jobs_pkey";
ALTER TABLE "jobs" RENAME CONSTRAINT "deployment_jobs_deployment_id_fkey" TO "jobs_deployment_id_fkey";
ALTER INDEX "deployment_jobs_deployment_id_key" RENAME TO "jobs_deployment_id_key";
ALTER INDEX "deployment_jobs_status_next_attempt_at_idx" RENAME TO "jobs_status_next_attempt_at_idx";

-- Generalize: a kind, an optional deployment, and a snapshot of what a delete job targets.
ALTER TABLE "jobs"
  ADD COLUMN "kind" "JobKind" NOT NULL DEFAULT 'DEPLOY',
  ADD COLUMN "project_id" UUID,
  ADD COLUMN "application_id" UUID,
  ADD COLUMN "namespace" TEXT,
  ADD COLUMN "requested_by_id" UUID,
  ALTER COLUMN "deployment_id" DROP NOT NULL;

-- A DEPLOY job always points at a deployment, and only DEPLOY jobs do.
-- Delete jobs always carry a project and namespace; app deletes also an application.
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_kind_target_check" CHECK (
  ("kind" = 'DEPLOY' AND "deployment_id" IS NOT NULL)
  OR ("kind" = 'DELETE_APPLICATION' AND "deployment_id" IS NULL
      AND "project_id" IS NOT NULL AND "application_id" IS NOT NULL AND "namespace" IS NOT NULL)
  OR ("kind" = 'DELETE_PROJECT' AND "deployment_id" IS NULL
      AND "project_id" IS NOT NULL AND "namespace" IS NOT NULL)
);

-- CreateIndex
CREATE INDEX "jobs_application_id_idx" ON "jobs"("application_id");
CREATE INDEX "jobs_project_id_idx" ON "jobs"("project_id");
