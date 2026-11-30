-- v400: automatic ICS feed token rotation with a grace period.
-- Additive only: two new columns on FamilyTree, no drop of any kind.
ALTER TABLE "FamilyTree" ADD COLUMN "icsFeedTokenPrev" TEXT;
ALTER TABLE "FamilyTree" ADD COLUMN "icsFeedRotatedAt" DATETIME;
