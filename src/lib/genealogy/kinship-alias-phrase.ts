// Contract: kinshipAliasPhrase translates a free kinship phrase (KBBI alias)
// into the standard id or en label. Return null when the phrase is unrecognized.
// Pure function, no react, zustand, prisma, or server dependency.

import { resolveAlias } from './kinship-aliases';
import { kinshipLabel, kinshipLabelWithDepth } from './kinship-labels';

export function kinshipAliasPhrase(phrase: string, lang: 'id' | 'en'): string | null {
  const entry = resolveAlias(phrase);
  if (entry === null) return null;
  if (typeof entry.depth === 'number') {
    return kinshipLabelWithDepth(entry.kind, entry.depth, lang);
  }
  return kinshipLabel(entry.kind, lang);
}
