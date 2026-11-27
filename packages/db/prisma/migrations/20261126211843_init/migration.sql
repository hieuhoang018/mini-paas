-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'USER');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('NOT_DEPLOYED', 'DEPLOYING', 'RUNNING', 'FAILED');

-- CreateEnum
CREATE TYPE "DeploymentStatus" AS ENUM ('QUEUED', 'APPLYING', 'READY', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DeploymentErrorCode" AS ENUM ('INVALID_SPEC', 'INVALID_IMAGE', 'IMAGE_PULL_FAILED', 'INSUFFICIENT_RESOURCES', 'ROLLOUT_TIMEOUT', 'K8S_UNAVAILABLE', 'INGRESS_FAILURE', 'INTERNAL_ERROR');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'CLAIMED', 'DONE', 'FAILED');

-- CreateTable
CREATE TABLE "applications" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "image_reference" TEXT NOT NULL,
    "container_port" INTEGER NOT NULL,
    "hostname" TEXT NOT NULL,
    "cpu_millicores" INTEGER NOT NULL,
    "memory_mib" INTEGER NOT NULL,
    "replicas" INTEGER NOT NULL DEFAULT 1,
    "health_check_path" TEXT,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'NOT_DEPLOYED',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deployments" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "image" TEXT NOT NULL,
    "container_port" INTEGER NOT NULL,
    "cpu_millicores" INTEGER NOT NULL,
    "memory_mib" INTEGER NOT NULL,
    "replicas" INTEGER NOT NULL,
    "health_check_path" TEXT,
    "status" "DeploymentStatus" NOT NULL DEFAULT 'QUEUED',
    "error_code" "DeploymentErrorCode",
    "safe_error_message" TEXT,
    "started_at" TIMESTAMPTZ(3),
    "finished_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deployments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deployment_jobs" (
    "id" UUID NOT NULL,
    "deployment_id" UUID NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_until" TIMESTAMPTZ(3),
    "locked_by" TEXT,
    "last_error_code" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "deployment_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "namespace_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "external_auth_id" TEXT,
    "email" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'ADMIN',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "applications_hostname_key" ON "applications"("hostname");

-- CreateIndex
CREATE UNIQUE INDEX "applications_project_id_slug_key" ON "applications"("project_id", "slug");

-- CreateIndex
CREATE INDEX "deployments_application_id_created_at_idx" ON "deployments"("application_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "deployment_jobs_deployment_id_key" ON "deployment_jobs"("deployment_id");

-- CreateIndex
CREATE INDEX "deployment_jobs_status_next_attempt_at_idx" ON "deployment_jobs"("status", "next_attempt_at");

-- CreateIndex
CREATE UNIQUE INDEX "projects_namespace_name_key" ON "projects"("namespace_name");

-- CreateIndex
CREATE UNIQUE INDEX "projects_owner_id_slug_key" ON "projects"("owner_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "users_external_auth_id_key" ON "users"("external_auth_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deployment_jobs" ADD CONSTRAINT "deployment_jobs_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "deployments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
