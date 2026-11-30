import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useFamilyStore } from '../../store/familyStore';
import type { FamilyMember } from '../../types/family';
import { useTranslation } from 'react-i18next';
import { formatDate as formatDateWithLocale } from '../../lib/i18n';
import { compareNames } from '../../utils/collator';
import {
  filterAndSort,
  matchesMargaTolerant,
  type FilterSortOptions,
  type SearchMember,
  type SearchSortBy,
} from '../../lib/genealogy/search-filter';
import { suggestMargaValues } from '../../lib/genealogy/leksikon-bank';
import { searchMembersWithLeksikon } from '../../lib/genealogy/leksikon-search-bridge';
import { aliasDisplay } from '../../lib/genealogy/kinship-alias-note';
import { csvFileName, downloadCsv, toCsv } from './bulk-actions';
import type { CsvRowInput } from './bulk-actions';
import { 
  ChevronUp, 
  ChevronDown, 
  Phone, 
  Mail, 
  Info, 
  MapPin,
  Users,
  Filter,
  Download,
  Trash2,
  Settings,
  Search
} from 'lucide-react';

type SortField = 'name' | 'age' | 'generation' | 'location' | 'birthDate' | 'profession';
type SortDirection = 'asc' | 'desc';

interface SortConfig {
  field: SortField;
  direction: SortDirection;
}

interface VisibleColumns {
  photo: boolean;
  name: boolean;
  relationship: boolean;
  birth: boolean;
  age: boolean;
  status: boolean;
  location: boolean;
  contact: boolean;
}

interface SortableHeaderProps {
  field: SortField; 
  children: React.ReactNode; 
  className?: string;
  sortConfig: SortConfig;
  onSort: (field: SortField) => void;
}

const SortableHeader: React.FC<SortableHeaderProps> = ({ 
  field, 
  children, 
  className = '',
  sortConfig,
  onSort
}) => (
  <th 
    className={`px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors ${className}`}
    onClick={() => onSort(field)}
  >
    <div className="flex items-center space-x-1">
      <span>{children}</span>
      {sortConfig.field === field && (
        sortConfig.direction === 'asc' ? 
          <ChevronUp className="w-3 h-3" /> : 
          <ChevronDown className="w-3 h-3" />
      )}
    </div>
  </th>
);

// Helper component for rendering table rows
interface TableRowProps {
  member: FamilyMember;
  index: number;
  isSelected: boolean;
  isHighlighted: boolean;
  searchQuery: string;
  visibleColumns: VisibleColumns;
  onRowClick: (member: FamilyMember) => void;
  onRowSelect: (memberId: string) => void;
  onMemberSelect: (member: FamilyMember) => void;
  calculateAge: (birthDate: string, deathDate?: string) => number;
  getRelationshipText: (member: FamilyMember) => string;
  highlightText: (text: string, query: string) => React.ReactNode;
}

const TableRow: React.FC<TableRowProps> = ({
  member,
  index,
  isSelected,
  isHighlighted,
  searchQuery,
  visibleColumns,
  onRowClick,
  onRowSelect,
  onMemberSelect,
  calculateAge,
  getRelationshipText,
  highlightText
}) => {
  const { t, i18n } = useTranslation(['canvas', 'common']);
  const age = calculateAge(member.birthDate ?? '', member.deathDate);

  return (
    <tr
      key={member.id}
      className={`h-16 transition-colors cursor-pointer ${
        index % 2 === 0 ? 'bg-white' : 'bg-gray-50'
      } ${
        isSelected ? 'bg-blue-100' : ''
      } ${
        isHighlighted ? 'bg-blue-200 ring-2 ring-blue-400' : ''
      } hover:bg-blue-50`}
      onClick={() => onRowClick(member)}
    >
      <td className="px-4 py-3">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={(e) => {
            e.stopPropagation();
            onRowSelect(member.id);
          }}
          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
        />
      </td>

      {visibleColumns.photo && (
        <td className="px-4 py-3">
          <div className="w-10 h-10 rounded-full overflow-hidden bg-gray-200">
            {member.photoUrl ? (
              <img
                src={member.photoUrl}
                alt={member.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div 
                className={`w-full h-full flex items-center justify-center text-white text-sm font-bold ${
                  member.gender === 'male' ? 'bg-blue-400' : 'bg-pink-400'
                }`}
              >
                {member.name.charAt(0)}
              </div>
            )}
          </div>
        </td>
      )}

      {visibleColumns.name && (
        <td className="px-4 py-3">
          <div>
            <div className="text-sm font-bold text-gray-900">
              {highlightText(member.name, searchQuery)}
            </div>
            {member.nickname && (
              <div className="text-xs text-gray-500 italic">
                "{highlightText(member.nickname, searchQuery)}"
              </div>
            )}
            {searchQuery && matchesMargaTolerant(member.marga, searchQuery) && (
              <div className="mt-1">
                <span
                  data-testid={`marga-chip-${member.id}`}
                  className="inline-block px-2 py-0.5 text-xs bg-blue-50 text-blue-700 border border-blue-200 rounded"
                >
                  {t('table.margaChipPrefix', { marga: member.marga })}
                </span>
              </div>
            )}
          </div>
        </td>
      )}

      {visibleColumns.relationship && (
        <td className="px-4 py-3">
          <div className="flex items-center space-x-1">
            <Users className="w-3 h-3 text-gray-400" />
            <span className="text-sm text-gray-700">
              {getRelationshipText(member)}
            </span>
          </div>
        </td>
      )}

      {visibleColumns.birth && (
        <td className="px-4 py-3">
          <div className="text-sm text-gray-700">
            {formatDateWithLocale(member.birthDate ?? '', i18n.language)}
          </div>
        </td>
      )}

      {visibleColumns.age && (
        <td className="px-4 py-3 text-right">
          <div className={`text-sm font-medium ${
            member.isAlive ? 'text-gray-900' : 'text-gray-500'
          }`}>
            {t('table.ageYears', { age })} {!member.isAlive && '✝'}
          </div>
        </td>
      )}

      {visibleColumns.status && (
        <td className="px-4 py-3 text-center">
          <div className="flex items-center justify-center space-x-1">
            <div className={`w-2 h-2 rounded-full ${
              member.isAlive ? 'bg-green-500' : 'bg-gray-500'
            }`} />
            <span className="text-xs text-gray-700">
              {member.isAlive ? t('table.living') : t('table.deceased')}
            </span>
          </div>
        </td>
      )}

      {visibleColumns.location && (
        <td className="px-4 py-3">
          {member.currentLocation && (
            <div className="flex items-center space-x-1">
              <MapPin className="w-3 h-3 text-gray-400" />
              <span className="text-sm text-gray-700 truncate">
                {highlightText(member.currentLocation, searchQuery)}
              </span>
            </div>
          )}
        </td>
      )}

      {visibleColumns.contact && (
        <td className="px-4 py-3">
          <div className="flex items-center justify-center space-x-1">
            {member.phone && (
              <button 
                onClick={(e) => e.stopPropagation()}
                className="p-1 text-green-600 hover:bg-green-100 rounded transition-colors"
                title={t('table.whatsapp')}
              >
                <Phone className="w-3 h-3" />
              </button>
            )}
            {member.email && (
              <button 
                onClick={(e) => e.stopPropagation()}
                className="p-1 text-blue-600 hover:bg-blue-100 rounded transition-colors"
                title={t('table.email')}
              >
                <Mail className="w-3 h-3" />
              </button>
            )}
            <button 
              onClick={(e) => {
                e.stopPropagation();
                onMemberSelect(member);
              }}
              className="p-1 text-gray-600 hover:bg-gray-100 rounded transition-colors"
              title={t('table.detail')}
            >
              <Info className="w-3 h-3" />
            </button>
          </div>
        </td>
      )}
    </tr>
  );
};

const getColumnLabel = (key: string, t: (key: string) => string): string => {
  return t(`table.columns.${key}`);
};

export const FamilyTable: React.FC = () => {
  const { 
    members, 
    viewMode, 
    searchQuery, 
    selectedMember, 
    setSelectedMember,
    deleteMember,
  } = useFamilyStore();
  const { t, i18n } = useTranslation(['canvas', 'common']);
  const locale: 'id' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'id';

  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  const [sortConfig, setSortConfig] = useState<SortConfig>({ field: 'name', direction: 'asc' });
  const [itemsPerPage, setItemsPerPage] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);
  // v479-bulk: bulk action status renders as an inline banner, not an alert.
  const [bulkStatus, setBulkStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  // Local marga filter (v252-v): a single dimension, empty value means all.
  const [margaFilter, setMargaFilter] = useState('');
  const [showColumnSettings, setShowColumnSettings] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState({
    photo: true,
    name: true,
    relationship: true,
    birth: true,
    age: true,
    status: true,
    location: true,
    contact: true
  });

  const tableRef = useRef<HTMLDivElement>(null);

  // Alias note for search results (v179-ii): extra info above the standard
  // label when the query is recognised by aliasDisplay. Homonym guard: null
  // when unrecognised, leaving the result row untouched.
  const searchAlias = useMemo(
    () => aliasDisplay(searchQuery ?? '', locale),
    [searchQuery, locale],
  );
  const searchAliasNote = searchAlias
    ? searchAlias.note ?? searchAlias.region ?? searchAlias.register
    : null;

  // Marga suggestions from the lexicon bank (v252-v): tolerant dedup of
  // suggestMargaValues, deterministic (localeCompare sort inside the bank).
  // Empty values are impossible.
  const margaOptions = useMemo(() => suggestMargaValues(), []);

  // Lexicon-aware search (v249-i) hoisted into a memo (v252-v) so the marga
  // filter layer can sit on top of it: the original query candidates plus the
  // lemma and alias of the lexicon bank when the query resolves to one entry,
  // deduplicated by id.
  const searched = useMemo(
    () => searchMembersWithLeksikon(members as unknown as SearchMember[], searchQuery ?? ''),
    [members, searchQuery],
  );

  // Marga filter layer (v252-v): applied to the search results before sorting,
  // consistent for both display paths (all and engine). The homonym guard
  // stays alive: the filter only touches the member marga field.
  const margaFiltered = useMemo(() => {
    if (margaFilter.trim() === '') {
      return searched;
    }
    return searched.filter((member) =>
      matchesMargaTolerant(member.marga, margaFilter),
    );
  }, [searched, margaFilter]);

  // Filter, search, and sort through the phase i engine (search-filter.ts).
  // Column filters (columnFilters) stay local because the engine does not
  // carry that feature.
  const filteredMembers = useMemo(() => {
    // Adapter: FamilyMember is compatible with SearchMember for table needs.
    // Search (searched) and marga filter (margaFiltered) are now hoisted memos
    // from v252-v; this block uses margaFiltered as its single input.
    const searched = margaFiltered;

    // Map the table sortBy onto the engine sortBy.
    const engineSortBy: SearchSortBy =
      sortConfig.field === 'age'
        ? 'birthDate'
        : sortConfig.field === 'location'
          ? 'currentLocation'
          : sortConfig.field;

    const applyColumnFilters = (member: FamilyMember): boolean => {
      for (const [column, filter] of Object.entries(columnFilters)) {
        if (!filter) continue;
        const filterLower = filter.toLowerCase();

        switch (column) {
          case 'name':
            if (!member.name.toLowerCase().includes(filterLower) &&
                !(member.nickname?.toLowerCase().includes(filterLower) ?? false)) return false;
            break;
          case 'location':
            if (!(member.currentLocation?.toLowerCase().includes(filterLower) ?? false)) return false;
            break;
          case 'profession':
            if (!(member.profession?.toLowerCase().includes(filterLower) ?? false)) return false;
            break;
        }
      }
      return true;
    };

    // Show all: both statuses active and no generation selected.
    // The viewMode filter is not called; sorting is manual with the table
    // comparator.
    if (viewMode.showAlive && viewMode.showDeceased && !viewMode.selectedGeneration) {
      const filtered = searched.filter(
        (member) => applyColumnFilters(member as unknown as FamilyMember),
      );

      const ageOf = (member: SearchMember): number => {
        const birth = new Date(member.birthDate ?? '');
        const end = member.deathDate ? new Date(member.deathDate) : new Date();
        return end.getFullYear() - birth.getFullYear();
      };

      filtered.sort((a, b) => {
        let comparison = 0;

        switch (sortConfig.field) {
          case 'name':
            comparison = compareNames(a.name, b.name);
            break;
          case 'age':
            comparison = ageOf(a) - ageOf(b);
            break;
          case 'generation':
            comparison = a.generation - b.generation;
            break;
          case 'location':
            comparison = compareNames(a.currentLocation ?? '', b.currentLocation ?? '');
            break;
          case 'birthDate':
            comparison = new Date(a.birthDate ?? '').getTime() - new Date(b.birthDate ?? '').getTime();
            break;
          case 'profession':
            comparison = compareNames(a.profession ?? '', b.profession ?? '');
            break;
        }

        return sortConfig.direction === 'asc' ? comparison : -comparison;
      });

      return filtered;
    }

    const engineOptions: FilterSortOptions = viewMode.selectedGeneration
      ? {
          viewMode: 'selectedGeneration',
          sortBy: engineSortBy,
          sortDirection: sortConfig.direction,
          generation: viewMode.selectedGeneration,
        }
      : {
          viewMode: viewMode.showAlive ? 'showAlive' : 'showDeceased',
          sortBy: engineSortBy,
          sortDirection: sortConfig.direction,
        };

    const engineResult = filterAndSort(searched, engineOptions);
    return engineResult.filter(
      (member) => applyColumnFilters(member as unknown as FamilyMember),
    );
    // Restore the FamilyMember shape: result elements are still the original
    // members objects, only their type is widened back for TableRow.
  }, [margaFiltered, viewMode, columnFilters, sortConfig]) as unknown as FamilyMember[];

  // Pagination
  const totalPages = Math.ceil(filteredMembers.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentMembers = itemsPerPage === -1 ? filteredMembers : filteredMembers.slice(startIndex, endIndex);

  const calculateAge = (birthDate: string, deathDate?: string) => {
    const birth = new Date(birthDate);
    const end = deathDate ? new Date(deathDate) : new Date();
    return end.getFullYear() - birth.getFullYear();
  };

  const getRelationshipText = (member: FamilyMember) => {
    if (member.parentIds && member.parentIds.length > 0) {
      const parent = members.find((m: FamilyMember) => m.id === member.parentIds![0]);
      return parent ? t('table.childOf', { name: parent.name }) : t('table.child');
    }
    if (member.generation === 1) return t('table.grandparent');
    if (member.generation === 2) return t('table.parent');
    return t('table.descendant');
  };

  const handleSort = (field: SortField) => {
    setSortConfig(prev => ({
      field,
      direction: prev.field === field && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const handleRowSelect = (memberId: string) => {
    const newSelected = new Set(selectedRows);
    if (newSelected.has(memberId)) {
      newSelected.delete(memberId);
    } else {
      newSelected.add(memberId);
    }
    setSelectedRows(newSelected);
    // The previous action report goes stale as soon as the selection changes.
    setBulkStatus(null);
  };

  const handleSelectAll = () => {
    if (selectedRows.size === currentMembers.length) {
      setSelectedRows(new Set());
    } else {
      setSelectedRows(new Set(currentMembers.map((m: FamilyMember) => m.id)));
    }
    setBulkStatus(null);
  };

  // Selected rows are mapped to the original member objects (order follows
  // members) for export consumption. One local cast: birthPlace really exists
  // on the hydrateMembers result object even though it is not declared on the
  // FamilyMember type.
  const selectedRowsData = useMemo(
    () => members.filter((member) => selectedRows.has(member.id)) as unknown as CsvRowInput[],
    [members, selectedRows],
  );

  // Client-side CSV export (v479-bulk): the button is disabled with no
  // selection, and a Blob creation failure is reported inline.
  const handleExportSelected = () => {
    if (selectedRowsData.length === 0) return;
    try {
      downloadCsv(toCsv(selectedRowsData), csvFileName());
      setBulkStatus({
        kind: 'success',
        message: t('familyTable.exportDone', {
          total: selectedRowsData.length,
          defaultValue: 'Export complete: {{total}} members downloaded as CSV.',
        }),
      });
    } catch {
      setBulkStatus({
        kind: 'error',
        message: t('familyTable.exportFailed', {
          defaultValue: 'Export failed: the CSV file could not be created in this browser.',
        }),
      });
    }
  };

  // Bulk delete (v479-bulk): confirm first, then delete sequentially and
  // collect the failures. The selection is always cleared in finally so rows
  // that were already deleted do not linger as a stale selection.
  const handleDeleteSelected = async () => {
    const ids = Array.from(selectedRows);
    if (ids.length === 0 || bulkBusy) return;

    const confirmed = window.confirm(
      t('familyTable.deleteConfirm', {
        total: ids.length,
        defaultValue: 'Delete {{total}} selected members? This action cannot be undone.',
      }),
    );
    if (!confirmed) return;

    setBulkBusy(true);
    let deleted = 0;
    let failed = 0;
    try {
      for (const id of ids) {
        try {
          await deleteMember(id);
          deleted += 1;
        } catch {
          failed += 1;
        }
      }
    } finally {
      setSelectedRows(new Set());
      setBulkBusy(false);
    }
    setBulkStatus({
      kind: failed > 0 ? 'error' : 'success',
      message: t('familyTable.deleteResult', {
        deleted,
        failed,
        defaultValue: '{{deleted}} deleted, {{failed}} failed.',
      }),
    });
  };

  const handleRowClick = (member: FamilyMember) => {
    setSelectedMember(member);
  };

  const highlightText = (text: string, query: string) => {
    if (!query) return text;
    
    const parts = text.split(new RegExp(`(${query})`, 'gi'));
    return parts.map((part, partIndex) => 
      part.toLowerCase() === query.toLowerCase() ? (
        <mark key={`${text}-highlight-${partIndex}-${part}`} className="bg-yellow-200 px-1 rounded">
          {part}
        </mark>
      ) : part
    );
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, columnFilters, viewMode, margaFilter]);

  return (
    <div className="flex-1 flex flex-col">
      {/* Bulk Actions Bar */}
      {selectedRows.size > 0 && (
        <div className="bg-blue-50 border-b border-blue-200 px-6 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <span className="text-sm font-medium text-blue-900">
                {t('table.selected', { count: selectedRows.size })}
              </span>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleExportSelected}
                  disabled={selectedRows.size === 0}
                  aria-disabled={selectedRows.size === 0}
                  data-testid="family-table-bulk-export"
                  className="flex items-center space-x-1 px-3 py-1.5 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4" />
                  <span>{t('table.export')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  disabled={selectedRows.size === 0 || bulkBusy}
                  aria-disabled={selectedRows.size === 0 || bulkBusy}
                  aria-busy={bulkBusy}
                  data-testid="family-table-bulk-delete"
                  className="flex items-center space-x-1 px-3 py-1.5 bg-red-600 text-white text-sm rounded-md hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t('table.delete')}</span>
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedRows(new Set());
                setBulkStatus(null);
              }}
              data-testid="family-table-bulk-clear"
              className="text-sm text-blue-600 hover:text-blue-800"
            >
              {t('table.clearSelection')}
            </button>
          </div>
        </div>
      )}

      {/* Bulk action report (v479-bulk): stays visible after the selection is cleared */}
      {bulkStatus && (
        <div
          role="status"
          data-testid="family-table-bulk-status"
          className={`flex items-center justify-between px-6 py-2 border-b text-sm ${
            bulkStatus.kind === 'success'
              ? 'bg-green-50 border-green-200 text-green-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{bulkStatus.message}</span>
          <button
            type="button"
            onClick={() => setBulkStatus(null)}
            aria-label={t('familyTable.dismissStatus', 'Dismiss status report')}
            className="ml-4 text-xs underline hover:no-underline"
          >
            {t('common.close', 'Close')}
          </button>
        </div>
      )}

      {/* Table Controls */}
      <div className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <h3 className="text-lg font-semibold text-gray-900">
              {t('table.membersTitle', { count: filteredMembers.length })}
            </h3>
            {searchQuery && (
              <div className="text-sm text-gray-600">
                {t('table.searchResultsFor', { query: searchQuery })}
                {searchAlias && searchAliasNote !== null && (
                  <span
                    data-testid="family-table-search-alias-note"
                    className="ml-2 italic text-gray-500"
                  >
                    ({searchAlias.label}: {searchAliasNote})
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-2">
              <span className="text-sm text-gray-600">{t('table.filterMarga')}</span>
              <select
                data-testid="family-table-marga-filter"
                value={margaFilter}
                onChange={(e) => setMargaFilter(e.target.value)}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
              >
                <option value="">{t('table.all')}</option>
                {margaOptions.map((marga) => (
                  <option key={marga} value={marga}>
                    {marga}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-sm text-gray-600">{t('table.show')}</span>
              <select
                value={itemsPerPage}
                onChange={(e) => setItemsPerPage(parseInt(e.target.value))}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={-1}>{t('table.all')}</option>
              </select>
            </div>

            <button
              onClick={() => setShowColumnSettings(!showColumnSettings)}
              className="flex items-center space-x-2 px-3 py-1.5 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
            >
              <Settings className="w-4 h-4" />
              <span className="text-sm">{t('table.columnsButton')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Column Settings */}
      {showColumnSettings && (
        <div className="bg-gray-50 border-b border-gray-200 px-6 py-4">
          <div className="flex items-center space-x-6">
            <span className="text-sm font-medium text-gray-700">{t('table.showColumns')}</span>
            {Object.entries(visibleColumns).map(([key, visible]) => (
              <label key={key} className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  checked={visible}
                  onChange={(e) => setVisibleColumns(prev => ({ ...prev, [key]: e.target.checked }))}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-gray-600 capitalize">
                  {getColumnLabel(key, t)}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Table */}
      <div ref={tableRef} className="flex-1 overflow-auto">
        <table className="min-w-full bg-white">
          <thead className="bg-gray-50 sticky top-0 z-10">
            <tr>
              <th className="px-4 py-3 w-10">
                <input
                  type="checkbox"
                  checked={selectedRows.size === currentMembers.length && currentMembers.length > 0}
                  onChange={handleSelectAll}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
              </th>
              
              {visibleColumns.photo && (
                <th className="px-4 py-3 w-16 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                  {t('table.columns.photo')}
                </th>
              )}
              
              {visibleColumns.name && (
                <SortableHeader 
                  field="name" 
                  className="w-48"
                  sortConfig={sortConfig}
                  onSort={handleSort}
                >
                  {t('table.columns.name')}
                </SortableHeader>
              )}
              
              {visibleColumns.relationship && (
                <th className="px-4 py-3 w-40 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                  {t('table.columns.relationship')}
                </th>
              )}
              
              {visibleColumns.birth && (
                <SortableHeader 
                  field="birthDate" 
                  className="w-28"
                  sortConfig={sortConfig}
                  onSort={handleSort}
                >
                  {t('table.columns.birth')}
                </SortableHeader>
              )}
              
              {visibleColumns.age && (
                <SortableHeader 
                  field="age" 
                  className="w-20 text-right"
                  sortConfig={sortConfig}
                  onSort={handleSort}
                >
                  {t('table.columns.age')}
                </SortableHeader>
              )}
              
              {visibleColumns.status && (
                <th className="px-4 py-3 w-24 text-center text-xs font-bold text-gray-700 uppercase tracking-wider">
                  {t('table.columns.status')}
                </th>
              )}
              
              {visibleColumns.location && (
                <SortableHeader 
                  field="location" 
                  className="w-32"
                  sortConfig={sortConfig}
                  onSort={handleSort}
                >
                  {t('table.columns.location')}
                </SortableHeader>
              )}
              
              {visibleColumns.contact && (
                <th className="px-4 py-3 w-28 text-center text-xs font-bold text-gray-700 uppercase tracking-wider">
                  {t('table.columns.contact')}
                </th>
              )}
            </tr>

            {/* Filter Row */}
            <tr className="bg-gray-25 border-t border-gray-200">
              <td className="px-4 py-2"></td>
              
              {visibleColumns.photo && <td className="px-4 py-2"></td>}
              
              {visibleColumns.name && (
                <td className="px-4 py-2">
                  <div className="relative">
                    <Search className="absolute left-2 top-1/2 transform -translate-y-1/2 w-3 h-3 text-gray-400" />
                    <input
                      type="text"
                      placeholder={t('table.filterName')}
                      value={columnFilters.name || ''}
                      onChange={(e) => setColumnFilters(prev => ({ ...prev, name: e.target.value }))}
                      className="w-full pl-7 pr-2 py-1 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </td>
              )}
              
              {visibleColumns.relationship && <td className="px-4 py-2"></td>}
              {visibleColumns.birth && <td className="px-4 py-2"></td>}
              {visibleColumns.age && <td className="px-4 py-2"></td>}
              {visibleColumns.status && <td className="px-4 py-2"></td>}
              
              {visibleColumns.location && (
                <td className="px-4 py-2">
                  <div className="relative">
                    <Search className="absolute left-2 top-1/2 transform -translate-y-1/2 w-3 h-3 text-gray-400" />
                    <input
                      type="text"
                      placeholder={t('table.filterLocation')}
                      value={columnFilters.location || ''}
                      onChange={(e) => setColumnFilters(prev => ({ ...prev, location: e.target.value }))}
                      className="w-full pl-7 pr-2 py-1 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </td>
              )}
              
              {visibleColumns.contact && <td className="px-4 py-2"></td>}
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-200">
            {currentMembers.map((member: FamilyMember, index: number) => {
              const isSelected = selectedRows.has(member.id);
              const isHighlighted = selectedMember?.id === member.id;
              
              return (
                <TableRow
                  key={member.id}
                  member={member}
                  index={index}
                  isSelected={isSelected}
                  isHighlighted={isHighlighted}
                  searchQuery={searchQuery}
                  visibleColumns={visibleColumns}
                  onRowClick={handleRowClick}
                  onRowSelect={handleRowSelect}
                  onMemberSelect={setSelectedMember}
                  calculateAge={calculateAge}
                  getRelationshipText={getRelationshipText}
                  highlightText={highlightText}
                />
              );
            })}
          </tbody>
        </table>

        {/* Empty State */}
        {filteredMembers.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-gray-500">
            <Filter className="w-12 h-12 mb-4 text-gray-300" />
            <h3 className="text-lg font-medium mb-2">{t('table.noMembers')}</h3>
            <p className="text-sm text-center">
              {t('table.noMembersHint')}
            </p>
          </div>
        )}
      </div>

      {/* Pagination */}
      {itemsPerPage !== -1 && totalPages > 1 && (
        <div className="bg-white border-t border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-700">
              {t('table.showing', {
                from: startIndex + 1,
                to: Math.min(endIndex, filteredMembers.length),
                total: filteredMembers.length,
              })}
            </div>
            
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {t('table.previous')}
              </button>
              
              <div className="flex items-center space-x-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const page = i + 1;
                  return (
                    <button
                      key={page}
                      onClick={() => setCurrentPage(page)}
                      className={`px-3 py-1.5 text-sm rounded-md ${
                        currentPage === page
                          ? 'bg-blue-600 text-white'
                          : 'border border-gray-300 hover:bg-gray-50'
                      }`}
                    >
                      {page}
                    </button>
                  );
                })}
              </div>
              
              <button
                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {t('table.next')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
