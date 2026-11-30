-- Additive merge journal column (v391 Un-Merge via Merge Journal phase 1).
-- Reverse snapshot written ATOMICALLY inside the same merge transaction:
-- per-side rewire list, deleted relations with full data, moved
-- genealogyEvent and lifeEvent ids, primary id and name, timestamp.
-- NULL on an old merged row means a pre-v391 merge and unmerge is
-- rejected with 422 NO_MERGE_JOURNAL. Safe on existing data.
ALTER TABLE "FamilyMember" ADD COLUMN "mergeJournal" JSON;
