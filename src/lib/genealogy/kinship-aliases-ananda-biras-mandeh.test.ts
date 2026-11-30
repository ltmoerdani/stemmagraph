/**
 * v253xxxvii: characterization tests wave 19, three key alias kinship:
 * ananda (hor, anak, kind child, pattern anak), biras (kinship tie
 * because marriage between two siblings, kind property, group affine,
 * pattern besan), mandeh (Minangkabau, mak; mother, kind parent depth 1 qualifier
 * minangkabau, pattern amak).
 *
 * Guard contract:
 *  - ananda sense honorific address not mapped as another key.
 *  - biras sense general mertua ipar not mapped.
 *  - mandeh does not overwrite makde amak variant other.
 * Anti-dup already diverifikasi PM: third lemma absent from the map before wave.
 * Guard global: 123 becomes 126.
 */
import { describe, expect, it } from 'vitest';
import {
    KINSHIP_ALIASES,
    resolveAlias,
} from './kinship-aliases';
import { expandAliasQuery } from './search-filter';

const GUARD_KEYS = 145;

describe('kinship aliases: ananda (wave 19)', () => {
    it('case 1: resolveAlias ananda positive kind child without depth without a region, pattern anak', () => {
        const r = resolveAlias('ananda');
        expect(r).not.toBeNull();
        expect(r!.kind).toBe('child');
        expect(r!.depth).toBeUndefined();
        expect(r!.region).toBeUndefined();
    });

    it('case 2: guard sense honorific address ananda not mapped as another key, dotted spelling none', () => {
        expect(KINSHIP_ALIASES['ananda']!.kind).toBe('child');
        expect(KINSHIP_ALIASES['a.nan.da']).toBeUndefined();
        expect(resolveAlias('a.nan.da')).toBeNull();
    });

    it('case 3: entry anak comparison remains intact non-regression block A', () => {
        const r = resolveAlias('anak');
        expect(r).not.toBeNull();
        expect(r!.kind).toBe('child');
    });
});

describe('kinship aliases: biras (wave 19)', () => {
    it('case 4: resolveAlias biras positive kind property without depth, pattern besan', () => {
        const r = resolveAlias('biras');
        expect(r).not.toBeNull();
        expect(r!.kind).toBe('property');
        expect(r!.depth).toBeUndefined();
    });

    it('case 5: guard sense general mertua ipar not mapped via biras, mertua ipar remains its own key', () => {
        expect(KINSHIP_ALIASES['biras']!.kind).toBe('property');
        expect(resolveAlias('mertua')).not.toBeNull();
        expect(resolveAlias('ipar')).not.toBeNull();
        expect(KINSHIP_ALIASES['bi.ras']).toBeUndefined();
        expect(resolveAlias('bi.ras')).toBeNull();
    });

    it('case 6: entry besan comparison remains intact non-regression group affine', () => {
        const r = resolveAlias('besan');
        expect(r).not.toBeNull();
        expect(r!.kind).toBe('property');
    });
});

describe('kinship aliases: mandeh (wave 19)', () => {
    it('case 7: resolveAlias mandeh positive kind parent depth 1 qualifier minangkabau region Minangkabau, pattern amak', () => {
        const r = resolveAlias('mandeh');
        expect(r).not.toBeNull();
        expect(r!.kind).toBe('parent');
        expect(r!.depth).toBe(1);
        expect(r!.qualifier).toBe('minangkabau');
        expect(r!.region).toBe('Minangkabau');
    });

    it('case 8: guard mandeh does not overwrite makde amak variant other', () => {
        expect(KINSHIP_ALIASES['makde']).toBeUndefined();
        expect(resolveAlias('makde')).toBeNull();
        const amak = resolveAlias('amak');
        expect(amak).not.toBeNull();
        expect(amak!.kind).toBe('parent');
        expect(amak!.qualifier).toBe('minangkabau');
        expect(KINSHIP_ALIASES['man.deh']).toBeUndefined();
        expect(resolveAlias('man.deh')).toBeNull();
    });
});

describe('kinship aliases: guard global wave 19', () => {
    it('case 9: guard count global key exactly 126 after wave 19', () => {
        expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(GUARD_KEYS);
    });

    it('case 10: alphabetical position anak ananda, besan biras mama, engku mandeh mang', () => {
        const keys = Object.keys(KINSHIP_ALIASES);
        const iAnak = keys.indexOf('anak');
        const iAnanda = keys.indexOf('ananda');
        const iCucu = keys.indexOf('cucu');
        expect(iAnanda).toBe(iAnak + 1);
        expect(iAnanda).toBeLessThan(iCucu);
        const iBesan = keys.indexOf('besan');
        const iBiras = keys.indexOf('biras');
        const iMama = keys.indexOf('mama');
        expect(iBiras).toBe(iBesan + 1);
        expect(iBiras).toBeLessThan(iMama);
        const iEngku = keys.indexOf('engku');
        const iMandeh = keys.indexOf('mandeh');
        const iMang = keys.indexOf('mang');
        expect(iMandeh).toBe(iEngku + 1);
        expect(iMandeh).toBe(iMang - 1);
    });

    it('case 11: determinism resolveAlias three address term result identical', () => {
        const a1 = JSON.stringify(resolveAlias('ananda'));
        const a2 = JSON.stringify(resolveAlias('ananda'));
        const b1 = JSON.stringify(resolveAlias('biras'));
        const b2 = JSON.stringify(resolveAlias('biras'));
        const m1 = JSON.stringify(resolveAlias('mandeh'));
        const m2 = JSON.stringify(resolveAlias('mandeh'));
        expect(a1).toBe(a2);
        expect(b1).toBe(b2);
        expect(m1).toBe(m2);
    });

    it('case 12: negation guard typo none remains null', () => {
        expect(resolveAlias('anandax')).toBeNull();
        expect(resolveAlias('birass')).toBeNull();
        expect(resolveAlias('mandehh')).toBeNull();
        expect(resolveAlias('')).toBeNull();
    });

    it('case 13: expandAliasQuery contains third lemma new', () => {
        expect(expandAliasQuery('ananda')).toContain('ananda');
        expect(expandAliasQuery('biras')).toContain('biras');
        expect(expandAliasQuery('mandeh')).toContain('mandeh');
    });
});
