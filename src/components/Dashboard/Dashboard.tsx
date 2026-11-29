import React, { useEffect, useState } from 'react';
import { Plus, Users, Calendar, Settings, List, Grid3X3, TreePine, FileDiff, Link2, ShieldAlert, CalendarPlus, UserCheck } from 'lucide-react';
import { CreateFamilyTreeModal } from './CreateFamilyTreeModal';
import { FeedPanel } from './FeedPanel';
import { InvitationsPanel } from './InvitationsPanel';
import { ShareLinksPanel } from './ShareLinksPanel';
import { ChangeReviewPanel } from './ChangeReviewPanel';
import { MergeApprovalsPanel } from './MergeApprovalsPanel';
import { CalendarFeedPanel } from './CalendarFeedPanel';
import { SelfConsentPanel } from './SelfConsentPanel';

import { DedupReviewMount } from '../FamilyTree/DedupReviewMount';
import { TemplatePicker } from '../Onboarding/TemplatePicker';
import type { SeedTemplate } from '../../lib/onboarding/seedTemplates';
import { applySeedTemplate, type SeedAdapter } from '../../lib/onboarding/applySeedTemplate';
import { DigestSettingsPanel } from '../DigestSettingsPanel';
import { RelationshipPrivacyPanel } from './RelationshipPrivacyPanel';
import { useAuthStore } from '../../store/authStore';
import { useDashboardStore } from '../../store/dashboardStore';
import { navigate } from '../../utils/routing';
import { buildMergeProposal } from '../../lib/genealogy/build-merge-proposal';
import { getAdapter, getMergeApi, type DataAdapter, type FamilyTreeRecord } from '../../lib/adapters';
import { useTranslation } from 'react-i18next';
import { formatDate as formatDateWithLocale } from '../../lib/i18n';

/**
 * Ambil adapter aktif sebagai permukaan seed, atau null bila adapter tidak
 * menyediakan createMember/createRelationship/listMembers (capability null).
 */
function resolveSeedAdapter(): SeedAdapter | null {
  const adapter = getAdapter() as Partial<DataAdapter> | null | undefined;
  if (
    !adapter ||
    typeof adapter.listMembers !== 'function' ||
    typeof adapter.createMember !== 'function' ||
    typeof adapter.createRelationship !== 'function'
  ) {
    return null;
  }
  return adapter as SeedAdapter;
}

export const Dashboard: React.FC = () => {
  const { user } = useAuthStore();
  const { familyTrees, isStale, viewMode, setViewMode, createFamilyTree, fetchTrees } = useDashboardStore();
  const { t, i18n } = useTranslation();
  const [showCreateModal, setShowCreateModal] = useState(false);
  // Tree whose invitations/membership panel is open (P2-3 AC-6).
  const [sharingTreeId, setSharingTreeId] = useState<string | null>(null);
  const [shareLinksTreeId, setShareLinksTreeId] = useState<string | null>(null);
  // Tree whose change-review panel is open (P2-5 AC-5). Only owner and
  // editor trees get the entry button; viewers see nothing here.
  const [reviewTreeId, setReviewTreeId] = useState<string | null>(null);
  // Dedup review panel (v148-ii): open from the header button, decisions
  // are logged only in this phase (ADR 0009: no merge execution here).
  const [dedupOpen, setDedupOpen] = useState(false);
  // Dashboard section: family trees or the activity feed (P2-6 AC-4).
  const [activeTab, setActiveTab] = useState<'trees' | 'activity'>('trees');
  // v392 AC6: jumlah approval merge PENDING per tree (owner/editor saja;
  // fetch gagal atau adapter tanpa server menyisakan null = badge sembunyi).
  const [pendingApprovalCounts, setPendingApprovalCounts] = useState<Record<string, number> | null>(null);
  // Tree whose merge-approvals panel is open (v392 AC6).
  const [approvalsTreeId, setApprovalsTreeId] = useState<string | null>(null);
  // Tree whose calendar feed panel is open (v394 AC5): owner/editor only.
  const [calendarFeedTreeId, setCalendarFeedTreeId] = useState<string | null>(null);
  const [selfConsentOpen, setSelfConsentOpen] = useState(false);

  useEffect(() => {
    const mergeApi = getMergeApi();
    if (!mergeApi) return;
    // Cache basi (offline fallback) tidak boleh memicu request per tree:
    // dulu daftar lama di localStorage membuat dashboard menembak
    // merge-approvals untuk pohon yang sudah dihapus (banjir 404).
    if (isStale) return;
    let cancelled = false;
    (async () => {
      const decidable = familyTrees.filter((tree) => tree.role === 'owner' || tree.role === 'editor');
      const results = await Promise.all(
        decidable.map(async (tree) => {
          try {
            const pending = await mergeApi.listMergeApprovals(tree.id, { status: 'PENDING' });
            return [tree.id, pending.length] as const;
          } catch {
            return [tree.id, 0] as const;
          }
        }),
      );
      if (!cancelled) setPendingApprovalCounts(Object.fromEntries(results));
    })();
    return () => {
      cancelled = true;
    };
  }, [familyTrees, isStale]);

  const currentMemberCount = familyTrees.reduce((total, tree) => total + tree.memberCount, 0);

  const handleCreateTree = () => {
    setShowCreateModal(true);
  };

  // Onboarding seed wiring (v154-iii lanjutan): buat pohon dengan nama template
  // lalu konsumsi data anggota seed lewat adapter (applySeedTemplate) supaya
  // pohon tidak kosong padahal UI menjanjikan contoh 4-9 orang. Kegagalan
  // sebagian cukup dilaporkan sebagai banner; pohon setengah terisi tetap bisa
  // dibuka pengguna.
  const [seedPicking, setSeedPicking] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  const handleSelectSeedTemplate = async (template: SeedTemplate) => {
    if (seedPicking) return;
    setSeedPicking(true);
    setSeedError(null);
    try {
      const tree = await createFamilyTree(template.nama);

      const seedAdapter = resolveSeedAdapter();
      if (!seedAdapter) {
        setSeedError(
          t('dashboard.seedTemplateUnavailable', {
            defaultValue: 'Template data unavailable: penyimpanan ini tidak mendukung pengisian contoh.',
          }),
        );
        await fetchTrees();
        return;
      }

      const summary = await applySeedTemplate({
        adapter: seedAdapter,
        treeId: tree.id,
        template,
      });

      if (summary.failures.length > 0) {
        setSeedError(
          t('dashboard.seedPartialFailure', {
            count: summary.failures.length,
            defaultValue:
              'Sebagian data contoh gagal dibuat ({{count}} masalah); sisa pohon tetap bisa dipakai.',
          }),
        );
      }

      // Segarkan daftar agar memberCount/generationCount hasil seed ikut tampil.
      await fetchTrees();
    } catch {
      // Kegagalan createTree tidak boleh crash Dashboard; pengguna tetap di
      // empty state dan melihat pesan singkat di banner.
      setSeedError(
        t('dashboard.seedFailed', {
          defaultValue: 'Gagal membuat pohon dari template. Coba lagi.',
        }),
      );
    } finally {
      setSeedPicking(false);
    }
  };

  const renderOnboardingPicker = () => (
    <div className="text-left" data-testid="onboarding-template-picker" aria-busy={seedPicking}>
      <TemplatePicker onSelect={handleSelectSeedTemplate} />
      {seedPicking && (
        <p className="mt-3 text-sm text-gray-500" data-testid="onboarding-seed-busy">
          {t('dashboard.seedPickBusy', { defaultValue: 'Menyiapkan contoh silsilah…' })}
        </p>
      )}
    </div>
  );

  const handleOpenTree = (treeId: string) => {
    // Navigate to family tree interface
    navigate(`/family-tree/${treeId}`);
  };

  const formatDate = (dateString: string) => {
    return formatDateWithLocale(dateString, i18n.language);
  };

  // Dedup decision log (v149-ii wiring, ADR 0009): ACCEPT membangun payload
  // change proposal merge_person lewat buildMergeProposal (pure) lalu dicatat

  // sebagai log terstruktur satu baris; tanpa eksekusi merge, tanpa mutasi
  // store. REJECT dan SKIP tetap memakai jalur log lama. Pair tanpa
  // separator '::' jatuh ke log lama tanpa throw.
  const handleDedupDecision = (pairId: string, decision: 'ACCEPT' | 'REJECT' | 'SKIP') => {
    if (decision !== 'ACCEPT' || !pairId.includes('::')) {
      console.info(JSON.stringify({ event: 'dedup-decision', pairId, decision, timestamp: new Date().toISOString() }));
      return;
    }
    const [idA, idB] = pairId.split('::');
    const decisions = [{ pairId, decision, decidedAt: new Date().toISOString() }];
    const payload = buildMergeProposal({
      survivorId: idA,
      duplicateId: idB,
      reason: `Merge duplikat hasil review: pasangan ${pairId} diterima reviewer (ACCEPT)`,
      decisions,
    });
    console.info(JSON.stringify({ event: 'dedup-decision', pairId, decision, payload, timestamp: new Date().toISOString() }));
  };

  // v392 AC6: badge antrian persetujuan merge berisiko untuk satu tree
  // (hanya owner/editor; sembunyi bila jumlah nihil atau fetch gagal).
  const renderApprovalsBadge = (treeId: string) => {
    const count = pendingApprovalCounts?.[treeId] ?? 0;
    if (count === 0) return null;
    return (
      <button
        type="button"
        onClick={() => setApprovalsTreeId(treeId)}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-medium hover:bg-amber-200 transition-colors"
        title={t('mergeApproval.panel.open')}
        aria-label={`${t('mergeApproval.panel.open')}: ${count}`}
        data-testid={`approvals-badge-${treeId}`}
      >
        <ShieldAlert className="w-3 h-3" />
        {count}
      </button>
    );
  };

  // Helper: Render the create new card button
  const renderCreateNewCard = () => (
    <button
      type="button"
      onClick={handleCreateTree}
      className="group relative bg-white rounded-xl border-2 border-dashed transition-all duration-200 h-48 flex flex-col items-center justify-center cursor-pointer border-gray-300 hover:border-green-500 hover:bg-green-50"
      aria-label={t('dashboard.createNew')}
    >
      <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mb-3 group-hover:bg-green-200 transition-colors">
        <Plus className="w-6 h-6 text-green-600" />
      </div>
      <h3 className="font-semibold text-gray-900 mb-1">{t('dashboard.createNew')}</h3>
      <p className="text-sm text-gray-500 text-center px-4">
        {t('dashboard.createNewDesc')}
      </p>
    </button>
  );

  return (
    <div className="min-h-screen bg-gray-50" data-testid="dashboard">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-2">
              <TreePine className="w-8 h-8 text-green-600" />
              <h1 className="text-2xl font-bold text-gray-900">FamilyTree</h1>
            </div>
            <nav className="hidden md:flex items-center space-x-6 ml-8">
              <button className="text-blue-600 font-medium border-b-2 border-blue-600 pb-1">
                Dashboard
              </button>
            </nav>
          </div>

          <div className="flex items-center space-x-4">
            {/* View Toggle */}
            <div className="flex items-center bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => setViewMode('card')}
                className={`p-2 rounded-md transition-colors ${
                  viewMode === 'card' 
                    ? 'bg-white text-gray-900 shadow-xs' 
                    : 'text-gray-600 hover:text-gray-900'
                }`}
                title={t('dashboard.cardView')}
              >
                <Grid3X3 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-2 rounded-md transition-colors ${
                  viewMode === 'list' 
                    ? 'bg-white text-gray-900 shadow-xs' 
                    : 'text-gray-600 hover:text-gray-900'
                }`}
                title={t('dashboard.listView')}
              >
                <List className="w-4 h-4" />
              </button>
            </div>

            {/* User Menu */}
            <div className="flex items-center space-x-3">
              <button
                onClick={() => setSelfConsentOpen(true)}
                className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                title={t('consentSelf.manage')}
                aria-label={t('consentSelf.manage')}
              >
                <UserCheck className="w-4 h-4 text-gray-600" />
              </button>
              <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-200">
                {user?.avatar ? (
                  <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-blue-500 text-white text-sm font-medium">
                    {user?.name.charAt(0)}
                  </div>
                )}
              </div>
              <div className="hidden md:block">
                <p className="text-sm font-medium text-gray-900">{user?.name}</p>
                <p className="text-xs text-gray-500">{user?.email}</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Status Bar */}
      <div className="px-6 py-3 border-b bg-blue-50 border-blue-200">
        <div className="flex items-center space-x-4">
          <span className="font-medium text-blue-800">
            {t('dashboard.treeCount', { count: familyTrees.length })}
          </span>
          <span className="text-blue-700">•</span>
          <span className="text-blue-700">{t('dashboard.memberCount', { count: currentMemberCount })}</span>
        </div>
      </div>

      {/* Banner kegagalan seed template (v154-iii lanjutan): dipasang di atas
          konten agar tetap terlihat setelah pohon hasil seed muncul di daftar. */}
      {seedError && (
        <div
          className="px-6 py-3 border-b bg-red-50 border-red-200 text-sm text-red-800"
          role="alert"
          data-testid="onboarding-seed-error"
        >
          {seedError}
        </div>
      )}

      {/* Main Content */}
      <main className="p-6">
        <div className="max-w-7xl mx-auto">
          {/* Header Section */}
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-3xl font-bold text-gray-900">{t('dashboard.familyTreesTitle')}</h2>
              <p className="text-gray-600 mt-1">
                {t('dashboard.familyTreesSubtitle')}
              </p>
            </div>

            {/* Dedup review entry (v148-ii): opens the DedupReviewMount panel */}
            <button
              type="button"
              onClick={() => setDedupOpen(true)}
              className="flex items-center space-x-2 px-4 py-2 rounded-lg font-medium transition-colors bg-white border border-gray-300 text-gray-700 hover:bg-gray-50"
            >
              <span>{t('dedupReview.open')}</span>
            </button>
            
            {viewMode === 'list' && activeTab === 'trees' && (
              <button
                onClick={handleCreateTree}
                className="flex items-center space-x-2 px-6 py-3 rounded-lg font-medium transition-colors bg-green-600 text-white hover:bg-green-700"
              >
                <Plus className="w-5 h-5" />
                <span>{t('dashboard.createNew')}</span>
              </button>
            )}
          </div>

          {/* Section tabs: family trees vs activity feed (P2-6) */}
          <div className="flex items-center space-x-1 mb-6 border-b border-gray-200" role="tablist" aria-label={t('activityFeed.tab')}>
            <button
              role="tab"
              aria-selected={activeTab === 'trees'}
              onClick={() => setActiveTab('trees')}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                activeTab === 'trees'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-900'
              }`}
            >
              {t('dashboard.familyTreesTitle')}
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'activity'}
              onClick={() => setActiveTab('activity')}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                activeTab === 'activity'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-900'
              }`}
            >
              {t('activityFeed.tab')}
            </button>
          </div>

          {/* Content */}
          {activeTab === 'activity' ? (
            <FeedPanel />
          ) : viewMode === 'card' ? (
            familyTrees.length === 0 ? (
              <div className="text-center py-12">
                <TreePine className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-gray-900 mb-2">{t('dashboard.emptyTitle')}</h3>
                <p className="text-gray-500 mb-6">{t('dashboard.emptyDesc')}</p>
                {renderOnboardingPicker()}
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {/* Create New Card */}
              {renderCreateNewCard()}

              {/* Existing Family Trees */}
              {familyTrees.map((tree) => (
                <div
                  key={tree.id}
                  className="group bg-white rounded-xl shadow-xs border border-gray-200 hover:shadow-lg transition-all duration-200 overflow-hidden"
                >
                  {/* Thumbnail */}
                  <div className="h-24 bg-linear-to-br from-blue-500 to-green-500 relative">
                    <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                      <TreePine className="w-8 h-8 text-white" />
                    </div>
                  </div>

                  {/* Content */}
                  <div className="p-4">
                    <h3 className="font-bold text-gray-900 text-lg mb-2 truncate">
                      {tree.name}
                    </h3>
                    {(tree.role === 'owner' || tree.role === 'editor') && renderApprovalsBadge(tree.id)}
                    
                    <div className="space-y-2 mb-4">
                      <div className="flex items-center space-x-2 text-sm text-gray-600">
                        <Users className="w-4 h-4" />
                        <span>
                          {t('dashboard.members', { count: tree.memberCount })} • {t('dashboard.generations', { count: tree.generationCount })}
                        </span>
                      </div>
                      <div className="flex items-center space-x-2 text-sm text-gray-500">
                        <Calendar className="w-4 h-4" />
                        <span>{t('dashboard.updated', { date: formatDate(tree.lastUpdated) })}</span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex space-x-2">
                      <button
                        onClick={() => handleOpenTree(tree.id)}
                        className="flex-1 bg-blue-600 text-white py-2 px-3 rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm"
                      >
                        {t('dashboard.open')}
                      </button>
                      {(tree.role === 'owner' || tree.role === 'editor') && (
                        <button
                          onClick={() => setReviewTreeId(tree.id)}
                          className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                          title={t('changeReview.open')}
                          aria-label={t('changeReview.open')}
                        >
                          <FileDiff className="w-4 h-4 text-gray-600" />
                        </button>
                      )}
                      {tree.role === 'owner' && (
                        <button
                          onClick={() => setShareLinksTreeId(tree.id)}
                          className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                          title={t('sharePanel.open')}
                          aria-label={t('sharePanel.open')}
                        >
                          <Link2 className="w-4 h-4 text-gray-600" />
                        </button>
                      )}
                      {(tree.role === 'owner' || tree.role === 'editor') && (
                        <button
                          onClick={() => setCalendarFeedTreeId(tree.id)}
                          className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                          title={t('calendarFeed.open')}
                          aria-label={t('calendarFeed.open')}
                        >
                          <CalendarPlus className="w-4 h-4 text-gray-600" />
                        </button>
                      )}
                      <button
                        onClick={() => setSharingTreeId(tree.id)}
                        className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                        title={t('invitePanel.open')}
                        aria-label={t('invitePanel.open')}
                      >
                        <Settings className="w-4 h-4 text-gray-600" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            )
          ) : (
            /* List View */
            <div className="bg-white rounded-xl shadow-xs border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="text-left py-4 px-6 font-semibold text-gray-900">{t('dashboard.table.name')}</th>
                      <th className="text-left py-4 px-6 font-semibold text-gray-900">{t('dashboard.table.members')}</th>
                      <th className="text-left py-4 px-6 font-semibold text-gray-900">{t('dashboard.table.generations')}</th>
                      <th className="text-left py-4 px-6 font-semibold text-gray-900">{t('dashboard.table.lastUpdated')}</th>
                      <th className="text-center py-4 px-6 font-semibold text-gray-900">{t('dashboard.table.actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {familyTrees.map((tree) => (
                      <tr key={tree.id} className="hover:bg-gray-50 transition-colors">
                        <td className="py-4 px-6">
                          <div className="flex items-center space-x-3">
                            <div className="w-10 h-10 bg-linear-to-br from-blue-500 to-green-500 rounded-lg flex items-center justify-center">
                              <TreePine className="w-5 h-5 text-white" />
                            </div>
                            <div>
                              <h3 className="font-semibold text-gray-900">{tree.name}</h3>
                              <p className="text-sm text-gray-500">{t('dashboard.created', { date: formatDate(tree.createdAt) })}</p>
                              {(tree.role === 'owner' || tree.role === 'editor') && renderApprovalsBadge(tree.id)}
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-6">
                          <span className="font-medium text-gray-900">{tree.memberCount}</span>
                        </td>
                        <td className="py-4 px-6">
                          <span className="font-medium text-gray-900">{tree.generationCount}</span>
                        </td>
                        <td className="py-4 px-6">
                          <span className="text-gray-600">{formatDate(tree.lastUpdated)}</span>
                        </td>
                        <td className="py-4 px-6">
                          <div className="flex items-center justify-center space-x-2">
                            <button
                              onClick={() => handleOpenTree(tree.id)}
                              className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm"
                            >
                              {t('dashboard.open')}
                            </button>
                            {(tree.role === 'owner' || tree.role === 'editor') && (
                              <button
                                onClick={() => setReviewTreeId(tree.id)}
                                className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                                title={t('changeReview.open')}
                                aria-label={t('changeReview.open')}
                              >
                                <FileDiff className="w-4 h-4 text-gray-600" />
                              </button>
                            )}
                            {tree.role === 'owner' && (
                              <button
                                onClick={() => setShareLinksTreeId(tree.id)}
                                className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                                title={t('sharePanel.open')}
                                aria-label={t('sharePanel.open')}
                              >
                                <Link2 className="w-4 h-4 text-gray-600" />
                              </button>
                            )}
                            <button
                              onClick={() => setSharingTreeId(tree.id)}
                              className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                              title={t('invitePanel.open')}
                              aria-label={t('invitePanel.open')}
                            >
                              <Settings className="w-4 h-4 text-gray-600" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {familyTrees.length === 0 && (
                <div className="text-center py-12">
                  <TreePine className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">{t('dashboard.emptyTitle')}</h3>
                  <p className="text-gray-500 mb-6">{t('dashboard.emptyDesc')}</p>
                  <button
                    onClick={handleCreateTree}
                    className="bg-green-600 text-white px-6 py-3 rounded-lg hover:bg-green-700 transition-colors font-medium"
                  >
                    {t('dashboard.createFirst')}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Weekly digest settings: opt-in switch plus last week preview (P2-7). */}
          <DigestSettingsPanel />

          {/* v445 fase 2: pengaturan relasi-privasi per keluarga, hanya
              render untuk tree dengan role owner/editor (guard juga di
              dalam panel, test UI non-admin menguji bentuk ini). */}
          {familyTrees
            .filter(
              (tree): tree is FamilyTreeRecord & { role: 'owner' | 'editor' } =>
                tree.role === 'owner' || tree.role === 'editor',
            )
            .map((tree) => (
              <RelationshipPrivacyPanel key={tree.id} treeId={tree.id} treeRole={tree.role} />
            ))}
        </div>
      </main>

      {/* Create Family Tree Modal */}
      <CreateFamilyTreeModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
      />

      {/* Invitations and membership panel (P2-3) */}
      {sharingTreeId !== null && (
        <InvitationsPanel
          treeId={sharingTreeId}
          treeName={familyTrees.find((tree) => tree.id === sharingTreeId)?.name ?? ''}
          onClose={() => setSharingTreeId(null)}
        />
      )}

      {/* Share links management panel (S-05): mounted only from owner cards */}
      {shareLinksTreeId !== null && (
        <ShareLinksPanel
          treeId={shareLinksTreeId}
          treeName={familyTrees.find((tree) => tree.id === shareLinksTreeId)?.name ?? ''}
          onClose={() => setShareLinksTreeId(null)}
        />
      )}

      {/* Change review panel (P2-5): mounted only from owner/editor cards */}
      {reviewTreeId !== null && (
        <ChangeReviewPanel
          treeId={reviewTreeId}
          treeName={familyTrees.find((tree) => tree.id === reviewTreeId)?.name ?? ''}
          onClose={() => setReviewTreeId(null)}
        />
      )}

      {/* Dedup review panel (v148-ii): decisions logged, no merge (ADR 0009) */}
      {dedupOpen && <DedupReviewMount onDecision={handleDedupDecision} />}

      {/* Merge approvals panel (v392 AC6): antrian persetujuan merge berisiko */}
      {approvalsTreeId !== null && (
        <MergeApprovalsPanel
          treeId={approvalsTreeId}
          treeName={familyTrees.find((tree) => tree.id === approvalsTreeId)?.name ?? ''}
          onClose={() => setApprovalsTreeId(null)}
        />
      )}

      {/* Calendar feed panel (v394 AC5): langganan ICS kalender keluarga */}
      {calendarFeedTreeId !== null && (
        <CalendarFeedPanel
          treeId={calendarFeedTreeId}
          treeName={familyTrees.find((tree) => tree.id === calendarFeedTreeId)?.name ?? ''}
          onClose={() => setCalendarFeedTreeId(null)}
        />
      )}

      {/* Self consent panel (v409 AC4/AC5): kelola persetujuan data diri sendiri */}
      {selfConsentOpen && <SelfConsentPanel onClose={() => setSelfConsentOpen(false)} />}
    </div>
  );
};