/**
 * Unit tests for applySeedTemplate (GOAL v154 continuation).
 *
 * An in-memory fake adapter is used so the tests are free of DB/network and can
 * simulate a single member failure without mocking a library.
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
  seedBirthDateForGeneration,
  SEED_BIRTH_YEAR_BASE,
  SEED_GENERATION_SPAN_YEARS,
  type SeedAdapter,
} from './applySeedTemplate';

function tpl(templateId: string): SeedTemplate {
  const found = SEED_TEMPLATES.find((t) => t.templateId === templateId);
  if (!found) throw new Error(`template ${templateId} does not exist`);
  return found;
}

/** Fake adapter: keeps members/relationships in arrays and can be forced to fail per name. */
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
    if (this.failOnNames.has(input.name)) throw new Error(`synthetic failure: ${input.name}`);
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

const TREE_ID = 'tree-test';

describe('mapSeedGender', () => {
  it('maps M/F/X/U to the member gender union', () => {
    expect(mapSeedGender('M')).toBe('male');
    expect(mapSeedGender('F')).toBe('female');
    expect(mapSeedGender('X')).toBe('other');
    expect(mapSeedGender('U')).toBe('other');
  });
});

describe('seedBirthDateForGeneration', () => {
  it('generation 1 = 1940-01-01 and each child generation +25 years', () => {
    expect(SEED_BIRTH_YEAR_BASE).toBe(1940);
    expect(SEED_GENERATION_SPAN_YEARS).toBe(25);
    expect(seedBirthDateForGeneration(1)).toBe('1940-01-01');
    expect(seedBirthDateForGeneration(2)).toBe('1965-01-01');
    expect(seedBirthDateForGeneration(3)).toBe('1990-01-01');
    expect(seedBirthDateForGeneration(9)).toBe('2140-01-01');
  });

  it('a nonsensical generation value is accepted as generation 1 (no throw)', () => {
    expect(seedBirthDateForGeneration(0)).toBe('1940-01-01');
    expect(seedBirthDateForGeneration(-4)).toBe('1940-01-01');
    expect(seedBirthDateForGeneration(Number.NaN)).toBe('1940-01-01');
    expect(seedBirthDateForGeneration(2.7)).toBe('1965-01-01');
  });
});

describe('computeSeedGenerations', () => {
  it('keluarga-inti yields generations 1,1,2,3', () => {
    const generations = computeSeedGenerations(tpl('keluarga-inti'));
    expect(['p1', 'p2', 'p3', 'p4'].map((id) => generations.get(id))).toEqual([1, 1, 2, 3]);
  });

  it('tarombo-batak: a child of two lines uses the deepest parent', () => {
    const generations = computeSeedGenerations(tpl('tarombo-batak'));
    expect(generations.get('r1')).toBe(1);
    expect(generations.get('c1')).toBe(2);
    expect(generations.get('c2')).toBe(3);
    expect(generations.get('d1')).toBe(2);
    expect(generations.get('g1')).toBe(4);
  });
});

describe('applySeedTemplate', () => {
  it('keluarga-inti: 4 members, 3 parent edges, 1 spouse edge, generations 1,1,2,3', async () => {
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
    // Sample birth dates are derived from the generation (not the server now()).
    expect(adapter.members.map((m) => m.birthDate)).toEqual([
      '1940-01-01',
      '1940-01-01',
      '1965-01-01',
      '1990-01-01',
    ]);

    const parentEdges = adapter.relationships.filter((r) => r.type === 'parent');
    expect(parentEdges).toHaveLength(3);
    // The parent edge direction is always (parent, child).
    expect(parentEdges.map((r) => `${r.memberId}->${r.relatedId}`)).toEqual([
      'mem-1->mem-3',
      'mem-2->mem-3',
      'mem-3->mem-4',
    ]);

    const spouseEdges = adapter.relationships.filter((r) => r.type === 'spouse');
    expect(spouseEdges).toHaveLength(1);
    expect(spouseEdges[0]).toMatchObject({ memberId: 'mem-1', relatedId: 'mem-2' });
  });

  it('tarombo-batak: 9 members, 7 parent edges, 1 spouse edge', async () => {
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
    // generations: r1=1 c1=2 c2=3 r2=1 d1=2 g1=4 r3=1 e1=2 e2=3
    expect(adapter.members.map((m) => m.generation)).toEqual([1, 2, 3, 1, 2, 4, 1, 2, 3]);
    expect(adapter.members.map((m) => m.birthDate)).toEqual([
      '1940-01-01',
      '1965-01-01',
      '1990-01-01',
      '1940-01-01',
      '1965-01-01',
      '2015-01-01',
      '1940-01-01',
      '1965-01-01',
      '1990-01-01',
    ]);
  });

  it('zupu: 8 members, 7 parent edges, no spouse edge', async () => {
    const adapter = new FakeAdapter();
    const summary = await applySeedTemplate({ adapter, treeId: TREE_ID, template: tpl('zupu') });

    expect(summary.membersCreated).toBe(8);
    expect(summary.failures).toEqual([]);
    expect(adapter.relationships.filter((r) => r.type === 'parent')).toHaveLength(7);
    expect(adapter.relationships.filter((r) => r.type === 'spouse')).toHaveLength(0);
    // Each member gets a sample birth date consistent with its generation.
    for (const member of adapter.members) {
      expect(member.birthDate).toBe(seedBirthDateForGeneration(member.generation));
    }
  });

  it('the seed birth date never falls on today', async () => {
    const adapter = new FakeAdapter();
    await applySeedTemplate({ adapter, treeId: TREE_ID, template: tpl('keluarga-inti') });

    const today = new Date().toISOString().slice(0, 10);
    expect(adapter.members.map((m) => m.birthDate)).not.toContain(today);
    expect(adapter.members.every((m) => m.birthDate.endsWith('-01-01'))).toBe(true);
  });

  it('idempotent: a second run on the same tree creates no new rows', async () => {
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

  it('a single member failure does not stop the rest and is reported', async () => {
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
    // Edges that need p3 are skipped; the p1-p2 spouse edge is still created.
    expect(adapter.relationships).toHaveLength(1);
    expect(adapter.relationships[0]).toMatchObject({
      memberId: 'mem-1',
      relatedId: 'mem-2',
      type: 'spouse',
    });
  });

  it('a createRelationship failure is recorded without throwing', async () => {
    const adapter = new FakeAdapter();
    adapter.createRelationship = async () => {
      throw new Error('relationship rejected');
    };

    const summary = await applySeedTemplate({
      adapter,
      treeId: TREE_ID,
      template: tpl('keluarga-inti'),
    });

    expect(summary.membersCreated).toBe(4);
    expect(summary.relationshipsCreated).toBe(0);
    expect(summary.failures).toHaveLength(4);
    expect(summary.failures[0]).toContain('relationship rejected');
  });
});
