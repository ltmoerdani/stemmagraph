import { describe, expect, it } from 'vitest';
import { kinshipAliasPhrase } from './kinship-alias-phrase';
import { kinshipLabel } from './kinship-labels';

describe('kinshipAliasPhrase', () => {
  it('anak: id', () => {
    expect(kinshipAliasPhrase('anak', 'id')).toBe('anak');
  });

  it('anak: en', () => {
    expect(kinshipAliasPhrase('anak', 'en')).toBe('child');
  });

  it('sepupu: id', () => {
    expect(kinshipAliasPhrase('sepupu', 'id')).toBe('sepupu');
  });

  it('sepupu: en', () => {
    expect(kinshipAliasPhrase('sepupu', 'en')).toBe('cousin');
  });

  it('keponakan: id', () => {
    expect(kinshipAliasPhrase('keponakan', 'id')).toBe('keponakan');
  });

  it('keponakan: en', () => {
    expect(kinshipAliasPhrase('keponakan', 'en')).toBe('nephew or niece');
  });

  it('nenek moyang: id', () => {
    expect(kinshipAliasPhrase('nenek moyang', 'id')).toBe('nenek moyang');
  });

  it('nenek moyang: en', () => {
    expect(kinshipAliasPhrase('nenek moyang', 'en')).toBe('ancestor');
  });

  it('unicode middle dot moyang is normalized', () => {
    expect(kinshipAliasPhrase('mo\u00B7yang', 'id')).toBe('nenek moyang');
  });

  it('double space and capitalization', () => {
    expect(kinshipAliasPhrase('  Nenek   MOYANG ', 'id')).toBe('nenek moyang');
  });

  it('unrecognized phrase return null', () => {
    expect(kinshipAliasPhrase('tetangga sebelah', 'id')).toBeNull();
  });

  it('empty string return null', () => {
    expect(kinshipAliasPhrase('', 'id')).toBeNull();
  });

  it('cicit with depth 3 uses the path kinshipLabelWithDepth', () => {
    expect(kinshipAliasPhrase('cicit', 'id')).toBe('keturunan (3 generasi)');
    expect(kinshipAliasPhrase('cicit', 'en')).toBe('descendant (3 generations)');
  });

  it('consistent with kinshipLabel for cucu', () => {
    expect(kinshipAliasPhrase('cucu', 'id')).toBe(kinshipLabel('grandchild', 'id'));
    expect(kinshipAliasPhrase('cucu', 'en')).toBe(kinshipLabel('grandchild', 'en'));
  });
});
