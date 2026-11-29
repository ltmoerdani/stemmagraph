/**
 * Unit test applySeedTemplate (GOAL v154 lanjutan).
 *
 * Adapter palsu in-memory dipakai supaya test bebas DB/network dan bisa
 * mensimulasikan kegagalan satu anggota tanpa mocking library.
 */
import { describe, expect, it } from 'vitest';
import type {
  CreateMemberInput,
  FamilyMemberRecord,
  MemberRelationship,
} from '../adapters/types';
import { SEED_TEMPLATES, type SeedTemplate } from './seedTemplates';
import {
  applySeedTemplate,
  computeSeedGenerations,
  mapSeedGender,
  type SeedAdapter,
} from './applySeedTemplate';

function tpl(templateId: string): SeedTemplate {
  const found = SEED_TEMPLATES.find((t) => t.templateId === templateId);
  if (!found) throw new Error(`template ${templateId} tidak ada`);
  return found;
}

/** Adapter palsu: menyimpan anggota/relasi di array dan bisa dipaksa gagal per nama. */
class FakeAdapter implements SeedAdapter {
  members: FamilyMemberRecord[] = [];
  relationships: MemberRelationship[] = [];
  failOnNames = new Set<string>();
  private seq = 0;

  async listMembers(treeId: string): Promise<Array<Pick<FamilyMemberRecord, 'id' | 'name'>>> {
    return this.members
      .filter((m) => m.treeId === treeId)
      .map((m) => ({ id: m.id, name: m.name }));
  }

  async createMember(treeId: string, input: CreateMemberInput): Promise<Pick<FamilyMemberRecord, 'id'>> {
    if (this.failOnNames.has(input.name)) throw new Error(`gagal sintetis: ${input.name}`);
    this.seq += 1;
    const record: FamilyMemberRecord = {
      id: `mem-${this.seq}`,
      treeId,
      name: input.name,
      gender: input.gender,
      birthDate: input.birthDate,
      isAlive: input.isAlive ?? true,
      generation: input.generation ?? 1,
      maritalStatus: input.maritalStatus ?? 'single',
    };
    this.members.push(record);
    return { id: record.id };
  }

  async createRelationship(
    treeId: string,
    memberId: string,
    relatedId: string,
    type: MemberRelationship['type'],
  ): Promise<unknown> {
    this.seq += 1;
    const relationship: MemberRelationship = {
      id: `rel-${this.seq}`,
      treeId,
      memberId,
      relatedId,
      type,
    };
    this.relationships.push(relationship);
    return relationship;
  }
}

const TREE_ID = 'tree-uji';

describe('mapSeedGender', () => {
  it('memetakan M/F/X/U ke union gender member', () => {
    expect(mapSeedGender('M')).toBe('male');
    expect(mapSeedGender('F')).toBe('female');
    expect(mapSeedGender('X')).toBe('other');
    expect(mapSeedGender('U')).toBe('other');
  });
});

describe('computeSeedGenerations', () => {
  it('keluarga-inti menghasilkan generasi 1,1,2,3', () => {
    const generations = computeSeedGenerations(tpl('keluarga-inti'));
    expect(['p1', 'p2', 'p3', 'p4'].map((id) => generations.get(id))).toEqual([1, 1, 2, 3]);
  });

  it('tarombo-batak: anak dari dua garis memakai parent terdalam', () => {
    const generations = computeSeedGenerations(tpl('tarombo-batak'));
    expect(generations.get('r1')).toBe(1);
    expect(generations.get('c1')).toBe(2);
    expect(generations.get('c2')).toBe(3);
    expect(generations.get('d1')).toBe(2);
    expect(generations.get('g1')).toBe(4);
  });
});

describe('applySeedTemplate', () => {
  it('keluarga-inti: 4 anggota, 3 edge parent, 1 edge spouse, generasi 1,1,2,3', async () => {
    const adapter = new FakeAdapter();
    const summary = await applySeedTemplate({
      adapter,
      treeId: TREE_ID,
      template: tpl('keluarga-inti'),
    });

    expect(summary).toEqual({ membersCreated: 4, relationshipsCreated: 4, failures: [] });
    expect(adapter.members).toHaveLength(4);
    expect(adapter.members.map((m) => m.name)).toEqual([
      'Person A',
      'Person B',
      'Person C',
      'Person D',
    ]);
    expect(adapter.members.map((m) => m.generation)).toEqual([1, 1, 2, 3]);
    expect(adapter.members.map((m) => m.gender)).toEqual(['male', 'female', 'other', 'other']);

    const parentEdges = adapter.relationships.filter((r) => r.type === 'parent');
    expect(parentEdges).toHaveLength(3);
    // Arah edge parent selalu (parent, child).
    expect(parentEdges.map((r) => `${r.memberId}->${r.relatedId}`)).toEqual([
      'mem-1->mem-3',
      'mem-2->mem-3',
      'mem-3->mem-4',
    ]);

    const spouseEdges = adapter.relationships.filter((r) => r.type === 'spouse');
    expect(spouseEdges).toHaveLength(1);
    expect(spouseEdges[0]).toMatchObject({ memberId: 'mem-1', relatedId: 'mem-2' });
  });

  it('tarombo-batak: 9 anggota, 7 edge parent, 1 edge spouse', async () => {
    const adapter = new FakeAdapter();
    const summary = await applySeedTemplate({
      adapter,
      treeId: TREE_ID,
      template: tpl('tarombo-batak'),
    });

    expect(summary).toEqual({ membersCreated: 9, relationshipsCreated: 8, failures: [] });
    expect(adapter.members).toHaveLength(9);
    expect(adapter.relationships.filter((r) => r.type === 'parent')).toHaveLength(7);
    expect(adapter.relationships.filter((r) => r.type === 'spouse')).toHaveLength(1);
    // generasi: r1=1 c1=2 c2=3 r2=1 d1=2 g1=4 r3=1 e1=2 e2=3
    expect(adapter.members.map((m) => m.generation)).toEqual([1, 2, 3, 1, 2, 4, 1, 2, 3]);
  });

  it('zupu: 8 anggota, 7 edge parent, tanpa edge spouse', async () => {
    const adapter = new FakeAdapter();
    const summary = await applySeedTemplate({ adapter, treeId: TREE_ID, template: tpl('zupu') });

    expect(summary.membersCreated).toBe(8);
    expect(summary.failures).toEqual([]);
    expect(adapter.relationships.filter((r) => r.type === 'parent')).toHaveLength(7);
    expect(adapter.relationships.filter((r) => r.type === 'spouse')).toHaveLength(0);
  });

  it('idempoten: run kedua pada tree yang sama tidak membuat baris baru', async () => {
    const adapter = new FakeAdapter();
    const template = tpl('keluarga-inti');

    const first = await applySeedTemplate({ adapter, treeId: TREE_ID, template });
    expect(first.membersCreated).toBe(4);

    const memberCountAfterFirst = adapter.members.length;
    const relationshipCountAfterFirst = adapter.relationships.length;

    const second = await applySeedTemplate({ adapter, treeId: TREE_ID, template });

    expect(second).toEqual({ membersCreated: 0, relationshipsCreated: 0, failures: [] });
    expect(adapter.members).toHaveLength(memberCountAfterFirst);
    expect(adapter.relationships).toHaveLength(relationshipCountAfterFirst);
  });

  it('kegagalan satu anggota tidak menghentikan sisanya dan dilaporkan', async () => {
    const adapter = new FakeAdapter();
    adapter.failOnNames.add('Person C');

    const summary = await applySeedTemplate({
      adapter,
      treeId: TREE_ID,
      template: tpl('keluarga-inti'),
    });

    expect(summary.membersCreated).toBe(3);
    expect(summary.failures).toHaveLength(1);
    expect(summary.failures[0]).toContain('Person C');
    expect(adapter.members.map((m) => m.name)).toEqual(['Person A', 'Person B', 'Person D']);
    // Edge yang butuh p3 dilewati; edge pasangan p1-p2 tetap dibuat.
    expect(adapter.relationships).toHaveLength(1);
    expect(adapter.relationships[0]).toMatchObject({
      memberId: 'mem-1',
      relatedId: 'mem-2',
      type: 'spouse',
    });
  });

  it('kegagalan createRelationship dicatat tanpa melempar', async () => {
    const adapter = new FakeAdapter();
    adapter.createRelationship = async () => {
      throw new Error('relasi ditolak');
    };

    const summary = await applySeedTemplate({
      adapter,
      treeId: TREE_ID,
      template: tpl('keluarga-inti'),
    });

    expect(summary.membersCreated).toBe(4);
    expect(summary.relationshipsCreated).toBe(0);
    expect(summary.failures).toHaveLength(4);
    expect(summary.failures[0]).toContain('relasi ditolak');
  });
});
