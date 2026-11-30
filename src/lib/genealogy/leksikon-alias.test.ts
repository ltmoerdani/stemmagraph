import { describe, expect, it } from 'vitest';
import { resetLeksikonBank, type LeksikonEntry } from './leksikon-bank';
import { resolveLeksikonAlias } from './leksikon-alias';

const toru: LeksikonEntry = {
  lemma: 'Toru',
  makna: 'Nama sungai besar di pantai barat, ejaan kolonial Toroe.',
  alias: ['Toroe'],
  dictionaryRecorded: false,
  sources: [
    { karya: 'Junghuhn 1847, vol 2', lokasi: 'byte 421102, p. approx. 174', kutipan: 'Aneka varian nama Sungai Toru' },
  ],
};

const batangGadis: LeksikonEntry = {
  lemma: 'Batang Gadis',
  makna: 'Sungai di Mandailing, generic lokal Aek.',
  alias: ['Aek Batanggadis'],
  dictionaryRecorded: false,
  sources: [
    { karya: 'notes 552', lokasi: 'Geonames Aek Batanggadis', kutipan: 'Aek Batanggadis' },
  ],
};

const kaliLumut: LeksikonEntry = {
  lemma: 'Kali Lumut',
  alias: ['Eik Simawangon', 'Loemoet'],
  dictionaryRecorded: false,
  sources: [
    { karya: 'notes 551', lokasi: 'footnote Dolok-Eik, pp. 95-96', kutipan: 'Dolok-Eik' },
  ],
};

function lemmaOf(result: ReturnType<typeof resolveLeksikonAlias>): string | null {
  return result && !('error' in result) ? result.lemma : null;
}

describe('resolveLeksikonAlias', () => {
  it('case 1: exact lemma', () => {
    expect(lemmaOf(resolveLeksikonAlias('Toru', [toru]))).toBe('Toru');
  });

  it('case 2: the pre-1947 spelling Loemoet resolves to the Lumut entry', () => {
    expect(lemmaOf(resolveLeksikonAlias('Loemoet', [kaliLumut]))).toBe('Kali Lumut');
  });

  it('case 3: the colonial spelling Toroe resolves to Toru', () => {
    expect(lemmaOf(resolveLeksikonAlias('Toroe', [toru]))).toBe('Toru');
  });

  it('case 4: Aek Batanggadis (generic attached to the alias) resolves to Batang Gadis', () => {
    expect(lemmaOf(resolveLeksikonAlias('Aek Batanggadis', [batangGadis]))).toBe('Batang Gadis');
  });

  it('case 5: the split generic Aek Batang Gadis resolves the same way', () => {
    expect(lemmaOf(resolveLeksikonAlias('Aek Batang Gadis', [batangGadis]))).toBe('Batang Gadis');
  });

  it('case 6: the two-way alias Eik Simawangon resolves to the anchor entry Kali Lumut', () => {
    expect(lemmaOf(resolveLeksikonAlias('Eik Simawangon', [kaliLumut]))).toBe('Kali Lumut');
  });

  it('case 7: an unknown name is null', () => {
    expect(resolveLeksikonAlias('Sihaporas', [toru])).toBeNull();
  });

  it('case 8: an empty query and a whitespace-only query are null', () => {
    expect(resolveLeksikonAlias('', [toru])).toBeNull();
    expect(resolveLeksikonAlias('   ', [toru])).toBeNull();
  });

  it('case 9: mixed case and edge spaces still hit', () => {
    expect(lemmaOf(resolveLeksikonAlias('  tOROE  ', [toru]))).toBe('Toru');
  });

  it('case 10: two entries matching at the same level return AMBIGUOUS with the candidates', () => {
    const kembar: LeksikonEntry = { ...kaliLumut, lemma: 'Lumut', alias: ['Eik Simawangon'] };
    const hit = resolveLeksikonAlias('Eik Simawangon', [kaliLumut, kembar]);
    expect(hit).not.toBeNull();
    if (hit === null) throw new Error('resolve result must be non-null for the ambiguous case');
    expect('error' in hit && hit.error).toBe('AMBIGUOUS');
    if ('error' in hit) {
      expect(hit.candidates).toHaveLength(2);
    }
  });

  it('case 11: a generic alone without the core name stays null, no wrong resolution', () => {
    expect(resolveLeksikonAlias('Batang', [batangGadis])).toBeNull();
    expect(resolveLeksikonAlias('Aek', [batangGadis])).toBeNull();
  });

  it('case 12: an exact alias wins and is not disturbed by other entries in the bank', () => {
    expect(lemmaOf(resolveLeksikonAlias('Toroe', [toru, kaliLumut]))).toBe('Toru');
  });

  it('case 13: the leksikon bank internals can still be reset without side effects', () => {
    resetLeksikonBank();
    expect(lemmaOf(resolveLeksikonAlias('Toroe', [toru]))).toBe('Toru');
  });
});
