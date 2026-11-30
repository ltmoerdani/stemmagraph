import { describe, expect, it } from 'vitest';
import {
  SEED_TEMPLATES,
  seedToMemberInputs,
  validateSeedTemplate,
  type SeedTemplate,
} from './seedTemplates';

function tpl(templateId: string): SeedTemplate {
  const t = SEED_TEMPLATES.find((x) => x.templateId === templateId);
  if (!t) throw new Error(`template ${templateId} does not exist`);
  return t;
}

function person(t: SeedTemplate, id: string): SeedTemplate['persons'][number] {
  const p = t.persons.find((x) => x.id === id);
  if (!p) throw new Error(`person ${id} does not exist in ${t.templateId}`);
  return p;
}

function mk(persons: SeedTemplate['persons']): SeedTemplate {
  return {
    templateId: 't-test',
    nama: 'Test Template',
    deskripsi: 'Synthetic template for negative cases.',
    persons,
  };
}

describe('SEED_TEMPLATES', () => {
  it('loads 3 templates with the expected unique templateIds', () => {
    expect(SEED_TEMPLATES).toHaveLength(3);
    const ids = SEED_TEMPLATES.map((t) => t.templateId);
    expect(new Set(ids).size).toBe(3);
    expect(ids).toEqual(['keluarga-inti', 'tarombo-batak', 'zupu']);
  });

  it('all built-in templates are valid: 0 structural problems', () => {
    for (const t of SEED_TEMPLATES) {
      expect(validateSeedTemplate(t), `template ${t.templateId}`).toEqual([]);
    }
  });

  it('keluarga-inti: 4 persons, couple p1-p2, p3 child of p1+p2, p4 grandchild of p3', () => {
    const t = tpl('keluarga-inti');
    expect(t.persons).toHaveLength(4);
    expect(person(t, 'p1').pasangan).toBe('p2');
    expect(person(t, 'p2').pasangan).toBe('p1');
    expect(person(t, 'p3').parentLinks).toEqual(['p1', 'p2']);
    expect(person(t, 'p4').parentLinks).toEqual(['p3']);
  });

  it('tarombo-batak: 3 separate apical roots, a boru branch joins via marriage across lines', () => {
    const t = tpl('tarombo-batak');
    const roots = t.persons.filter((p) => p.parentLinks.length === 0).map((p) => p.id);
    expect(roots).toEqual(['r1', 'r2', 'r3']);
    expect(person(t, 'c2').pasangan).toBe('d1');
    expect(person(t, 'd1').pasangan).toBe('c2');
    expect(person(t, 'd1').parentLinks).toEqual(['r2']);
    expect(person(t, 'g1').parentLinks).toEqual(['c2', 'd1']);
  });

  it('zupu: 1 apical root, two parallel branches from same-generation siblings', () => {
    const t = tpl('zupu');
    const roots = t.persons.filter((p) => p.parentLinks.length === 0);
    expect(roots).toHaveLength(1);
    expect(roots[0]?.id).toBe('z1');
    expect(person(t, 'z1').childLinks).toEqual(['z2', 'z3']);
  });
});

describe('validateSeedTemplate', () => {
  it('a template without persons is considered valid', () => {
    expect(validateSeedTemplate(mk([]))).toEqual([]);
  });

  it('flags duplicate ids', () => {
    const problems = validateSeedTemplate(
      mk([
        { id: 'a', nama: 'A', gender: 'M', parentLinks: [], childLinks: [], pasangan: null },
        { id: 'a', nama: 'A again', gender: 'F', parentLinks: [], childLinks: [], pasangan: null },
      ]),
    );
    expect(problems.some((p) => p.includes('duplicate id'))).toBe(true);
  });

  it('flags an unknown parent reference', () => {
    const problems = validateSeedTemplate(
      mk([
        { id: 'a', nama: 'A', gender: 'M', parentLinks: ['hantu'], childLinks: [], pasangan: null },
      ]),
    );
    expect(problems.some((p) => p.includes('unknown id') && p.includes('hantu'))).toBe(true);
  });

  it('flags a parent self loop', () => {
    const problems = validateSeedTemplate(
      mk([
        { id: 'a', nama: 'A', gender: 'M', parentLinks: ['a'], childLinks: [], pasangan: null },
      ]),
    );
    expect(problems.some((p) => p.includes('self loop'))).toBe(true);
  });

  it('flags parentLinks that are not bidirectional: the child does not record its parent', () => {
    const problems = validateSeedTemplate(
      mk([
        { id: 'parent', nama: 'O', gender: 'M', parentLinks: [], childLinks: ['child'], pasangan: null },
        { id: 'child', nama: 'K', gender: 'U', parentLinks: [], childLinks: [], pasangan: null },
      ]),
    );
    expect(problems.some((p) => p.includes('not bidirectional'))).toBe(true);
  });

  it('flags a spouse that is not bidirectional', () => {
    const problems = validateSeedTemplate(
      mk([
        { id: 'a', nama: 'A', gender: 'M', parentLinks: [], childLinks: [], pasangan: 'b' },
        { id: 'b', nama: 'B', gender: 'F', parentLinks: [], childLinks: [], pasangan: null },
      ]),
    );
    expect(problems.some((p) => p.includes('spouse not bidirectional'))).toBe(true);
  });

  it('flags an unknown spouse and a self spouse', () => {
    const problems = validateSeedTemplate(
      mk([
        { id: 'a', nama: 'A', gender: 'M', parentLinks: [], childLinks: [], pasangan: 'hantu' },
        { id: 'b', nama: 'B', gender: 'F', parentLinks: [], childLinks: [], pasangan: 'b' },
      ]),
    );
    expect(problems.some((p) => p.includes('unknown id'))).toBe(true);
    expect(problems.some((p) => p.includes('self loop'))).toBe(true);
  });
});

describe('seedToMemberInputs', () => {
  it('length and order follow persons', () => {
    const t = tpl('keluarga-inti');
    const out = seedToMemberInputs(t);
    expect(out).toHaveLength(t.persons.length);
    expect(out.map((m) => m.name)).toEqual(t.persons.map((p) => p.nama));
  });

  it('gender mapping M male, F female, X and U other', () => {
    const out = seedToMemberInputs(tpl('keluarga-inti'));
    expect(out.map((m) => m.gender)).toEqual(['male', 'female', 'other', 'other']);
  });
});
