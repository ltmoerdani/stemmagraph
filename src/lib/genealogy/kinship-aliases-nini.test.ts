import { describe, expect, it } from 'vitest';
import {
  KINSHIP_ALIASES_REGIONAL,
  resolveAlias,
} from './kinship-aliases';

describe('v191-i alias regional Karo: nini (address term nenek)', () => {
  it('nini = grandparent in region Karo', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo.nini;
    expect(e).toBeDefined();
    expect(e.kind).toBe('grandparent');
    expect(e.region).toBe('Karo');
  });

  it('nini ribu = grandparent in region Karo (submarga Perangin-angin)', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo['nini ribu'];
    expect(e).toBeDefined();
    expect(e.kind).toBe('grandparent');
  });

  it('nini bulang = grandparent in region Karo (Perangin-angin / Karo pinggil)', () => {
    const e = KINSHIP_ALIASES_REGIONAL.Karo['nini bulang'];
    expect(e).toBeDefined();
    expect(e.kind).toBe('grandparent');
  });

  it('structure entry exactly 4 field: kind depth region note', () => {
    for (const key of ['nini', 'nini ribu', 'nini bulang']) {
      const e = KINSHIP_ALIASES_REGIONAL.Karo[key];
      expect(Object.keys(e).sort()).toEqual(['depth', 'kind', 'note', 'region']);
      expect(e.depth).toBe(1);
      expect(typeof e.note).toBe('string');
      expect(e.note?.length).toBeGreaterThan(0);
    }
  });

  it('resolveAlias resolves nini to grandparent with region Karo', () => {
    const r = resolveAlias('nini', 'Karo');
    expect(r).not.toBeNull();
    expect(r?.kind).toBe('grandparent');
  });

  it('resolveAlias resolves nini ribu with region Karo', () => { 
    const r = resolveAlias('nini ribu', 'Karo');
    expect(r).not.toBeNull();
    expect(r?.kind).toBe('grandparent');
  });

  it('resolveAlias resolves nini bulang with region Karo', () => {
    const r = resolveAlias('nini bulang', 'Karo');
    expect(r).not.toBeNull();
    expect(r?.kind).toBe('grandparent');
  });

  it('without a region: nini still resolves to the entry main map multi-region (not entry Karo)', () => {
    const r = resolveAlias('nini');
    expect(r).not.toBeNull();
    expect(r?.kind).toBe('grandparent');
    expect(r?.note).not.toContain('EMPAT jangkar');
  });

  it('negative: without a region, nini ribu none', () => {
    const r = resolveAlias('nini ribu');
    expect(r).toBeNull();
  });

  it('negative: without a region, nini bulang none', () => {
    const r = resolveAlias('nini bulang');
    expect(r).toBeNull();
  });

  it('negative: nini tudung does not become entry (asimetri: tudung no sense kakek)', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['nini tudung']).toBeUndefined();
    expect(resolveAlias('nini tudung', 'Karo')).toBeNull();
  });

  it('puang kalimbubu becomes separate key since v226-i (balik decision v222-i), resolve full depth 2', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo['puang kalimbubu']).toBeDefined();
    expect(resolveAlias('puang kalimbubu', 'Karo')).not.toBeNull();
    expect(resolveAlias('puang kalimbubu', 'Karo')?.depth).toBe(2);
  });

  it('guard homonym topi remains absent in the block Karo', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Karo.topi).toBeUndefined();
  });

  it('old entry block Karo remains intact (kaka impal kempu bibi)', () => { 
    expect(KINSHIP_ALIASES_REGIONAL.Karo.kaka).toBeDefined();
    expect(KINSHIP_ALIASES_REGIONAL.Karo.impal).toBeDefined();
    expect(KINSHIP_ALIASES_REGIONAL.Karo.kempu).toBeDefined();
    expect(KINSHIP_ALIASES_REGIONAL.Karo.bibi).toBeDefined();
  });
});
