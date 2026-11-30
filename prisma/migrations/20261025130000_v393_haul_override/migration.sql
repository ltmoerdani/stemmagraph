-- Additive haul override date column (v393 Manual Haul Date Override,
-- phase 2 reminder). The haul date (annual death anniversary) is set by the
-- family; many haul traditions do not fall exactly on the death date.
-- Format YYYY-MM-DD as a string. NULL = fallback to deathDate.
-- Safe on existing data.
ALTER TABLE "FamilyMember" ADD COLUMN "haulOverrideDate" TEXT;
