-- v394 family calendar ICS feed (phase 1): personal tree subscribe token.
-- Null = feed off (not created yet or already revoked). Unique index so that
-- one token only ever belongs to one tree (effectively unguessable).
ALTER TABLE "FamilyTree" ADD COLUMN "icsFeedToken" TEXT;
CREATE UNIQUE INDEX "FamilyTree_icsFeedToken_key" ON "FamilyTree"("icsFeedToken");