-- v415: Profile Comments Phase 1 (Pillar 2 family collaboration).
-- Additive only: one new Comment table, no drop or change to other columns.
-- SQLite dialect. FK cascade: comments follow the member when the member is
-- deleted, and follow the user account when the account is deleted.

-- CreateTable
CREATE TABLE "Comment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "treeId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Comment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "FamilyMember" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Comment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Comment_memberId_createdAt_idx" ON "Comment"("memberId", "createdAt");
CREATE INDEX "Comment_treeId_idx" ON "Comment"("treeId");
