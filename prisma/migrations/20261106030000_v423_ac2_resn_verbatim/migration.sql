-- GOAL v423 AC2: RESN enforcement (privacy restriction).
-- Additive only: one verbatim column on FamilyMember, no drop or
-- change to other columns. SQLite dialect. NULL means no RESN recorded
-- (the previous behaviour is fully preserved).

-- AlterTable
ALTER TABLE "FamilyMember" ADD COLUMN "resnVerbatim" TEXT;
