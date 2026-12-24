-- Accounts and sessions (M4a step 1, ADR 0002): identities per login provider, server-side
-- sessions, invites, role USER -> DEVELOPER (default), optional email. Generated with
-- `prisma migrate diff`; the enum rename and the CHECK constraints at the end are hand-written.

-- CreateEnum
CREATE TYPE "AuthProvider" AS ENUM ('GITHUB');

-- AlterEnum (hand-written: rename keeps existing rows; the generated swap ran before
-- "invites" existed)
ALTER TYPE "UserRole" RENAME VALUE 'USER' TO 'DEVELOPER';

-- DropIndex
DROP INDEX "users_external_auth_id_key";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "external_auth_id",
ADD COLUMN     "disabled_at" TIMESTAMPTZ(3),
ADD COLUMN     "display_name" TEXT,
ALTER COLUMN "email" DROP NOT NULL,
ALTER COLUMN "role" SET DEFAULT 'DEVELOPER';

-- CreateTable
CREATE TABLE "identities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" "AuthProvider" NOT NULL,
    "provider_user_id" TEXT NOT NULL,
    "provider_login" TEXT NOT NULL,
    "last_sign_in_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invites" (
    "id" UUID NOT NULL,
    "provider" "AuthProvider" NOT NULL,
    "provider_user_id" TEXT NOT NULL,
    "provider_login" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'DEVELOPER',
    "invited_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "invites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "identities_user_id_idx" ON "identities"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "identities_provider_provider_user_id_key" ON "identities"("provider", "provider_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "invites_provider_provider_user_id_key" ON "invites"("provider", "provider_user_id");

-- AddForeignKey
ALTER TABLE "identities" ADD CONSTRAINT "identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invites" ADD CONSTRAINT "invites_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Logins are compared case-insensitively, so they are stored lowercase.
ALTER TABLE "identities" ADD CONSTRAINT "identities_provider_login_lowercase_check"
  CHECK ("provider_login" = lower("provider_login") AND "provider_login" <> '');
ALTER TABLE "invites" ADD CONSTRAINT "invites_provider_login_lowercase_check"
  CHECK ("provider_login" = lower("provider_login") AND "provider_login" <> '');

-- Only SHA-256 hashes of session tokens are stored.
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_token_hash_length_check"
  CHECK (octet_length("token_hash") = 32);
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_expiry_check"
  CHECK ("expires_at" > "created_at");
ALTER TABLE "invites" ADD CONSTRAINT "invites_expiry_check"
  CHECK ("expires_at" > "created_at");
