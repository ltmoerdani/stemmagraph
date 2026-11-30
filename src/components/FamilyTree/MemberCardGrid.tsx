import React, { useState, useMemo } from 'react';
import { GridMemberCard } from './GridMemberCard';
import { RedactedMemberCard } from './RedactedMemberCard';
import { isNameOnlyMember } from '../../types/redacted';
import type { FamilyMember } from '../../types/family';
import { useFamilyStore } from '../../store/familyStore';
import { useTranslation } from 'react-i18next';
import { ChevronDown, SortAsc, Filter } from 'lucide-react';
import {
  filterAndSort,
  matchesMargaTolerant,
  type SearchMember,
  type SearchSortBy,
} from '../../lib/genealogy/search-filter';
import { searchMembersWithLeksikon } from '../../lib/genealogy/leksikon-search-bridge';
import { aliasDisplay } from '../../lib/genealogy/kinship-alias-note';

type SortOption = 'name' | 'age' | 'location' | 'generation';
type SortDirection = 'asc' | 'desc';

export const MemberCardGrid: React.FC = () => {
  const { members, viewMode, searchQuery, selectedMember, setSelectedMember } = useFamilyStore();
  const { i18n, t } = useTranslation(['canvas', 'common']);
  const locale: 'id' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'id';
  const [sortBy, setSortBy] = useState<SortOption>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [showSortMenu, setShowSortMenu] = useState(false);

  // Alias note for search results (v179-ii): extra info above the
  // standard label when the query is recognized as an aliasDisplay. Homonym guard: null when
  // not recognized, leaving the result card unchanged.
  const searchAlias = useMemo(
    () => aliasDisplay(searchQuery ?? '', locale),
    [searchQuery, locale],
  );
  const searchAliasNote = searchAlias
    ? searchAlias.note ?? searchAlias.region ?? searchAlias.register
    : null;

  // Filter, search, and sort via the phase i engine (search-filter.ts).
  const filteredMembers = useMemo(() => {
    // Adapter: FamilyMember is compatible with SearchMember for this canvas's
    // needs (the engine only reads gender when the gender option is used).
    const searchMembers = members as unknown as SearchMember[];

    // Lexicon-aware search (v249-i): the original query candidate plus lemma and
    // lexicon-bank aliases when the query resolves to one entry, deduped by id.
    const searched = searchMembersWithLeksikon(searchMembers, searchQuery);

    // Mapping of the component sortBy to the engine sortBy.
    const engineSortBy: SearchSortBy =
      sortBy === 'age'
        ? 'birthDate'
        : sortBy === 'location'
          ? 'currentLocation'
          : sortBy;

    // Show all: both active statuses and no generation selected.
    // The viewMode filter is not called, manual sort with the component comparator.
    if (viewMode.showAlive && viewMode.showDeceased && !viewMode.selectedGeneration) {
      const sorted = [...searched];
      sorted.sort((a, b) => {
        let comparison = 0;

        switch (sortBy) {
          case 'name':
            comparison = a.name.localeCompare(b.name);
            break;
          case 'age': {
            const ageA = new Date().getFullYear() - new Date(a.birthDate ?? '').getFullYear();
            const ageB = new Date().getFullYear() - new Date(b.birthDate ?? '').getFullYear();
            comparison = ageA - ageB;
            break;
          }
          case 'location':
            comparison = (a.currentLocation ?? '').localeCompare(b.currentLocation ?? '');
            break;
          case 'generation':
            comparison = a.generation - b.generation;
            break;
        }

        return sortDirection === 'asc' ? comparison : -comparison;
      });

      return sorted;
    }

    if (viewMode.selectedGeneration) {
      return filterAndSort(searched, {
        viewMode: 'selectedGeneration',
        sortBy: engineSortBy,
        sortDirection,
        generation: viewMode.selectedGeneration,
      });
    }

    return filterAndSort(searched, {
      viewMode: viewMode.showAlive ? 'showAlive' : 'showDeceased',
      sortBy: engineSortBy,
      sortDirection,
    });
// Return the FamilyMember shape: result elements stay the original members objects,
    // only their type is widened back for GridMemberCard consumption.
    }, [members, viewMode, searchQuery, sortBy, sortDirection]) as unknown as FamilyMember[];

  const handleSort = (option: SortOption) => {
    if (sortBy === option) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(option);
      setSortDirection('asc');
    }
    setShowSortMenu(false);
  };

  const getSortLabel = (sortOption: SortOption): string => {
    switch (sortOption) {
      case 'name': return 'Name';
      case 'age': return 'Age';
      case 'location': return 'Location';
      case 'generation': return 'Generation';
      default: return 'Name';
    }
  };

  const highlightText = (text: string, query: string) => {
    if (!query) return text;

    const parts = text.split(new RegExp(`(${query})`, 'gi'));
    return parts.map((part, index) =>
      part.toLowerCase() === query.toLowerCase() ? (
        <mark key={`highlight-${part}-${index}`} className="bg-yellow-200 px-1 rounded">
          {part}
        </mark>
      ) : part
    );
  };

  return (
    <div className="flex-1 bg-gray-50 p-6 overflow-auto">
      {/* Sort Controls */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-4">
          <h3 className="text-lg font-semibold text-gray-900">
            {filteredMembers.length} Family Members
          </h3>

          {searchQuery && (
            <div className="text-sm text-gray-600">
              Search results for "{searchQuery}"
              {searchAlias && searchAliasNote !== null && (
                <span
                  data-testid="member-card-grid-search-alias-note"
                  className="ml-2 italic text-gray-500"
                >
                  ({searchAlias.label}: {searchAliasNote})
                </span>
              )}
            </div>
          )}
        </div>

        <div className="relative">
          <button
            onClick={() => setShowSortMenu(!showSortMenu)}
            className="flex items-center space-x-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <SortAsc className="w-4 h-4" />
            <span className="text-sm">
              Sort by: {getSortLabel(sortBy)}
            </span>
            <ChevronDown className="w-4 h-4" />
          </button>

          {showSortMenu && (
            <div className="absolute right-0 top-full mt-2 w-48 bg-white border border-gray-200 rounded-lg shadow-lg z-10">
              <div className="py-2">
                {[
                  { key: 'name' as SortOption, label: 'Name' },
                  { key: 'age' as SortOption, label: 'Age' },
                  { key: 'generation' as SortOption, label: 'Generation' },
                  { key: 'location' as SortOption, label: 'Location' },
                ].map(option => (
                  <button
                    key={option.key}
                    onClick={() => handleSort(option.key)}
                    className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-50 transition-colors ${
                      sortBy === option.key ? 'bg-blue-50 text-blue-600 font-medium' : 'text-gray-700'
                    }`}
                  >
                    {option.label}
                    {sortBy === option.key && (
                      <span className="ml-2">
                        {sortDirection === 'asc' ? '↑' : '↓'}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Cards Grid */}
      {filteredMembers.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-gray-500">
          <Filter className="w-12 h-12 mb-4 text-gray-300" />
          <h3 className="text-lg font-medium mb-2">No members found</h3>
          <p className="text-sm text-center">
            Try adjusting the filters or search keywords
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4 lg:gap-6">
          {filteredMembers.map((member) => (
            <div key={member.id} className="relative">
              {/* v261-ii phase ii: name-only payload from server redaction (v261-i)
                  renders a dedicated read-only card, full-card behavior unchanged. */}
              {isNameOnlyMember(member as never) ? (
                <RedactedMemberCard
                  id={member.id}
                  name={member.name}
                  isAlive={member.isAlive}
                  generation={(member as { generation?: number | null }).generation ?? null}
                  gender={(member as { gender?: string | null }).gender ?? null}
                  onSelect={(id) => {
                    const rec = members.find((m) => m.id === id);
                    if (rec) setSelectedMember(rec);
                  }}
                />
              ) : (
              <GridMemberCard
                member={member}
                isSelected={selectedMember?.id === member.id}
                highlightText={(text) => highlightText(text, searchQuery)}
              />
              )}
              {searchQuery && matchesMargaTolerant(member.marga, searchQuery) && (
                <div className="px-3 pb-2">
                  <span
                    data-testid={`marga-chip-${member.id}`}
                    className="inline-block px-2 py-0.5 text-xs bg-blue-50 text-blue-700 border border-blue-200 rounded"
                  >
                    {t('table.margaChipPrefix', { marga: member.marga })}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Pagination placeholder for future implementation */}
      {filteredMembers.length > 50 && (
        <div className="flex justify-center mt-8">
          <div className="text-sm text-gray-500">
            Showing {Math.min(50, filteredMembers.length)} of {filteredMembers.length} members
          </div>
        </div>
      )}
    </div>
  );
};
