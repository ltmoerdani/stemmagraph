import { describe, expect, it } from 'vitest';
import type { KinshipKind, RelationshipResult } from './kinship-calc';
import { KINSHIP_LABELS, kinshipLabel } from './kinship-labels';
import { kinshipPhrase } from './kinship-phrase';

const OLD_KINDS: KinshipKind[] = [
  'self',
  'partner',
  'parent',
  'child',
  'sibling',
  'grandparent',
  'grandchild',
  'parent-sibling',
  'sibling-child',
  'cousin',
  'ancestor',
  'descendant',
  'unrelated',
];

const FALLBACK_ID = 'hubungan tidak dikenal';
const FALLBACK_EN = 'unknown relationship';

describe('kinship kind property', () => {
  it('t1: property is registered in KINSHIP_LABELS', () => {
    expect(Object.keys(KINSHIP_LABELS)).toContain('property');
    expect(Object.keys(KINSHIP_LABELS)).toContain('pernikahan');
  });

  it('t2: the kind count is now 15 (the 13 old kinds plus property and pernikahan)', () => {
    expect(Object.keys(KINSHIP_LABELS)).toHaveLength(15);
    expect(OLD_KINDS).toHaveLength(13);
    for (const kind of OLD_KINDS) {
      expect(Object.keys(KINSHIP_LABELS)).toContain(kind);
    }
  });

  it('t3: KINSHIP_LABELS.property id and en exactly', () => {
    expect(KINSHIP_LABELS.property.id).toBe('harta mas kawin');
    expect(KINSHIP_LABELS.property.en).toBe('bridewealth property');
  });

  it('t4: kinshipLabel property returns id and en', () => {
    expect(kinshipLabel('property', 'id')).toBe('harta mas kawin');
    expect(kinshipLabel('property', 'en')).toBe('bridewealth property');
  });

  it('t5: kinshipPhrase property id contains harta mas kawin', () => {
    expect(kinshipPhrase({ kind: 'property' }, 'id')).toContain('harta mas kawin');
  });

  it('t6: kinshipPhrase property en contains bridewealth property', () => {
    expect(kinshipPhrase({ kind: 'property' }, 'en')).toContain('bridewealth property');
  });

  it('t7: the property phrase does not depend on depth', () => {
    const base = {
      id: kinshipPhrase({ kind: 'property' }, 'id'),
      en: kinshipPhrase({ kind: 'property' }, 'en'),
    };
    for (const depth of [0, 1, 2, 5, 99]) {
      expect(kinshipPhrase({ kind: 'property', depth }, 'id')).toBe(base.id);
      expect(kinshipPhrase({ kind: 'property', depth }, 'en')).toBe(base.en);
    }
  });

  it('t8: the property phrase does not fall back', () => {
    expect(kinshipPhrase({ kind: 'property', depth: 1 }, 'id')).not.toBe(FALLBACK_ID);
    expect(kinshipPhrase({ kind: 'property', depth: 1 }, 'en')).not.toBe(FALLBACK_EN);
  });

  it('t9: regression, the 13 old kinds have non-empty id and en labels', () => {
    for (const kind of OLD_KINDS) {
      expect(kinshipLabel(kind, 'id').length).toBeGreaterThan(0);
      expect(kinshipLabel(kind, 'en').length).toBeGreaterThan(0);
    }
  });

  it('t10: regression, the 13 old kinds have non-fallback phrases in both languages', () => {
    for (const kind of OLD_KINDS) {
      const result: RelationshipResult = { kind, depth: 2 };
      const id = kinshipPhrase(result, 'id');
      const en = kinshipPhrase(result, 'en');
      expect(id.length).toBeGreaterThan(0);
      expect(en.length).toBeGreaterThan(0);
      expect(id).not.toBe(FALLBACK_ID);
      expect(en).not.toBe(FALLBACK_EN);
    }
  });

  it('t11: explicit examples of the old labels stay unchanged', () => {
    expect(kinshipLabel('self', 'id')).toBe('anda');
    expect(kinshipLabel('partner', 'en')).toBe('spouse');
    expect(kinshipLabel('parent', 'id')).toBe('orang tua');
  });

  it('t12: the property label does not clash with the old kind labels', () => {
    const ids = OLD_KINDS.map((k) => KINSHIP_LABELS[k].id);
    const ens = OLD_KINDS.map((k) => KINSHIP_LABELS[k].en);
    expect(ids).not.toContain(KINSHIP_LABELS.property.id);
    expect(ens).not.toContain(KINSHIP_LABELS.property.en);
  });

  it('t13: a foreign kind falls back to the id and en fallback', () => {
    const alien = { kind: 'bukan-kind' } as unknown as RelationshipResult;
    expect(kinshipPhrase(alien, 'id')).toBe(FALLBACK_ID);
    expect(kinshipPhrase(alien, 'en')).toBe(FALLBACK_EN);
  });

  it('t14: a foreign kind resembling property is not treated as property', () => {
    const alien = { kind: 'Property' } as unknown as RelationshipResult;
    expect(kinshipPhrase(alien, 'id')).toBe(FALLBACK_ID);
    expect(kinshipPhrase(alien, 'en')).toBe(FALLBACK_EN);
  });
});
