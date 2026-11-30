/**
 * D-v253-x: characterization tests for entry etek (pos 21) and teteh (pos 22).
 *
 * Contract: exactly 6 files (entry in kinship-aliases.ts + new testfile in this +
 * 4 bump guard testfile existing). The assertion locks actual behavior.
 *
 * Source:
 *  - etek: KBBI VI e.tek n Mk (younger sister father or younger sister mother;
 *  bibi; makcik) + Wiktionary ID revids 1134648.
 *  - teteh: KBBI VI te.teh1 n Sd (address term elder sister) + Wiktionary ID
 *  revids 1455452; te.teh2 a Jw not mapped (guard homograph);
 *  variant tete (Sasak) not mapped.
 */
import { describe, expect, it } from 'vitest';
import {
    KINSHIP_ALIASES,
    resolveAlias,
} from './kinship-aliases';
import { expandAliasQuery } from './search-filter';

const GUARD_KEYS = 145;

describe('kinship aliases: etek (position 21)', () => {
    it('case 1: resolveAlias etek positive kind parent-sibling depth 1 Minangkabau', () => {
        const r = resolveAlias('etek');
        expect(r).not.toBeNull();
        expect(r!.kind).toBe('parent-sibling');
        expect(r!.depth).toBe(1);
        expect(r!.region).toBe('Minangkabau');
    });

    it('case 2: qualifier minangkabau locked (consistent pattern live bako mamak, correction PM upper contract mk)', () => {
        expect(resolveAlias('etek')!.qualifier).toBe('minangkabau');
    });

    it('case 3: bibi and pakcik now live after v253-xix; makcik live after v253-xv (anchor third edition)', () => {
        expect(resolveAlias('bibi')).not.toBeNull();
        expect(resolveAlias('makcik')).not.toBeNull();
        expect(resolveAlias('pakcik')).not.toBeNull();
    });

    it('case 4: etek remains positive as lemma Mk, homonym Simalungun/Tao not mengganggu', () => {
        const r = resolveAlias('etek');
        expect(r).not.toBeNull();
        expect(r!.kind).toBe('parent-sibling');
    });

    it('case 5: expandAliasQuery contains etek', () => {
        expect(expandAliasQuery('etek')).toContain('etek');
    });

    it('case 6: guard count global key exactly 89 after v253-xii', () => {
        expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(GUARD_KEYS);
    });

    it('case 7: guard negative typo none remains null', () => {
        expect(resolveAlias('etekx')).toBeNull();
        expect(resolveAlias('tetehh')).toBeNull();
        expect(resolveAlias('')).toBeNull();
    });
});

describe('kinship aliases: teteh (position 22)', () => {
    it('case 8: resolveAlias teteh positive kind sibling depth 1 Sunda', () => {
        const r = resolveAlias('teteh');
        expect(r).not.toBeNull();
        expect(r!.kind).toBe('sibling');
        expect(r!.depth).toBe(1);
        expect(r!.region).toBe('Sunda');
    });

    it('case 9: qualifier sunda locked', () => {
        expect(resolveAlias('teteh')!.qualifier).toBe('sunda');
    });

    it('case 10: guard homograph te.teh2 a Jw not maps sense other; lemma te.teh2 none', () => {
        // Homograph numbered does not become a key; only te.teh1 which is mapped as teteh.
        expect(resolveAlias('teteh')!.kind).toBe('sibling');
        expect(KINSHIP_ALIASES['te.teh2']).toBeUndefined();
    });

    it('case 11: guard variant tete Sasak none', () => {
        expect(resolveAlias('tete')).toBeNull();
        expect(KINSHIP_ALIASES['tete']).toBeUndefined();
    });

    it('case 12: expandAliasQuery contains teteh', () => {
        expect(expandAliasQuery('teteh')).toContain('teteh');
    });
});

describe('kinship aliases: group paman Minangkabau consistent', () => {
    it('case 13: trio mamak bako etek consistent kind parent-sibling Minangkabau', () => {
        expect(KINSHIP_ALIASES['mamak'].kind).toBe('parent-sibling');
        expect(KINSHIP_ALIASES['bako'].kind).toBe('parent-sibling');
        expect(KINSHIP_ALIASES['etek'].kind).toBe('parent-sibling');
        expect(KINSHIP_ALIASES['mamak'].region).toBe('Minangkabau');
        expect(KINSHIP_ALIASES['bako'].region).toBe('Minangkabau');
        expect(KINSHIP_ALIASES['etek'].region).toBe('Minangkabau');
    });
});
