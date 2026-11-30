import React from 'react';
import { useTranslation } from 'react-i18next';
import type { KinshipGraph } from '../../lib/genealogy/kinship';
import { listRelationships } from '../../lib/genealogy/kinship-calc';
import { kinshipLabelWithDepth } from '../../lib/genealogy/kinship-labels';
import { kinshipPhrase } from '../../lib/genealogy/kinship-phrase';
import { aliasDisplay } from '../../lib/genealogy/kinship-alias-note';
import { inlawDisplayForPhrase } from '../../lib/genealogy/kinship-inlaw-display';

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

interface KinshipPanelProps {
  graph: KinshipGraph;
  fromId: string;
  getPersonName?: (id: string) => string;
}

/**
 * Panel listing the kinship relations of one person inside a pure graph.
 * It only reads listRelationships and i18n labels; no store, no API, no
 * imports from the server side.
 *
 * v180-ii: phrases recognised by aliasDisplay render as the standard label
 * plus one alias note span (note, then region, then register). When the alias
 * is empty, inlawDisplayForPhrase is checked: in-law label plus an in-law
 * note span. Everything else stays a plain phrase as-is. The three-layer
 * priority pattern is identical to MemberDetailSidebarKinship.
 */
export const KinshipPanel: React.FC<KinshipPanelProps> = ({
  graph,
  fromId,
  getPersonName,
}) => {
  const { i18n } = useTranslation();
  const locale: 'id' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'id';
  const t = fixedTranslate(i18n, locale);

  const related = listRelationships(graph, fromId).filter(
    (rel) => rel.kind !== 'unrelated',
  );

  if (related.length === 0) {
    return (
      <ul aria-label="kinship">
        <li>{t('kinship.noOther')}</li>
      </ul>
    );
  }

  return (
    <ul aria-label="kinship">
      {related.map((rel) => {
        const name = getPersonName ? getPersonName(rel.personId) : undefined;
        const frasa = kinshipPhrase(rel, locale);
        const alias = aliasDisplay(frasa, locale);
        if (alias === null) {
          const inlaw = inlawDisplayForPhrase(frasa, locale);
          if (inlaw !== null) {
            return (
              <li key={rel.personId}>
                <span>{name ?? rel.personId}</span>
                <span>{kinshipLabelWithDepth(rel.kind, rel.depth, locale)}</span>
                <span>{inlaw.label}</span>
                {inlaw.note !== null && (
                  <span data-testid="kinship-inlaw-note">{inlaw.note}</span>
                )}
              </li>
            );
          }
          return (
            <li key={rel.personId}>
              <span>{name ?? rel.personId}</span>
              <span>{kinshipLabelWithDepth(rel.kind, rel.depth, locale)}</span>
              <span data-testid="kinship-phrase">({frasa})</span>
            </li>
          );
        }
        const teksCatatan = alias.note ?? alias.region ?? alias.register;
        return (
          <li key={rel.personId}>
            <span>{name ?? rel.personId}</span>
            <span>{kinshipLabelWithDepth(rel.kind, rel.depth, locale)}</span>
            <span>{alias.label}</span>
            {teksCatatan !== null && (
              <span data-testid="kinship-alias-note">{teksCatatan}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
};
