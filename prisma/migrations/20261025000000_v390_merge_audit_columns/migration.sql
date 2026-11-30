-- Additive merge audit columns (v390 Guided Member Merge phase 1).
-- Duplicate member rows are never deleted: mergedIntoId points at the
-- primary, mergedAt records the merge time. NULL = not merged yet.
-- Safe on existing data; no backfill required.
ALTER TABLE "FamilyMember" ADD COLUMN "mergedIntoId" TEXT;
ALTER TABLE "FamilyMember" ADD COLUMN "mergedAt" DATETIME;
