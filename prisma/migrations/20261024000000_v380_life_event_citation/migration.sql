-- LifeEventCitation join table (v380, ADR 0011 decision 4, dual-read
-- phase): one row is one citation reference on one life event, with an
-- order to preserve reference read order. Additive only: no existing
-- column or table is changed or dropped. The single citationId column
-- on LifeEvent is KEPT as is until cutover (AC6 v380, out of scope here).

-- CreateTable
CREATE TABLE "LifeEventCitation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lifeEventId" TEXT NOT NULL,
    "citationId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    CONSTRAINT "LifeEventCitation_lifeEventId_fkey" FOREIGN KEY ("lifeEventId") REFERENCES "LifeEvent" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LifeEventCitation_citationId_fkey" FOREIGN KEY ("citationId") REFERENCES "Citation" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "LifeEventCitation_lifeEventId_idx" ON "LifeEventCitation"("lifeEventId");

-- CreateIndex
CREATE INDEX "LifeEventCitation_citationId_idx" ON "LifeEventCitation"("citationId");
