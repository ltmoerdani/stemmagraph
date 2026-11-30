import { readFileSync, readdirSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

// v471 AC5: kunci skema additive pada kode aktual, bukan pada draft.
// Dua asersi: (a) schema.prisma memuat tiga kolom baru pada model yang
// benar, (b) migration v471 memuat tepat tiga ALTER TABLE ADD COLUMN
// sehingga sifat additive tidak bisa melenceng tanpa gagal di sini.

const REPO_ROOT = new URL("../../../", import.meta.url);
const SCHEMA_PATH = new URL("prisma/schema.prisma", REPO_ROOT);
const MIGRATIONS_DIR = new URL("prisma/migrations/", REPO_ROOT);
const MIGRATION_NAME = "20261129000000_v471_source_refn_place_lang";

function schemaText(): string {
  return readFileSync(SCHEMA_PATH, "utf8");
}

function modelBlock(text: string, model: string): string {
  const start = text.indexOf(`model ${model} {`);
  expect(start, `model ${model} tidak ditemukan`).toBeGreaterThan(-1);
  const end = text.indexOf("\n}", start);
  expect(end, `model ${model} tanpa penutup`).toBeGreaterThan(start);
  return text.slice(start, end);
}

describe("skema v471 additive (Source refn/refnType, Place lang)", () => {
  const text = schemaText();

  it("model Source memuat refn dan refnType nullable", () => {
    const block = modelBlock(text, "Source");
    expect(block).toMatch(/refn\s+String\?/);
    expect(block).toMatch(/refnType\s+String\?/);
  });

  it("model Place memuat lang nullable", () => {
    const block = modelBlock(text, "Place");
    expect(block).toMatch(/lang\s+String\?/);
  });

  it("kolom lama Place dan Source tidak berubah bentuk", () => {
    const place = modelBlock(text, "Place");
    expect(place).toMatch(/displayName\s+String\b/);
    expect(place).toMatch(/normalizedName\s+String\b/);
    expect(place).toMatch(/@@unique\(\[treeId, normalizedName\]\)/);
    const source = modelBlock(text, "Source");
    expect(source).toMatch(/title\s+String\b/);
  });

  it("migration v471 ada dan memuat tepat tiga ADD COLUMN", () => {
    const dir = new URL(`${MIGRATION_NAME}/migration.sql`, MIGRATIONS_DIR);
    expect(existsSync(dir), `migration ${MIGRATION_NAME} tidak ada`).toBe(true);
    const sql = readFileSync(dir, "utf8");
    const adds = sql.match(/ALTER TABLE "[A-Za-z]+" ADD COLUMN "[A-Za-z]+" TEXT;/g) ?? [];
    expect(adds).toHaveLength(3);
    expect(sql).toContain('ALTER TABLE "Source" ADD COLUMN "refn" TEXT;');
    expect(sql).toContain('ALTER TABLE "Source" ADD COLUMN "refnType" TEXT;');
    expect(sql).toContain('ALTER TABLE "Place" ADD COLUMN "lang" TEXT;');
  });

  it("migration v471 tidak memuat DROP atau RENAME kolom", () => {
    const sql = readFileSync(new URL(`${MIGRATION_NAME}/migration.sql`, MIGRATIONS_DIR), "utf8");
    expect(sql).not.toMatch(/DROP\s+(COLUMN|TABLE)/i);
    expect(sql).not.toMatch(/RENAME/i);
  });

  it("direktori migrations memuat nama v471 sekali saja", () => {
    const entries = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
      .filter((e) => e.isDirectory() && e.name.includes("v471"))
      .map((e) => e.name);
    expect(entries).toEqual([MIGRATION_NAME]);
  });
});
