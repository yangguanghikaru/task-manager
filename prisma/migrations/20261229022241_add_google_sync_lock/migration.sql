-- AlterTable
ALTER TABLE "GoogleAccount" ADD COLUMN "syncLockOwner" TEXT;
ALTER TABLE "GoogleAccount" ADD COLUMN "syncLockUntil" DATETIME;
