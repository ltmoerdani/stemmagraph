import React, { useMemo, useState, useRef } from 'react';
import { X, AlertCircle, CheckCircle, Clock, User, Calendar, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { FamilyMember } from '../../types/family';
import { useFamilyStore } from '../../store/familyStore';
import { useDashboardStore } from '../../store/dashboardStore';
import { getChangeReviewApi, getDuplicateCheckApi, getMergeApi } from '../../lib/adapters';
import { suggestMargaValues } from '../../lib/genealogy/leksikon-bank';
import { MergeMemberDialog } from './MergeMemberDialog';
import { UnmergeMemberDialog } from './UnmergeMemberDialog';

interface DuplicateCandidateView {
  memberId: string;
  score: number;
  reasons: string[];
}

const buildInitialFormData = (editingMember?: FamilyMember): FormData => {
  if (!editingMember) return initialFormData;
  return {
    name: editingMember.name ?? '',
    nickname: editingMember.nickname ?? '',
    marga: editingMember.marga ?? '',
    gender: editingMember.gender ?? 'male',
    birthDate: editingMember.birthDate ?? '',
    birthPlace: editingMember.birthPlace ?? '',
    isAlive: editingMember.isAlive ?? true,
    deathDate: editingMember.deathDate ?? '',
    haulOverrideDate: editingMember.haulOverrideDate ?? '',
    role: 'myself',
  };
};

interface RelationshipContext {
  relationshipType: string;
  targetMemberId: string;
}

interface UnifiedMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingMember?: FamilyMember;
  familyTreeName?: string;
  isFirstMember?: boolean;
  relationshipContext?: RelationshipContext;
  /** S-14 U3: tell the caller the new member id for reveal in the canvas. */
  onMemberAdded?: (memberId: string) => void;
}

interface FormData {
  name: string;
  nickname: string;
  marga: string;
  /** The form radio is only male/female; 'other' can come from imported data. */
  gender: 'male' | 'female' | 'other';
  birthDate: string;
  birthPlace: string;
  isAlive: boolean;
  deathDate: string;
  /** v393: manual family haul date, empty = fallback deathDate. */
  haulOverrideDate: string;
  role?: 'myself' | 'parent' | 'grandparent' | 'other'; // Only for first member
}

const initialFormData: FormData = {
  name: '',
  nickname: '',
  marga: '',
  gender: 'male',
  birthDate: '',
  birthPlace: '',
  isAlive: true,
  deathDate: '',
  haulOverrideDate: '',
  role: 'myself'
};

export const UnifiedMemberModal: React.FC<UnifiedMemberModalProps> = ({
  isOpen,
  onClose,
  editingMember,
  familyTreeName,
  isFirstMember = false,
  relationshipContext,
  onMemberAdded
}) => {
  const { t } = useTranslation();
  const { addMember, updateMember, addMemberWithRelationship, currentFamilyTreeId } = useFamilyStore();
  // P2-5 U5d: the caller's role on the active tree comes from the dashboard
  // records; mock and supabase trees carry no role, so the direct write path
  // stays the default there.
  const treeRole = useDashboardStore(
    (state) => state.familyTrees.find((tree) => tree.id === currentFamilyTreeId)?.role ?? null,
  );
  const changeApi = getChangeReviewApi();
  const isProposeFlow = Boolean(editingMember) && currentFamilyTreeId !== null && treeRole === 'editor' && changeApi !== null;
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [error, setError] = useState('');
  const [reasonNote, setReasonNote] = useState('');
  const [proposeSent, setProposeSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // v388: non-blocking duplicate warning, create mode only.
  const [dupCandidates, setDupCandidates] = useState<DuplicateCandidateView[]>([]);
  // v390: follow-up Merge action from the warning panel. The new entry draft
  // (duplicate side) and the existing candidate (merge target primary); the dialog
  // renders only when both values are filled. null = dialog closed.
  const [mergeTarget, setMergeTarget] = useState<{ draft: { name: string; birthDate: string; marga: string }; duplicateId: string } | null>(null);
  // v391: un-merge dialog for a member with merged status. null = closed.
  const [unmergeOpen, setUnmergeOpen] = useState(false);
  // v388: the duplicate ack is stored in a ref (not state) so that the synchronous
  // requestSubmit in handleDupProceed reads the latest value without a re-render.
  const dupAckRef = useRef(false);
  const formRef = useRef<HTMLFormElement | null>(null);

  // v250-ii: marga suggestions from the lexicon bank, computed once per mount.
  const margaSuggestions = useMemo(() => suggestMargaValues(), []);

  // Reset form state when the modal opens or the editing target changes.
  // Using the setState-during-render pattern (guarded by a ref) avoids
  // cascading renders from a syncing effect.
  const prevSignature = useRef<string | null>(null);
  const signature = `${isOpen ? 'open' : 'closed'}:${editingMember?.id ?? 'new'}`;
  if (prevSignature.current !== signature) {
    prevSignature.current = signature;
    setFormData(buildInitialFormData(editingMember));
    setError('');
    setReasonNote('');
    setProposeSent(false);
    setDupCandidates([]);
    dupAckRef.current = false;
  }

  if (!isOpen) return null;

  const updateFormData = (updates: Partial<FormData>) => {
    setFormData(prev => ({ ...prev, ...updates }));
    setError('');
    setDupCandidates([]);
    dupAckRef.current = false;
  };

  const validateForm = (): boolean => {
    if (!formData.name.trim()) {
      setError('Full name is required');
      return false;
    }

    if (formData.name.trim().length < 2) {
      setError('Name must be at least 2 characters');
      return false;
    }

    if (formData.birthDate) {
      const birthDate = new Date(formData.birthDate);
      if (isNaN(birthDate.getTime())) {
        setError('Invalid birth date format');
        return false;
      }
    }

    if (!formData.isAlive && formData.deathDate) {
      const deathDate = new Date(formData.deathDate);
      const birthDate = new Date(formData.birthDate);
      if (birthDate > deathDate) {
        setError('Death date cannot be earlier than birth date');
        return false;
      }
    }

    // The proposal contract demands prose: 3 to 500 trimmed characters, the
    // same bound the server enforces on reasonNote.
    if (isProposeFlow) {
      const note = reasonNote.trim();
      if (note.length < 3 || note.length > 500) {
        setError(t('changeReview.reasonNoteRequired'));
        return false;
      }
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      // v388: non-blocking duplicate warning, create mode only.
      // Acknowledge once per form content: when a candidate appears, submit
      // stops at the warning panel; Continue marks the ack then the next
      // submit runs normally. Without a rest API, the flow is exactly as before v388.
      if (!editingMember && !dupAckRef.current) {
        const dupApi = getDuplicateCheckApi();
        if (dupApi && currentFamilyTreeId) {
          try {
            const res = await dupApi.checkDuplicateCandidates(currentFamilyTreeId, {
              name: formData.name.trim(),
              birthDate: formData.birthDate || undefined,
              marga: formData.marga.trim() || undefined,
            });
            if (res.candidates.length > 0) {
              setDupCandidates(res.candidates);
              setIsSubmitting(false);
              return;
            }
          } catch {
            // Duplicate check failed (network, 4xx): do not block the entry.
          }
        }
      }

      const memberData: Partial<FamilyMember> = {
        name: formData.name.trim(),
        nickname: formData.nickname.trim() || undefined,
        marga: formData.marga.trim() || undefined,
        gender: formData.gender,
        birthDate: formData.birthDate || undefined,
        birthPlace: formData.birthPlace.trim() || undefined,
        isAlive: formData.isAlive,
        deathDate: !formData.isAlive ? formData.deathDate || undefined : undefined,
        haulOverrideDate: !formData.isAlive && formData.haulOverrideDate ? formData.haulOverrideDate : undefined
      };

      if (editingMember) {
        if (isProposeFlow && changeApi && currentFamilyTreeId) {
          // Editor path (P2-5): the edit becomes a proposal for the owner
          // gate. afterJson carries the form's member fields only, every
          // key inside the MEMBER_PROPOSAL_FIELDS contract, so the accept
          // flow applies exactly this slice to the live record.
          const afterJson: Record<string, unknown> = {
            name: formData.name.trim(),
            nickname: formData.nickname.trim() || null,
            marga: formData.marga.trim() || null,
            gender: formData.gender,
            birthDate: formData.birthDate || null,
            birthPlace: formData.birthPlace.trim() || null,
            isAlive: formData.isAlive,
            deathDate: !formData.isAlive ? formData.deathDate || null : null,
            haulOverrideDate: !formData.isAlive && formData.haulOverrideDate ? formData.haulOverrideDate : null,
          };
          await changeApi.createChangeProposal(currentFamilyTreeId, {
            targetType: 'member',
            targetId: editingMember.id,
            afterJson,
            reasonNote: reasonNote.trim(),
          });
          // Keep the modal open: the sent banner is the confirmation the
          // editor needs before closing.
          setProposeSent(true);
          return;
        }
        // Owner path: update the live record directly.
        await updateMember(editingMember.id, memberData);
      } else {
        // Add new member with proper generation logic for new family trees
        const newMember: FamilyMember = {
          id: `member-${crypto.randomUUID()}`,
          name: formData.name.trim(),
          nickname: formData.nickname.trim() || undefined,
          marga: formData.marga.trim() || undefined,
          gender: formData.gender,
          birthDate: formData.birthDate,
          birthPlace: formData.birthPlace.trim() || undefined,
          isAlive: formData.isAlive,
          deathDate: !formData.isAlive ? formData.deathDate || undefined : undefined,
          haulOverrideDate: !formData.isAlive && formData.haulOverrideDate ? formData.haulOverrideDate : undefined,
          // Smart generation assignment based on role for first member
          generation: isFirstMember ? getGenerationFromRole(formData.role) : 1,
          maritalStatus: 'single' // Default marital status
        };
        let addedId: string | undefined;
        if (relationshipContext) {
          // S-14 U2: route through the relationship path so the parent or
          // spouse edge is really created; generation is recomputed by the
          // store from the target member.
          addedId = await addMemberWithRelationship(
            newMember,
            relationshipContext.relationshipType,
            relationshipContext.targetMemberId,
          );
        } else {
          addedId = await addMember(newMember);
        }
        // S-14 fix (QA put-1 T1): use the id returned by the store (adapter id) so
        // the reveal effect finds the member in the store; the local newMember id
        // never exists in the store and breaks the reveal chain.
        if (addedId) onMemberAdded?.(addedId);
      }
      
      // Close modal and reset form
      handleClose();
      
    } catch (err) {
      console.error('Error saving member:', err);
      setError(
        err instanceof Error && err.message
          ? err.message
          : isProposeFlow
            ? t('changeReview.proposeFailed')
            : 'Failed to save member data. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Helper function to determine generation based on role
  const getGenerationFromRole = (role?: string): number => {
    switch (role) {
      case 'grandparent': return 1;
      case 'parent': return 2;
      case 'myself': return 3;
      default: return 1; // Default to root generation
    }
  };

  /**
   * v388 Continue: mark the candidate as seen, resubmit uses the
   * current formData so create runs exactly the normal path.
   */
  const handleDupProceed = () => {
    dupAckRef.current = true;
    setDupCandidates([]);
    const form = formRef.current;
    if (form) form.requestSubmit();
  };

  const handleDupCancel = () => {
    setDupCandidates([]);
    dupAckRef.current = false;
  };

  const handleClose = () => {
    if (!isSubmitting) {
      onClose();
      setFormData(initialFormData);
      setError('');
      setReasonNote('');
      setProposeSent(false);
    }
  };

  const getModalTitle = () => {
    if (editingMember) return 'Edit Family Member';
    if (isFirstMember) return 'First Family Member';
    return 'Add Family Member';
  };

  const getModalSubtitle = () => {
    if (isFirstMember && familyTreeName) return familyTreeName;
    if (editingMember) return 'Edit family member details';
    return 'Enter new member details';
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto animate-in fade-in slide-in-from-bottom-4 duration-300">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200 sticky top-0 bg-white rounded-t-xl">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
              <User className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">{getModalTitle()}</h2>
              <p className="text-sm text-gray-500">{getModalSubtitle()}</p>
              {/* v391: merged member indicator + Un-merge action. */}
              {editingMember?.mergedIntoId != null && (
                <div className="mt-1 flex items-center space-x-2" data-testid="merged-indicator">
                  <span className="inline-flex items-center rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-700">{t('dedup.unmerge.mergedBadge')}</span>
                  <button
                    type="button"
                    data-testid="open-unmerge"
                    className="text-xs font-medium text-sky-700 underline hover:text-sky-900"
                    onClick={() => setUnmergeOpen(true)}
                  >
                    {t('dedup.unmerge.openUnmerge')}
                  </button>
                </div>
              )}
            </div>
          </div>
          <button
            onClick={handleClose}
            disabled={isSubmitting}
            className="p-2 rounded-md hover:bg-gray-100 transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form ref={formRef} onSubmit={handleSubmit} className="p-6">
          {/* First Member Context */}
          {isFirstMember && (
            <div className="mb-6 text-center">
              <p className="text-gray-700 mb-4">
                Who will be the <strong>"root"</strong> of this family tree?
              </p>
            </div>
          )}

          {/* P2-5 U5d: editors edit through the owner gate, not a direct write. */}
          {isProposeFlow && !proposeSent && (
            <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg flex items-start space-x-3">
              <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-amber-800 text-sm">{t('changeReview.proposeBanner')}</p>
            </div>
          )}

          {proposeSent && (
            <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg flex items-start space-x-3">
              <CheckCircle className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
              <p className="text-green-800 text-sm">{t('changeReview.proposeSent')}</p>
            </div>
          )}

          <div className="space-y-6">
            {/* Basic Information Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Full Name */}
              <div className="md:col-span-2">
                <label htmlFor="member-name" className="block text-sm font-medium text-gray-700 mb-2">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="member-name"
                  type="text"
                  value={formData.name}
                  onChange={(e) => updateFormData({ name: e.target.value })}
                  className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-colors ${
                    error && !formData.name.trim() ? 'border-red-500' : 'border-gray-300'
                  }`}
                  placeholder="e.g., John Smith, Jane Doe"
                  disabled={isSubmitting}
                  autoFocus
                />
              </div>

              {/* Nickname */}
              <div>
                <label htmlFor="nickname" className="block text-sm font-medium text-gray-700 mb-2">
                  Nickname
                </label>
                <input
                  id="nickname"
                  type="text"
                  value={formData.nickname}
                  onChange={(e) => updateFormData({ nickname: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Nickname or alias"
                  disabled={isSubmitting}
                />
              </div>

              {/* Marga */}
              <div>
                <label htmlFor="marga" className="block text-sm font-medium text-gray-700 mb-2">
                  {t('form.margaLabel')}
                </label>
                <input
                  id="marga"
                  type="text"
                  value={formData.marga}
                  onChange={(e) => updateFormData({ marga: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  aria-describedby="marga-helper"
                  disabled={isSubmitting}
                />
                <p id="marga-helper" className="mt-1 text-xs text-gray-500">
                  {t('form.margaHelper')}
                </p>
                {margaSuggestions.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-gray-500">{t('form.margaSuggestLabel')}</span>
                    {margaSuggestions.map((saran) => (
                      <button
                        key={saran}
                        type="button"
                        onClick={() => updateFormData({ marga: saran })}
                        aria-label={`${t('form.margaSuggestAria')} ${saran}`}
                        className="px-2 py-1 text-xs border border-gray-300 rounded-full hover:bg-gray-100 transition-colors"
                        disabled={isSubmitting}
                      >
                        {saran}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Gender */}
              <fieldset>
                <legend className="block text-sm font-medium text-gray-700 mb-2">
                  Gender <span className="text-red-500">*</span>
                </legend>
                <div className="flex space-x-4">
                  <label className="flex items-center cursor-pointer">
                    <input
                      type="radio"
                      value="male"
                      checked={formData.gender === 'male'}
                      onChange={(e) => updateFormData({ gender: e.target.value as 'male' | 'female' })}
                      className="mr-2 text-blue-600 focus:ring-blue-500"
                      disabled={isSubmitting}
                    />
                    <span className="text-sm text-gray-700">Male</span>
                  </label>
                  <label className="flex items-center cursor-pointer">
                    <input
                      type="radio"
                      value="female"
                      checked={formData.gender === 'female'}
                      onChange={(e) => updateFormData({ gender: e.target.value as 'male' | 'female' })}
                      className="mr-2 text-blue-600 focus:ring-blue-500"
                      disabled={isSubmitting}
                    />
                    <span className="text-sm text-gray-700">Female</span>
                  </label>
                </div>
              </fieldset>

              {/* Birth Date */}
              <div>
                <label htmlFor="birth-date" className="block text-sm font-medium text-gray-700 mb-2">
                  Birth Date
                </label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    id="birth-date"
                    type="date"
                    value={formData.birthDate}
                    onChange={(e) => updateFormData({ birthDate: e.target.value })}
                    className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    disabled={isSubmitting}
                  />
                </div>
                
                {/* Birth year only checkbox removed - not in core data */}
              </div>

              {/* Birth Place */}
              <div>
                <label htmlFor="birth-place" className="block text-sm font-medium text-gray-700 mb-2">
                  Birth Place
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    id="birth-place"
                    type="text"
                    value={formData.birthPlace}
                    onChange={(e) => updateFormData({ birthPlace: e.target.value })}
                    className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="City/Town"
                    disabled={isSubmitting}
                  />
                </div>
              </div>

              {/* Living Status */}
              <fieldset className="md:col-span-2">
                <legend className="block text-sm font-medium text-gray-700 mb-2">
                  Status
                </legend>
                <div className="flex space-x-4 mb-4">
                  <label className="flex items-center cursor-pointer">
                    <input
                      type="radio"
                      checked={formData.isAlive}
                      onChange={() => updateFormData({ isAlive: true, deathDate: '', haulOverrideDate: '' })}
                      className="mr-2 text-blue-600 focus:ring-blue-500"
                      disabled={isSubmitting}
                    />
                    <span className="text-sm text-gray-700">Living</span>
                  </label>
                  <label className="flex items-center cursor-pointer">
                    <input
                      type="radio"
                      checked={!formData.isAlive}
                      onChange={() => updateFormData({ isAlive: false })}
                      className="mr-2 text-blue-600 focus:ring-blue-500"
                      disabled={isSubmitting}
                    />
                    <span className="text-sm text-gray-700">Deceased</span>
                  </label>
                </div>

                {/* Death Date */}
                {!formData.isAlive && (
                  <div>
                    <label htmlFor="death-date" className="block text-sm font-medium text-gray-700 mb-2">
                      Death Date
                    </label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        id="death-date"
                        type="date"
                        value={formData.deathDate}
                        onChange={(e) => updateFormData({ deathDate: e.target.value })}
                        className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        disabled={isSubmitting}
                      />
                    </div>
                  </div>
                )}

                {/* v393: manual haul date (family-set), only for deceased members */}
                {!formData.isAlive && (
                  <div>
                    <label htmlFor="haul-override-date" className="block text-sm font-medium text-gray-700 mb-2">
                      {t('memberForm.haulOverrideDate')}
                    </label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        id="haul-override-date"
                        type="date"
                        value={formData.haulOverrideDate}
                        onChange={(e) => updateFormData({ haulOverrideDate: e.target.value })}
                        className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        disabled={isSubmitting}
                      />
                    </div>
                    <p className="mt-1 text-xs text-gray-500">{t('memberForm.haulOverrideHint')}</p>
                  </div>
                )}
              </fieldset>

              {/* Role Selection - Only for First Member */}
              {isFirstMember && (
                <div className="md:col-span-2">
                  <fieldset>
                    <legend className="block text-sm font-medium text-gray-700 mb-3">
                      Role:
                    </legend>
                    <div className="space-y-3">
                      {[
                        { value: 'myself', label: 'Myself', desc: 'I will be the center of the family tree' },
                        { value: 'parent', label: 'My parent', desc: 'Father or mother as the family root' },
                        { value: 'grandparent', label: 'Grandparent', desc: 'Oldest known generation' },
                        { value: 'other', label: 'Other', desc: 'Another family member' }
                      ].map((option) => (
                        <label
                          key={option.value}
                          className={`flex items-start space-x-3 p-3 border rounded-lg cursor-pointer transition-colors hover:bg-gray-50 ${
                            formData.role === option.value ? 'border-blue-500 bg-blue-50' : 'border-gray-200'
                          }`}
                          aria-label={`${option.label}: ${option.desc}`}
                        >
                          <input
                            type="radio"
                            name="role"
                            value={option.value}
                            checked={formData.role === option.value}
                            onChange={(e) => updateFormData({ role: e.target.value as FormData['role'] })}
                            className="mt-1 text-blue-600 focus:ring-blue-500"
                            disabled={isSubmitting}
                            aria-describedby={`role-desc-${option.value}`}
                          />
                          <div className="flex-1">
                            <div className="font-medium text-gray-900">{option.label}</div>
                            <div className="text-sm text-gray-500" id={`role-desc-${option.value}`}>{option.desc}</div>
                          </div>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>
              )}
            </div>

            {/* Reason note: only on the editor propose path (P2-5 U5d). */}
            {isProposeFlow && !proposeSent && (
              <div>
                <label htmlFor="reason-note" className="block text-sm font-medium text-gray-700 mb-2">
                  {t('changeReview.reasonNoteLabel')} <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="reason-note"
                  value={reasonNote}
                  onChange={(e) => {
                    setReasonNote(e.target.value);
                    setError('');
                  }}
                  rows={3}
                  maxLength={500}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder={t('changeReview.reasonNotePlaceholder')}
                  disabled={isSubmitting}
                />
              </div>
            )}

            {/* v388: non-blocking duplicate warning, candidates from the API at submit. */}
            {dupCandidates.length > 0 && (
              <div
                data-testid="duplicate-warning"
                role="alert"
                className="mb-6 p-4 bg-amber-50 border border-amber-300 rounded-lg"
              >
                <div className="flex items-start space-x-3">
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-amber-800 text-sm font-medium">{t('dedup.entry.warningTitle')}</p>
                    <ul className="mt-2 space-y-2">
                      {dupCandidates.map((c) => (
                        <li key={c.memberId} className="text-sm text-amber-800">
                          <span className="font-medium">{c.memberId}</span>
                          <span className="mx-1">·</span>
                          <span>{t('dedup.entry.scoreLabel')}: {c.score}</span>
                          {c.reasons.length > 0 && (
                            <span className="ml-2 text-xs text-amber-700">
                              {t('dedup.entry.reasonsLabel')}: {c.reasons.map((r) => t(`dedup.entry.reason.${r}`)).join(', ')}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 flex items-center space-x-3">
                      <button
                        type="button"
                        data-testid="duplicate-proceed"
                        onClick={handleDupProceed}
                        className="px-4 py-1.5 text-sm bg-amber-600 text-white rounded-md hover:bg-amber-700 transition-colors"
                      >
                        {t('dedup.entry.proceed')}
                      </button>
                      {/* v390: follow-up Merge action per candidate, only when
                          the server adapter is available (getMergeApi not null). */}
                      {getMergeApi() && dupCandidates.map((c) => (
                        <button
                          key={`merge-${c.memberId}`}
                          type="button"
                          data-testid={`duplicate-merge-${c.memberId}`}
                          onClick={() => setMergeTarget({
                            draft: {
                              name: formData.name.trim(),
                              birthDate: formData.birthDate || '',
                              marga: formData.marga.trim(),
                            },
                            duplicateId: c.memberId,
                          })}
                          className="px-4 py-1.5 text-sm text-amber-700 border border-amber-400 rounded-md hover:bg-amber-100 transition-colors"
                        >
                          {t('dedup.merge.title')}
                        </button>
                      ))}
                      <button
                        type="button"
                        data-testid="duplicate-cancel"
                        onClick={handleDupCancel}
                        className="px-4 py-1.5 text-sm text-gray-600 border border-gray-300 rounded-md hover:bg-gray-100 transition-colors"
                      >
                        {t('dedup.entry.cancel')}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div className="flex items-center space-x-2 text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
                <AlertCircle className="w-4 h-4" />
                <span className="text-sm">{error}</span>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end space-x-3 pt-4 border-t border-gray-200">
              <button
                type="button"
                onClick={handleClose}
                disabled={isSubmitting}
                className="px-6 py-2 text-gray-600 hover:text-gray-800 transition-colors disabled:opacity-50"
              >
                CANCEL
              </button>
              <button
                type="submit"
                disabled={isSubmitting || proposeSent || !formData.name.trim()}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium flex items-center space-x-2 min-w-30 justify-center"
              >
                {isSubmitting && (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                )}
                <span>
                  {(() => {
                    if (isSubmitting) return 'SAVING...';
                    if (isProposeFlow) return t('changeReview.submitPropose');
                    if (editingMember) return 'UPDATE';
                    return 'SAVE';
                  })()}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
      {/* v390: guided merge dialog, opened from the warning panel. */}
      {mergeTarget && (
        <MergeMemberDialog
          isOpen
          entryDraft={mergeTarget.draft}
          primaryId={mergeTarget.duplicateId}
          onClose={() => setMergeTarget(null)}
          onMerged={() => {
            setMergeTarget(null);
            setDupCandidates([]);
            dupAckRef.current = false;
            handleClose();
          }}
        />
      )}
      {/* v391: un-merge dialog, opened from the merged indicator in the header. */}
      {unmergeOpen && editingMember && (
        <UnmergeMemberDialog
          isOpen
          duplicateId={editingMember.id}
          onClose={() => setUnmergeOpen(false)}
          onUnmerged={() => {
            setUnmergeOpen(false);
            handleClose();
          }}
        />
      )}
    </div>
  );
};
