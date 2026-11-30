import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const REPO_ROOT = new URL("../../../", import.meta.url);
const DRAFT_PATH = new URL("prisma/schema-genealogy-draft.prisma", REPO_ROOT);

function draftSchemaText(): string {
  return readFileSync(DRAFT_PATH, "utf8");
}

describe("genealogy-grade schema draft (ADR 0011, phase 1)", () => {
  const text = draftSchemaText();

  it("the draft file exists and marks itself as DRAFT", () => {
    expect(text).toContain("S1 DRAFT");
    expect(text).toContain("NOT loaded by the Prisma generator");
  });

  it("has models Place, Source, Citation, LifeEvent", () => {
    for (const model of ["Place", "Source", "Citation", "LifeEvent"]) {
      expect(text).toMatch(new RegExp(`model ${model} \\{`));
    }
  });

  it("the Gender enum has UNKNOWN and no default male", () => {
    expect(text).toMatch(/enum Gender \{[\s\S]*UNKNOWN/);
    expect(text).toMatch(/enum Gender \{[\s\S]*OTHER/);
    expect(text).not.toMatch(/Gender @default\(MALE\)/);
  });

  it("the DateKind enum covers uncertain precision", () => {
    for (const kind of ["EXACT", "ABOUT", "BEFORE", "AFTER", "RANGE"]) {
      expect(text).toMatch(new RegExp(`enum DateKind \\{[\\s\\S]*${kind}`));
    }
  });

  it("typed dates: composite kind + start/end + original source text", () => {
    expect(text).toContain("dateKind          DateKind");
    expect(text).toContain("yearStart         Int?");
    expect(text).toContain("yearEnd           Int?");
    expect(text).toContain("originalDateString String");
  });

  it("LifeEvent links the partner and the source", () => {
    expect(text).toContain("partnerMemberId String?");
    expect(text).toContain("eventType       LifeEventType");
    expect(text).toContain("citationId      String?");
    expect(text).toContain("placeId         String?");
  });

  it("the LifeEventType enum covers core family events", () => {
    for (const t of ["BIRTH", "DEATH", "MARRIAGE", "DIVORCE", "PARTNERSHIP", "ADOPTION"]) {
      expect(text).toMatch(new RegExp(`enum LifeEventType \\{[\\s\\S]*${t}`));
    }
  });
});
