-- AlterEnum
ALTER TYPE "DeploymentErrorCode" ADD VALUE 'SECRETS_UNAVAILABLE';

-- AlterTable
ALTER TABLE "deployments" ADD COLUMN     "env_vars" JSONB NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "app_env_vars" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "secret" BOOLEAN NOT NULL,
    "value" TEXT,
    "encrypted_value" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "app_env_vars_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_env_vars_application_id_name_key" ON "app_env_vars"("application_id", "name");

-- AddForeignKey
ALTER TABLE "app_env_vars" ADD CONSTRAINT "app_env_vars_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Plain values are stored as they are, secrets only encrypted (ADR 0003).
ALTER TABLE "app_env_vars" ADD CONSTRAINT "app_env_vars_value_kind_check"
  CHECK (
    ("secret" AND "value" IS NULL AND "encrypted_value" LIKE 'v1:%')
    OR (NOT "secret" AND "value" IS NOT NULL AND "encrypted_value" IS NULL)
  );
-- Same rule as the API: [A-Z_][A-Z0-9_]*, at most 128 characters.
ALTER TABLE "app_env_vars" ADD CONSTRAINT "app_env_vars_name_check"
  CHECK ("name" ~ '^[A-Z_][A-Z0-9_]{0,127}$');
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_env_vars_array_check"
  CHECK (jsonb_typeof("env_vars") = 'array');
