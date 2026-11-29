/**
 * applySeedTemplate (GOAL v154 lanjutan): konsumsi data seed template onboarding.
 *
 * Modul orkestrasi tanpa React: menerima adapter + treeId + template, lalu
 * menulis anggota dan relasi contoh ke penyimpanan lewat adapter. Kontrak:
 * - Urutan insert mengikuti urutan `persons` di template.
 * - Gender seed (M/F/X/U) dipetakan ke union `CreateMemberInput['gender']`
 *   (male|female|other), sama seperti `seedToMemberInputs` di seedTemplates.
 * - Generasi dihitung deterministik dari graf seed: root = 1,
 *   anak = max(generasi parent) + 1.
 * - `birthDate` DIISI dari generasi, bukan dibiarkan ke default server.
 *   Kolom `birthDate` bertipe DateTime wajib; bila key-nya tidak dikirim,
 *   Prisma memakai `now()` sehingga setiap anggota contoh berumur 0 tahun
 *   dan mencemari statistik usia. Nilainya data contoh deterministik
 *   (bukan data acak): generasi 1 = 1940-01-01, tiap generasi anak +25
 *   tahun (`seedBirthDateForGeneration`). UI menandai hasil onboarding
 *   sebagai template, jadi tanggal ini tidak pernah diklaim sebagai fakta.
 * - Relasi parent memakai arah (parent, child) mengikuti konvensi
 *   `familyStore.addMemberWithRelationship` dan pembaca hydrateMembers yang
 *   hanya memahami `type: 'parent'` dengan memberId = orang tua.
 * - Pasangan dedupe per pasangan id terurut: tepat satu edge `spouse`.
 * - Satu kegagalan tidak menggagalkan sisanya; pesan dikumpulkan di `failures`
 *   sehingga pohon setengah terisi tetap bisa dipakai pengguna.
 * - Idempoten best-effort: anggota yang namanya sudah ada di tree dilewati, dan
 *   relasi hanya dibuat bila minimal satu ujungnya anggota baru pada run ini
 *   (run kedua pada tree yang sama tidak menambah baris apa pun).
 */
import type { CreateMemberInput, FamilyMemberRecord, MemberRelationship } from '../adapters/types';
import type { SeedPerson, SeedTemplate } from './seedTemplates';

/**
 * Permukaan adapter minimal yang dibutuhkan modul ini. `DataAdapter` memenuhi
 * kontrak ini secara struktural, dan adapter palsu di test cukup menyediakan
 * tiga method ini.
 */
export interface SeedAdapter {
  listMembers(treeId: string): Promise<Array<Pick<FamilyMemberRecord, 'id' | 'name'>>>;
  createMember(treeId: string, input: CreateMemberInput): Promise<Pick<FamilyMemberRecord, 'id'>>;
  createRelationship(
    treeId: string,
    memberId: string,
    relatedId: string,
    type: MemberRelationship['type'],
  ): Promise<unknown>;
}

export interface ApplySeedTemplateInput {
  adapter: SeedAdapter;
  treeId: string;
  template: SeedTemplate;
}

export interface ApplySeedTemplateSummary {
  membersCreated: number;
  relationshipsCreated: number;
  failures: string[];
}

/** Petakan gender seed ke union gender member aplikasi. */
export function mapSeedGender(gender: SeedPerson['gender']): CreateMemberInput['gender'] {
  if (gender === 'M') return 'male';
  if (gender === 'F') return 'female';
  return 'other';
}

/** Tahun lahir contoh untuk generasi 1 (data template, bukan data nyata). */
export const SEED_BIRTH_YEAR_BASE = 1940;

/** Jarak antargenerasi contoh dalam tahun (satu generasi ≈ 25 tahun). */
export const SEED_GENERATION_SPAN_YEARS = 25;

/**
 * Tanggal lahir contoh yang deterministik dari nomor generasi.
 *
 * Dipakai sebagai pengganti default `now()` server: generasi 1 = 1940-01-01,
 * tiap generasi berikutnya +25 tahun (generasi 2 = 1965, 3 = 1990, dst.).
 * Nilai yang tidak masuk akal (NaN, <1) dianggap generasi 1 supaya fungsi
 * ini tidak pernah melempar dan tidak pernah menghasilkan tahun mustahil.
 */
export function seedBirthDateForGeneration(generation: number): string {
  const safeGeneration =
    Number.isFinite(generation) && generation >= 1 ? Math.floor(generation) : 1;
  const year = SEED_BIRTH_YEAR_BASE + (safeGeneration - 1) * SEED_GENERATION_SPAN_YEARS;
  return `${year}-01-01`;
}

/**
 * Hitung generasi tiap person dari graf `parentLinks`. Root (tanpa parent) = 1,
 * anak = max(generasi parent) + 1. Person asing atau siklus diperlakukan sebagai
 * root agar fungsi ini tidak pernah melempar.
 */
export function computeSeedGenerations(template: SeedTemplate): Map<string, number> {
  const byId = new Map(template.persons.map((p) => [p.id, p]));
  const generations = new Map<string, number>();
  const visiting = new Set<string>();

  const resolve = (id: string): number => {
    const cached = generations.get(id);
    if (cached !== undefined) return cached;
    const person = byId.get(id);
    // Id tak dikenal atau siklus: hentikan rekursi tanpa throw.
    if (!person || visiting.has(id)) return 1;

    visiting.add(id);
    let generation = 1;
    for (const parentId of person.parentLinks) {
      const parentGeneration = resolve(parentId);
      if (parentGeneration + 1 > generation) generation = parentGeneration + 1;
    }
    visiting.delete(id);

    generations.set(id, generation);
    return generation;
  };

  for (const person of template.persons) resolve(person.id);
  return generations;
}

/** Kunci nama untuk pencocokan idempoten (trim + lowercase, best-effort). */
function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

/** Ringkas pesan error apa pun menjadi satu baris pendek untuk `failures`. */
function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * Tulis satu template seed ke tree yang sudah dibuat.
 *
 * Tidak pernah melempar: kegagalan per anggota/relasi dicatat di `failures`
 * dan proses lanjut ke entri berikutnya.
 */
export async function applySeedTemplate({
  adapter,
  treeId,
  template,
}: ApplySeedTemplateInput): Promise<ApplySeedTemplateSummary> {
  const failures: string[] = [];
  const generations = computeSeedGenerations(template);
  // seedId → id asli hasil createMember (atau id anggota lama yang namanya cocok).
  const realIds = new Map<string, string>();
  // Anggota yang benar-benar dibuat pada run ini; dipakai sebagai syarat edge.
  const createdThisRun = new Set<string>();

  let membersCreated = 0;
  let relationshipsCreated = 0;

  // Index nama → id untuk penjaga idempoten. Bila daftar gagal dibaca, seed
  // tetap dijalankan (kegagalan dicatat sebagai peringatan, bukan blocker).
  const existingByName = new Map<string, string>();
  try {
    const existing = await adapter.listMembers(treeId);
    for (const member of existing) existingByName.set(nameKey(member.name), member.id);
  } catch (error) {
    failures.push(`daftar anggota tidak terbaca: ${describeError(error)}`);
  }

  // ── Fase 1: anggota, urut persons ──────────────────────
  for (const person of template.persons) {
    const existingId = existingByName.get(nameKey(person.nama));
    if (existingId) {
      realIds.set(person.id, existingId);
      continue;
    }

    try {
      const generation = generations.get(person.id) ?? 1;
      const record = await adapter.createMember(treeId, {
        name: person.nama,
        gender: mapSeedGender(person.gender),
        // Tanggal lahir contoh: diturunkan dari generasi (lihat catatan
        // kontrak di kepala berkas), supaya tidak jatuh ke default now().
        birthDate: seedBirthDateForGeneration(generation),
        isAlive: true,
        generation,
        maritalStatus: 'single',
      });
      realIds.set(person.id, record.id);
      existingByName.set(nameKey(person.nama), record.id);
      createdThisRun.add(person.id);
      membersCreated += 1;
    } catch (error) {
      failures.push(`gagal membuat anggota ${person.nama}: ${describeError(error)}`);
    }
  }

  /** Edge hanya dibuat bila minimal satu ujungnya baru pada run ini. */
  const touchesNewMember = (a: string, b: string): boolean =>
    createdThisRun.has(a) || createdThisRun.has(b);

  // ── Fase 2: relasi parent (parent, child) ──────────────
  // Dedupe per pasangan seed agar parentLinks ganda tidak menghasilkan edge ganda.
  const parentEdges = new Map<string, { parentSeedId: string; childSeedId: string }>();
  for (const person of template.persons) {
    for (const parentSeedId of person.parentLinks) {
      parentEdges.set(`${parentSeedId}->${person.id}`, { parentSeedId, childSeedId: person.id });
    }
  }

  for (const edge of parentEdges.values()) {
    const parentRealId = realIds.get(edge.parentSeedId);
    const childRealId = realIds.get(edge.childSeedId);
    // Ujung yang gagal dibuat dilewati tanpa menambah failure kedua.
    if (!parentRealId || !childRealId) continue;
    if (!touchesNewMember(edge.parentSeedId, edge.childSeedId)) continue;

    try {
      await adapter.createRelationship(treeId, parentRealId, childRealId, 'parent');
      relationshipsCreated += 1;
    } catch (error) {
      failures.push(
        `gagal membuat relasi parent ${edge.parentSeedId}->${edge.childSeedId}: ${describeError(error)}`,
      );
    }
  }

  // ── Fase 3: relasi spouse, satu edge per pasangan ──────
  // Pasangan bisa ditulis dua arah di template; kunci id terurut menormalkannya.
  const spousePairs = new Map<string, { aSeedId: string; bSeedId: string }>();
  for (const person of template.persons) {
    if (!person.pasangan || person.pasangan === person.id) continue;
    const [aSeedId, bSeedId] = [person.id, person.pasangan].sort();
    spousePairs.set(`${aSeedId}|${bSeedId}`, { aSeedId, bSeedId });
  }

  for (const pair of spousePairs.values()) {
    const aRealId = realIds.get(pair.aSeedId);
    const bRealId = realIds.get(pair.bSeedId);
    if (!aRealId || !bRealId) continue;
    if (!touchesNewMember(pair.aSeedId, pair.bSeedId)) continue;

    try {
      await adapter.createRelationship(treeId, aRealId, bRealId, 'spouse');
      relationshipsCreated += 1;
    } catch (error) {
      failures.push(
        `gagal membuat relasi spouse ${pair.aSeedId}-${pair.bSeedId}: ${describeError(error)}`,
      );
    }
  }

  return { membersCreated, relationshipsCreated, failures };
}
