-- Additive merge approval table (v392 Risky Merge Approval Workflow phase 1).
-- One row = one high-risk merge approval request created by the merge route
-- when assessMergeRisk reports NEEDS_APPROVAL. The merge is only executed
-- after another owner/editor role (decider different from the requester) approves.
-- Safe on existing data; no backfill required.
-- SQLite dialect: the FK is declared inline inside CREATE TABLE, because
-- SQLite does not support ALTER TABLE ... ADD CONSTRAINT FOREIGN KEY
-- (this used to make migrate deploy fail with P3018 near "CONSTRAINT").
-- The constraint name stays "MergeApproval_treeId_fkey" so it matches the
-- Prisma schema and triggers no drift when the migration is compared with the datamodel.
CREATE TABLE "MergeApproval" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "treeId" TEXT NOT NULL,
    "primaryId" TEXT NOT NULL,
    "duplicateId" TEXT NOT NULL,
    "reasons" JSON NOT NULL,
    "planStats" JSON NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "requesterId" TEXT NOT NULL,
    "deciderId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" DATETIME,
    "expiresAt" DATETIME NOT NULL,
    CONSTRAINT "MergeApproval_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "FamilyTree" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "MergeApproval_treeId_status_idx" ON "MergeApproval"("treeId", "status");
