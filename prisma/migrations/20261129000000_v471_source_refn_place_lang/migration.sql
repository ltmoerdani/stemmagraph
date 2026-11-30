-- GOAL v471 AC1: schema additive REFN pada Source dan LANG pada Place.
-- Additive only: tambah kolom, tanpa drop atau ubah kolom lain.
-- SQLite dialect. NULL berarti belum tercatat, perilaku lama utuh.

-- AlterTable
ALTER TABLE "Source" ADD COLUMN "refn" TEXT;

-- AlterTable
ALTER TABLE "Source" ADD COLUMN "refnType" TEXT;

-- AlterTable
ALTER TABLE "Place" ADD COLUMN "lang" TEXT;
