import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin } from 'lucide-react';
import { useFamilyStore } from '../../store/familyStore';
import { getStatsApi } from '../../lib/adapters';
import type { PlaceDistributionPointDto } from '../../lib/adapters/types';

// v399: member distribution map, phase 1 local. Pure equirectangular
// projection inside local SVG: no map dependency, no tiles, no network
// request beyond one aggregate non-PII fetch to the v399 route. Markers
// show the count per 2-degree cell rounded by the server; when no point
// carries coordinates the section renders a short text list fallback
// instead of drawing an empty map.

const MAP_W = 360;
const MAP_H = 180;

/** Equirectangular projection: x = lng + 180, y = 90 - lat (degrees). */
function project(lat: number, lng: number): { x: number; y: number } {
  return { x: lng + 180, y: 90 - lat };
}

export const PlaceDistributionMap: React.FC = () => {
  const { t } = useTranslation();
  const currentFamilyTreeId = useFamilyStore((s) => s.currentFamilyTreeId);
  // Data is carried together with the treeId it came from (v398 loaded key
  // guard pattern): render only when the data is loaded AND still belongs to
  // the active tree, so switching trees never flashes the previous map and no
  // synchronous setState is needed inside the effect body.
  const [data, setData] = useState<{ treeId: string; points: PlaceDistributionPointDto[] } | null>(null);

  // Fetch pattern identical to StatsSidebar: null adapter (mock, supabase),
  // empty treeId, an in-flight fetch, or a failure all mean the section is not
  // rendered; no mock data of any kind.
  useEffect(() => {
    const api = currentFamilyTreeId ? getStatsApi() : null;
    if (!currentFamilyTreeId || !api) return;
    let cancelled = false;
    api
      .getPlaceDistribution(currentFamilyTreeId)
      .then((dto) => {
        if (cancelled) return;
        setData({ treeId: currentFamilyTreeId, points: dto.points });
      })
      .catch(() => {
        if (cancelled) return;
        setData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [currentFamilyTreeId]);

  if (!data || data.treeId !== currentFamilyTreeId) return null;
  const points = data.points;

  // Text list fallback: no place on this tree carries coordinates.
  if (points.length === 0) {
    return (
      <div className="mb-8" data-testid="place-distribution-empty">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">{t('stats.placeDistribution.title')}</h3>
        <div className="flex items-center space-x-2 text-sm text-gray-600">
          <MapPin className="w-4 h-4 text-gray-400" />
          <span>{t('stats.placeDistribution.empty')}</span>
        </div>
      </div>
    );
  }

  const maxCount = Math.max(...points.map((p) => p.count));
  const radius = (count: number): number => 3 + (count / maxCount) * 7;

  return (
    <div className="mb-8" data-testid="place-distribution-map">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">{t('stats.placeDistribution.title')}</h3>
      <svg
        role="img"
        aria-label={t('stats.placeDistribution.title')}
        viewBox={`0 0 ${MAP_W} ${MAP_H}`}
        className="w-full h-auto border border-gray-200 rounded bg-gray-50"
        data-testid="place-distribution-svg"
      >
        {/* Equator and meridian lines as an equirectangular grid reference */}
        <line x1={0} y1={MAP_H / 2} x2={MAP_W} y2={MAP_H / 2} stroke="#e5e7eb" strokeWidth={0.5} />
        <line x1={MAP_W / 2} y1={0} x2={MAP_W / 2} y2={MAP_H} stroke="#e5e7eb" strokeWidth={0.5} />
        <rect x={0} y={0} width={MAP_W} height={MAP_H} fill="none" stroke="#d1d5db" strokeWidth={0.5} />
        {points.map((p) => {
          const { x, y } = project(p.lat, p.lng);
          return (
            <circle
              key={`${p.lat},${p.lng}`}
              cx={x}
              cy={y}
              r={radius(p.count)}
              fill="#2563eb"
              fillOpacity={0.55}
              stroke="#1d4ed8"
              strokeWidth={0.5}
            >
              <title>{t('stats.placeDistribution.markerTitle', { count: p.count })}</title>
            </circle>
          );
        })}
      </svg>
      <div className="mt-2 text-xs text-gray-500">{t('stats.placeDistribution.legend')}</div>
    </div>
  );
};
