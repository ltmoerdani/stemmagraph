-- v405: ASSO associations between individuals, phase 1 (GEDCOM 7 round-trip).
-- Additive only: one new JSON column on FamilyMember, no drop of any kind.
ALTER TABLE "FamilyMember" ADD COLUMN "associations" JSON;
