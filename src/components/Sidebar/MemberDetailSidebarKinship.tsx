import { useTranslation } from 'react-i18next';
import { useKinshipGraph } from '../../hooks/useKinshipGraph';
import { listRelationships } from '../../lib/genealogy/kinship-calc';
import { kinshipPhrase } from '../../lib/genealogy/kinship-phrase';
import { aliasDisplay } from '../../lib/genealogy/kinship-alias-note';
import { inlawDisplayForPhrase } from '../../lib/genealogy/kinship-inlaw-display';

const MAX_ITEMS = 8;

/**
 * Locale-fixed translator resolved from the locale JSON. i18n stubs that
 * expose only `language` (some test harnesses) fall back to the raw keys.
 */
function fixedTranslate(i18n: unknown, locale: string): (key: string) => string {
  const getFixedT = (i18n as { getFixedT?: (lng: string, ns: string) => unknown } | undefined)
    ?.getFixedT;
  const fixed = typeof getFixedT === 'function' ? getFixedT.call(i18n, locale, 'common') : undefined;
  return typeof fixed === 'function' ? (fixed as (key: string) => string) : (key: string) => key;
}

/**
 * Compact kinship sidebar for the member detail view: list of kinship phrases
 * from the pure graph via the useKinshipGraph hook, with no server/prisma/API
 * import.
 *
 * Pure UI: only reads the graph + selectedMember from the hook and the locale
 * from i18n (same pattern as KinshipPanel). At most MAX_ITEMS relations are
 * shown; kind 'unrelated' is hidden; when empty, a single empty-state line is
 * rendered.
 *
 * v179-i: phrases recognised by aliasDisplay are displayed as the standard
 * label plus one alias note span (note, then region, then register). Phrases
 * that are not recognised are displayed as-is with no extra span.
 */
export function MemberDetailSidebarKinship() {
  const { graph, selectedMember } = useKinshipGraph();
  const { i18n } = useTranslation();
  const locale: 'id' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'id';
  const t = fixedTranslate(i18n, locale);

  if (!selectedMember) return null;

  const related = listRelationships(graph, selectedMember.id)
    .filter((rel) => rel.kind !== 'unrelated')
    .slice(0, MAX_ITEMS);

  return (
    <ul aria-label="member-kinship">
      {related.length === 0 ? (
        <li>{t('kinship.noOther')}</li>
      ) : (
        related.map((rel, idx) => {
          const frasa = kinshipPhrase(rel, locale);
          const alias = aliasDisplay(frasa, locale);
          if (alias === null) {
            const inlaw = inlawDisplayForPhrase(frasa, locale);
            if (inlaw !== null) {
              return (
                <li key={`${rel.kind}-${rel.depth}-${idx}`}>
                  {inlaw.label}
                  {inlaw.note !== null && (
                    <span data-testid="member-kinship-inlaw-note">{inlaw.note}</span>
                  )}
                </li>
              );
            }
            return <li key={`${rel.kind}-${rel.depth}-${idx}`}>{frasa}</li>;
          }
          const teksCatatan = alias.note ?? alias.region ?? alias.register;
          return (
            <li key={`${rel.kind}-${rel.depth}-${idx}`}>
              {alias.label}
              {teksCatatan !== null && (
                <span data-testid="member-kinship-alias-note">{teksCatatan}</span>
              )}
            </li>
          );
        })
      )}
    </ul>
  );
}
