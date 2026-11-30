/**
 * Stemmagraph onboarding seed templates (GOAL v154 phase i).
 *
 * Pure contract: no DB, no env, no network. This module only provides
 * sample genealogy data and a structural validator for the onboarding flow.
 * In line with the v154 design summary draft (PURE onboarding seed template).
 *
 * Cultural sensitivity: the tarombo (Batak) and zupu (Chinese) variants are
 * generic placeholder structures without real names, following evidence v152b:
 * - Ideguru 2024, DOI 10.51169/ideguru.v10i1.1617
 * - Vergouwen 1964, Springer, DOI 10.1007/978-94-015-1035-6_2
 */

export interface SeedPerson {
  id: string;
  nama: string;
  gender: 'M' | 'F' | 'X' | 'U';
  parentLinks: string[];
  childLinks: string[];
  pasangan: string | null;
}

export interface SeedTemplate {
  templateId: string;
  nama: string;
  deskripsi: string;
  persons: SeedPerson[];
}

/** (a) Nuclear family: 4 persons, 3 generations. */
const KELUARGA_INTI: SeedTemplate = {
  templateId: 'keluarga-inti',
  nama: 'Nuclear Family',
  deskripsi: 'A small 3-generation family example: two parents, one child, one grandchild.',
  persons: [
    { id: 'p1', nama: 'Person A', gender: 'M', parentLinks: [], childLinks: ['p3'], pasangan: 'p2' },
    { id: 'p2', nama: 'Person B', gender: 'F', parentLinks: [], childLinks: ['p3'], pasangan: 'p1' },
    { id: 'p3', nama: 'Person C', gender: 'X', parentLinks: ['p1', 'p2'], childLinks: ['p4'], pasangan: null },
    { id: 'p4', nama: 'Person D', gender: 'U', parentLinks: ['p3'], childLinks: [], pasangan: null },
  ],
};

/** (b) Batak tarombo: 3 separate apical ancestral roots, one boru branch joins via a spouse. */
const TAROMBO_BATAK: SeedTemplate = {
  templateId: 'tarombo-batak',
  nama: 'Tarombo (Batak)',
  deskripsi: 'Three separate apical ancestral lines; one boru branch joins through marriage between lines.',
  persons: [
    // Root 1: two descendant generations down to the branch that marries a boru from root 2.
    { id: 'r1', nama: 'Ancestor 1', gender: 'M', parentLinks: [], childLinks: ['c1'], pasangan: null },
    { id: 'c1', nama: 'Descendant 1', gender: 'M', parentLinks: ['r1'], childLinks: ['c2'], pasangan: null },
    { id: 'c2', nama: 'Descendant 2', gender: 'M', parentLinks: ['c1'], childLinks: ['g1'], pasangan: 'd1' },
    // Root 2: separate ancestor; her daughter (boru) joins root 1's line as a spouse.
    { id: 'r2', nama: 'Ancestor 2', gender: 'M', parentLinks: [], childLinks: ['d1'], pasangan: null },
    { id: 'd1', nama: 'Descendant 3', gender: 'F', parentLinks: ['r2'], childLinks: ['g1'], pasangan: 'c2' },
    // Child of the marriage between the two roots.
    { id: 'g1', nama: 'Descendant 4', gender: 'U', parentLinks: ['c2', 'd1'], childLinks: [], pasangan: null },
    // Root 3: a third, independent ancestral line.
    { id: 'r3', nama: 'Ancestor 3', gender: 'M', parentLinks: [], childLinks: ['e1'], pasangan: null },
    { id: 'e1', nama: 'Descendant 5', gender: 'F', parentLinks: ['r3'], childLinks: ['e2'], pasangan: null },
    { id: 'e2', nama: 'Descendant 6', gender: 'X', parentLinks: ['e1'], childLinks: [], pasangan: null },
  ],
};

/** (c) Zupu: 1 ancestral root, parallel branches per generation through same-generation siblings. */
const ZUPU: SeedTemplate = {
  templateId: 'zupu',
  nama: 'Zupu (Clan Genealogy)',
  deskripsi: 'A single apical ancestor; each same-generation sibling opens a parallel branch that descends on its own.',
  persons: [
    { id: 'z1', nama: 'Ancestor 1', gender: 'M', parentLinks: [], childLinks: ['z2', 'z3'], pasangan: null },
    // Branch A and B: same-generation siblings, each carrying on its own descendants.
    { id: 'z2', nama: 'Descendant 1', gender: 'M', parentLinks: ['z1'], childLinks: ['z4', 'z5'], pasangan: null },
    { id: 'z3', nama: 'Descendant 2', gender: 'M', parentLinks: ['z1'], childLinks: ['z6', 'z7'], pasangan: null },
    { id: 'z4', nama: 'Descendant 3', gender: 'F', parentLinks: ['z2'], childLinks: [], pasangan: null },
    { id: 'z5', nama: 'Descendant 4', gender: 'M', parentLinks: ['z2'], childLinks: ['z8'], pasangan: null },
    { id: 'z6', nama: 'Descendant 5', gender: 'X', parentLinks: ['z3'], childLinks: [], pasangan: null },
    { id: 'z7', nama: 'Descendant 6', gender: 'U', parentLinks: ['z3'], childLinks: [], pasangan: null },
    { id: 'z8', nama: 'Descendant 7', gender: 'U', parentLinks: ['z5'], childLinks: [], pasangan: null },
  ],
};

export const SEED_TEMPLATES: SeedTemplate[] = [KELUARGA_INTI, TAROMBO_BATAK, ZUPU];

/**
 * Structural validation of a single template. Returns a list of short
 * problems; a valid template is marked by an empty array.
 */
export function validateSeedTemplate(t: SeedTemplate): string[] {
  const problems: string[] = [];
  const byId = new Map<string, SeedPerson>();

  for (const p of t.persons) {
    if (byId.has(p.id)) {
      problems.push(`duplicate id: ${p.id}`);
    }
    byId.set(p.id, p);
  }

  const refExists = (from: SeedPerson, field: 'parentLinks' | 'childLinks', target: string): boolean => {
    if (!byId.has(target)) {
      problems.push(`${field} of ${from.id} points to unknown id: ${target}`);
      return false;
    }
    return true;
  };

  for (const p of t.persons) {
    if (p.parentLinks.includes(p.id) || p.childLinks.includes(p.id)) {
      problems.push(`self loop: ${p.id}`);
    }
    for (const pid of p.parentLinks) {
      if (!refExists(p, 'parentLinks', pid)) continue;
      const parent = byId.get(pid) as SeedPerson;
      if (!parent.childLinks.includes(p.id)) {
        problems.push(`parentLinks not bidirectional: ${p.id} -> ${pid}`);
      }
    }
    for (const cid of p.childLinks) {
      if (!refExists(p, 'childLinks', cid)) continue;
      const child = byId.get(cid) as SeedPerson;
      if (!child.parentLinks.includes(p.id)) {
        problems.push(`childLinks not bidirectional: ${p.id} -> ${cid}`);
      }
    }
    if (p.pasangan !== null) {
      if (p.pasangan === p.id) {
        problems.push(`self loop: ${p.id} (spouse)`);
      } else if (!byId.has(p.pasangan)) {
        problems.push(`spouse of ${p.id} points to unknown id: ${p.pasangan}`);
      } else {
        const spouse = byId.get(p.pasangan) as SeedPerson;
        if (spouse.pasangan !== p.id) {
          problems.push(`spouse not bidirectional: ${p.id} <-> ${p.pasangan}`);
        }
      }
    }
  }

  return problems;
}

/** Convert a seed to app member input; order follows persons. */
export function seedToMemberInputs(
  t: SeedTemplate,
): Array<{ name: string; gender: 'male' | 'female' | 'other' }> {
  return t.persons.map((p) => ({
    name: p.nama,
    gender: p.gender === 'M' ? 'male' : p.gender === 'F' ? 'female' : 'other',
  }));
}
