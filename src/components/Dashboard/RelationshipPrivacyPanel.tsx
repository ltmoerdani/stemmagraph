import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Lock, RefreshCw } from 'lucide-react';
import { getPrivacySettingsApi } from '../../lib/adapters';
import type { PrivacySettingsApi } from '../../lib/adapters';
import {
  POSTHUMOUS_YEARS_MAX,
  POSTHUMOUS_YEARS_MIN,
  RELATIONSHIP_STEPS_MAX,
  RELATIONSHIP_STEPS_MIN,
  validatePosthumousYears,
  validateRelationshipMode,
  validateRelationshipSteps,
  type FamilyPrivacySettingsValue,
} from '../../lib/privacy/family-privacy-settings';

/**
 * v445 fase 2: form pengaturan relasi-privasi per keluarga, hanya untuk
 * role pemilik/admin keluarga (owner/editor). Terpasang di dashboard
 * keluarga per tree. Guard submit ganda dengan flag saving; validasi
 * client memakai modul pure yang sama dengan server sehingga pesan
 * error i18n konsisten dua sisi.
 *
 * Panel memakai surface opsional getPrivacySettingsApi(): adapter REST
 * mengirim header Authorization lewat request(), dan adapter tanpa
 * backend server (mock, supabase) mengembalikan null sehingga form
 * diganti catatan "tidak tersedia" yang jujur, bukan fetch 401.
 */

/** Ambil daftar error per field 422 dari error adapter apa pun. */
function serverErrorsOf(error: unknown): string[] {
  const err = error as { serverErrors?: unknown } | null;
  if (!err || !Array.isArray(err.serverErrors)) return [];
  return err.serverErrors.filter((item): item is string => typeof item === 'string');
}

export const RelationshipPrivacyPanel: React.FC<{ treeId: string; treeRole: string }> = ({
  treeId,
  treeRole,
}) => {
  const { t } = useTranslation();
  const canManage = treeRole === 'owner' || treeRole === 'editor';
  // Surface opsional diresolusi sekali per mount: null berarti adapter
  // aktif (mock/supabase) tidak punya backend pengaturan ini.
  const api = useMemo<PrivacySettingsApi | null>(() => getPrivacySettingsApi(), []);

  const [settings, setSettings] = useState<FamilyPrivacySettingsValue | null>(null);
  // Adapter tanpa surface tidak perlu state loading sama sekali.
  const [isLoading, setIsLoading] = useState<boolean>(api !== null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [steps, setSteps] = useState<string>('2');
  const [mode, setMode] = useState<string>('redact-full');
  const [posthumous, setPosthumous] = useState<string>('30');
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const apply = useCallback((data: FamilyPrivacySettingsValue) => {
    setSettings(data);
    setSteps(String(data.relationshipSteps));
    setMode(data.relationshipMode);
    setPosthumous(String(data.posthumousYears));
    setLoadFailed(false);
  }, []);

  const load = useCallback(async (): Promise<void> => {
    if (!api) return;
    setIsLoading(true);
    try {
      apply(await api.getPrivacySettings(treeId));
    } catch {
      setLoadFailed(true);
    } finally {
      setIsLoading(false);
    }
  }, [api, apply, treeId]);

  useEffect(() => {
    if (!api) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await api.getPrivacySettings(treeId);
        if (cancelled) return;
        apply(data);
      } catch {
        if (!cancelled) setLoadFailed(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, apply, treeId]);

  if (!canManage) {
    return null;
  }

  const handleSave = async (): Promise<void> => {
    // Guard submit ganda: saat saving, abaikan klik berikutnya.
    if (saving || !api) return;
    const nSteps = Number(steps);
    const nPosthumous = Number(posthumous);
    const errSteps = validateRelationshipSteps(nSteps);
    const errMode = validateRelationshipMode(mode);
    const errPosthumous = validatePosthumousYears(nPosthumous);
    const firstErr = errSteps ?? errMode ?? errPosthumous;
    if (firstErr) {
      setErrorKey(firstErr);
      setSaveFailed(true);
      return;
    }
    setSaving(true);
    setSaveFailed(false);
    setErrorKey(null);
    try {
      const updated = await api.updatePrivacySettings(treeId, {
        relationshipSteps: nSteps,
        relationshipMode: mode as FamilyPrivacySettingsValue['relationshipMode'],
        posthumousYears: nPosthumous,
      });
      setSettings(updated);
      setSaveFailed(false);
    } catch (e) {
      const serverErrors = serverErrorsOf(e);
      setErrorKey(serverErrors[0] ?? 'relationshipPrivacy.error.saveFailed');
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  // Adapter tanpa surface pengaturan (mock/supabase) mendapat catatan
  // jujur; kegagalan API sungguhan tetap memakai state loadFailed+retry.
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-6 mt-8" data-testid="relationship-privacy-panel">
      <div className="flex items-center gap-2 mb-1">
        <Lock className="w-5 h-5 text-gray-600" />
        <h2 className="text-lg font-semibold text-gray-900">{t('relationshipPrivacy.title')}</h2>
      </div>
      <p className="text-sm text-gray-500 mb-4">{t('relationshipPrivacy.description')}</p>

      {api === null && (
        <p className="text-sm text-gray-500" data-testid="relationship-privacy-unavailable">
          {t('relationshipPrivacy.unavailable')}
        </p>
      )}

      {api !== null && isLoading && <p className="text-sm text-gray-500">{t('relationshipPrivacy.loading')}</p>}

      {api !== null && !isLoading && loadFailed && (
        <div className="flex items-center gap-2 text-sm text-red-600">
          <AlertCircle className="w-4 h-4" />
          <span>{t('relationshipPrivacy.loadFailed')}</span>
          <button onClick={() => void load()} className="inline-flex items-center gap-1 text-green-700 hover:underline">
            <RefreshCw className="w-4 h-4" />
            {t('relationshipPrivacy.retry')}
          </button>
        </div>
      )}

      {api !== null && !isLoading && !loadFailed && settings !== null && (
        <div className="space-y-4">
          <div>
            <label htmlFor="rp-steps" className="block text-sm font-medium text-gray-700 mb-1">
              {t('relationshipPrivacy.stepsLabel', { min: RELATIONSHIP_STEPS_MIN, max: RELATIONSHIP_STEPS_MAX })}
            </label>
            <input
              id="rp-steps"
              type="number"
              min={RELATIONSHIP_STEPS_MIN}
              max={RELATIONSHIP_STEPS_MAX}
              value={steps}
              onChange={(e) => setSteps(e.target.value)}
              disabled={saving}
              className="w-24 border border-gray-300 rounded-md px-2 py-1 text-sm"
            />
            <p className="text-xs text-gray-500 mt-1">{t('relationshipPrivacy.stepsHelper')}</p>
          </div>

          <div>
            <label htmlFor="rp-mode" className="block text-sm font-medium text-gray-700 mb-1">
              {t('relationshipPrivacy.modeLabel')}
            </label>
            <select
              id="rp-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              disabled={saving}
              className="border border-gray-300 rounded-md px-2 py-1 text-sm"
            >
              <option value="redact-full">{t('relationshipPrivacy.modeRedactFull')}</option>
              <option value="name-only">{t('relationshipPrivacy.modeNameOnly')}</option>
            </select>
            <p className="text-xs text-gray-500 mt-1">{t('relationshipPrivacy.modeHelper')}</p>
          </div>

          <div>
            <label htmlFor="rp-posthumous" className="block text-sm font-medium text-gray-700 mb-1">
              {t('relationshipPrivacy.posthumousLabel', { min: POSTHUMOUS_YEARS_MIN, max: POSTHUMOUS_YEARS_MAX })}
            </label>
            <input
              id="rp-posthumous"
              type="number"
              min={POSTHUMOUS_YEARS_MIN}
              max={POSTHUMOUS_YEARS_MAX}
              value={posthumous}
              onChange={(e) => setPosthumous(e.target.value)}
              disabled={saving}
              className="w-24 border border-gray-300 rounded-md px-2 py-1 text-sm"
            />
            <p className="text-xs text-gray-500 mt-1">{t('relationshipPrivacy.posthumousHelper')}</p>
          </div>

          {errorKey !== null && (
            <p className="text-sm text-red-600" role="alert">
              {t(errorKey)}
            </p>
          )}

          {saveFailed === false && settings !== null && errorKey === null && (
            <p className="text-xs text-green-700">{t('relationshipPrivacy.saved')}</p>
          )}

          <button
            id="rp-save"
            onClick={() => void handleSave()}
            disabled={saving}
            className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50"
          >
            {saving ? t('relationshipPrivacy.saving') : t('relationshipPrivacy.save')}
          </button>
        </div>
      )}
    </div>
  );
};
