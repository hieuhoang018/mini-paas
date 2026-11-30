-- GitHub integration (M3 step 1): installations, app source, builds, webhook deliveries,
-- and the DEPLOY_BUILD job kind. Generated with `prisma migrate diff`; the CHECK
-- constraints at the end are hand-written.

-- CreateEnum
CREATE TYPE "ApplicationSource" AS ENUM ('IMAGE', 'GITHUB');

-- CreateEnum
CREATE TYPE "DeploymentTrigger" AS ENUM ('MANUAL', 'GITHUB_BUILD');

-- CreateEnum
CREATE TYPE "BuildStatus" AS ENUM ('QUEUED', 'IN_PROGRESS', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "JobKind" ADD VALUE 'DEPLOY_BUILD';

-- AlterTable
ALTER TABLE "applications" ADD COLUMN     "github_branch" TEXT,
ADD COLUMN     "github_repo_full_name" TEXT,
ADD COLUMN     "github_repo_id" BIGINT,
ADD COLUMN     "github_workflow_path" TEXT,
ADD COLUMN     "installation_id" UUID,
ADD COLUMN     "source_type" "ApplicationSource" NOT NULL DEFAULT 'IMAGE';

-- AlterTable
ALTER TABLE "deployments" ADD COLUMN     "commit_sha" TEXT,
ADD COLUMN     "trigger" "DeploymentTrigger" NOT NULL DEFAULT 'MANUAL';

-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "build_id" UUID;

-- CreateTable
CREATE TABLE "builds" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "github_run_id" BIGINT NOT NULL,
    "run_attempt" INTEGER NOT NULL DEFAULT 1,
    "commit_sha" TEXT NOT NULL,
    "commit_message" TEXT,
    "branch" TEXT NOT NULL,
    "status" "BuildStatus" NOT NULL DEFAULT 'QUEUED',
    "conclusion" TEXT,
    "run_url" TEXT,
    "image_digest" TEXT,
    "deploy_error_code" TEXT,
    "deployment_id" UUID,
    "started_at" TIMESTAMPTZ(3),
    "finished_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "builds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "github_installations" (
    "id" UUID NOT NULL,
    "github_installation_id" BIGINT NOT NULL,
    "owner_id" UUID NOT NULL,
    "account_login" TEXT NOT NULL,
    "account_type" TEXT NOT NULL,
    "suspended_at" TIMESTAMPTZ(3),
    "removed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "github_installations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_deliveries" (
    "id" UUID NOT NULL,
    "delivery_id" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "action" TEXT,
    "github_installation_id" BIGINT,
    "outcome" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "builds_deployment_id_key" ON "builds"("deployment_id");

-- CreateIndex
CREATE INDEX "builds_application_id_created_at_idx" ON "builds"("application_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "builds_application_id_github_run_id_run_attempt_key" ON "builds"("application_id", "github_run_id", "run_attempt");

-- CreateIndex
CREATE UNIQUE INDEX "github_installations_github_installation_id_key" ON "github_installations"("github_installation_id");

-- CreateIndex
CREATE INDEX "github_installations_owner_id_idx" ON "github_installations"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_deliveries_delivery_id_key" ON "webhook_deliveries"("delivery_id");

-- CreateIndex
CREATE INDEX "webhook_deliveries_received_at_idx" ON "webhook_deliveries"("received_at" DESC);

-- CreateIndex
CREATE INDEX "applications_github_repo_id_idx" ON "applications"("github_repo_id");

-- CreateIndex
CREATE UNIQUE INDEX "jobs_build_id_key" ON "jobs"("build_id");

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "github_installations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "builds" ADD CONSTRAINT "builds_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "builds" ADD CONSTRAINT "builds_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "deployments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "builds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "github_installations" ADD CONSTRAINT "github_installations_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- An image app has no GitHub fields; a GitHub app has all of them.
ALTER TABLE "applications" ADD CONSTRAINT "applications_source_check" CHECK (
  ("source_type" = 'IMAGE' AND "installation_id" IS NULL AND "github_repo_id" IS NULL
    AND "github_repo_full_name" IS NULL AND "github_branch" IS NULL
    AND "github_workflow_path" IS NULL)
  OR ("source_type" = 'GITHUB' AND "installation_id" IS NOT NULL AND "github_repo_id" IS NOT NULL
    AND "github_repo_full_name" IS NOT NULL AND "github_branch" IS NOT NULL
    AND "github_workflow_path" IS NOT NULL)
);

-- A deployment made from a build always records its commit.
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_trigger_commit_check" CHECK (
  "trigger" = 'MANUAL' OR "commit_sha" IS NOT NULL
);

-- Replaces the M2 check: only DEPLOY_BUILD jobs point at a build. "kind"::text because a
-- value added by ALTER TYPE can't be used as an enum literal in the same transaction.
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_kind_target_check";
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_kind_target_check" CHECK (
  ("kind" = 'DEPLOY' AND "deployment_id" IS NOT NULL AND "build_id" IS NULL)
  OR ("kind" = 'DELETE_APPLICATION' AND "deployment_id" IS NULL AND "build_id" IS NULL
      AND "project_id" IS NOT NULL AND "application_id" IS NOT NULL AND "namespace" IS NOT NULL)
  OR ("kind" = 'DELETE_PROJECT' AND "deployment_id" IS NULL AND "build_id" IS NULL
      AND "project_id" IS NOT NULL AND "namespace" IS NOT NULL)
  OR ("kind"::text = 'DEPLOY_BUILD' AND "build_id" IS NOT NULL AND "deployment_id" IS NULL)
);
