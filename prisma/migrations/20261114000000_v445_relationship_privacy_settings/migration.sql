-- Relationship privacy settings v445 phase 2: one additive new table
-- only, one row per family (1:1 FamilyTree, FK cascade). No existing
-- table column is changed. No row means all default values apply at the
-- application layer.
CREATE TABLE "FamilyPrivacySettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "treeId" TEXT NOT NULL,
    "relationshipSteps" INTEGER NOT NULL DEFAULT 2,
    "relationshipMode" TEXT NOT NULL DEFAULT 'redact-full',
    "posthumousYears" INTEGER NOT NULL DEFAULT 30,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FamilyPrivacySettings_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "FamilyTree" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "FamilyPrivacySettings_treeId_key" ON "FamilyPrivacySettings"("treeId");
