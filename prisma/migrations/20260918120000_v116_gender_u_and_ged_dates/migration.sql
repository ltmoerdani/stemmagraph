-- V116-II: gender M/F/X/U normalization plus GEDCOM date columns.
-- No DELETE, no DROP, other tables untouched.

ALTER TABLE "FamilyMember" ADD COLUMN "birthDateGed" TEXT;
ALTER TABLE "FamilyMember" ADD COLUMN "deathDateGed" TEXT;

UPDATE "FamilyMember"
SET gender = CASE lower(gender)
  WHEN 'male' THEN 'M'
  WHEN 'female' THEN 'F'
  WHEN 'other' THEN 'X'
  ELSE 'U'
END;
