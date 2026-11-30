import React, { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import {
  Edit,
  Trash2,
  UserPlus,
  Heart,
  MapPin,
  Briefcase,
  ChevronsDown
} from 'lucide-react';
import type { FamilyMember } from '../../../types/family';

// Type alias (not an interface): React Flow v12 requires node data to satisfy
// Record<string, unknown>, which only a type alias satisfies via implicit index signature.
export type FamilyMemberNodeData = {
  member: FamilyMember;
  onEdit: (member: FamilyMember) => void;
  /** Optional: attached only when the host provides the onMemberDelete prop. */
  onDelete?: (memberId: string) => void;
  onAddChild: (parentId: string) => void;
  onAddSpouse: (memberId: string) => void;
  /** Optional fields stamped by the tier layout pass (layout/tierLayout). */
  tier?: number;
  generationY?: number;
  familyGroup?: string;
  /** S-09 AC2: number of hidden descendants below this node's branch. */
  hiddenDescendantCount?: number;
  /** S-09 AC2: open the hidden branch below this node. */
  onExpandBranch?: (memberId: string) => void;
}

/** Custom node type for React Flow v12: Node<data, type> as required by NodeProps. */
export type FamilyMemberFlowNode = Node<FamilyMemberNodeData, 'familyMember'>;

export const FamilyMemberNode = memo(({ data, selected }: NodeProps<FamilyMemberFlowNode>) => {
  const { member, onEdit, onDelete, onAddChild, onAddSpouse } = data;
  const { t } = useTranslation('canvas');
  const [showContextMenu, setShowContextMenu] = useState(false);

  const calculateAge = () => {
    const birthYear = new Date(member.birthDate ?? '').getFullYear();
    const getCurrentYear = () => {
      if (member.isAlive) {
        return new Date().getFullYear();
      }
      return member.deathDate ? new Date(member.deathDate).getFullYear() : new Date().getFullYear();
    };
    const endYear = getCurrentYear();
    return endYear - birthYear;
  };

  const getYearDisplay = () => {
    const birthYear = new Date(member.birthDate ?? '').getFullYear();
    const deathYear = member.deathDate ? new Date(member.deathDate).getFullYear() : null;
    
    if (deathYear) {
      return `(${birthYear}-${deathYear})`;
    }
    return `(${birthYear})`;
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowContextMenu(!showContextMenu);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onEdit(member);
    } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault();
      setShowContextMenu(!showContextMenu);
    }
  };

  // Helper function to get card border class
  const getCardBorderClass = () => {
    const baseClasses = 'w-48 bg-white rounded-lg shadow-lg border-2 transition-[border-color,box-shadow,transform] duration-200 cursor-pointer group transform hover:-translate-y-1';
    const selectedClass = selected ? 'border-blue-500 shadow-xl' : 'border-gray-200 hover:border-gray-300';
    const genderClass = member.gender === 'male' ? 'border-l-4 border-l-blue-500' : 'border-l-4 border-l-pink-500';
    const aliveClass = !member.isAlive ? 'opacity-75 bg-gray-50' : '';
    
    return `${baseClasses} ${selectedClass} ${genderClass} ${aliveClass}`;
  };

  // Helper function to get generation badge color
  const getGenerationBadgeClass = () => {
    const baseClass = 'w-8 h-8 rounded-full text-sm font-bold flex items-center justify-center text-white shadow-xs';
    const colorClass = member.gender === 'male' ? 'bg-blue-500' : 'bg-pink-500';
    return `${baseClass} ${colorClass}`;
  };

  /**
   * Gets the appropriate background color class for the member's avatar
   * @returns CSS class string for avatar background
   */
  const getAvatarBackgroundClass = (): string => {
    return member.gender === 'male' ? 'bg-blue-400' : 'bg-pink-400';
  };

  /**
   * Gets the complete CSS class string for the avatar container
   * @returns Complete CSS class string including all avatar styles
   */
  const getAvatarContainerClass = (): string => {
    const baseClasses = 'w-full h-full flex items-center justify-center text-white font-bold text-xl';
    const backgroundClass = getAvatarBackgroundClass();
    return `${baseClasses} ${backgroundClass}`;
  };

  return (
    <div className="relative">
      {/* Connection handles - positioned for bracket connections.
          explicit id (BUG 1): onConnect needs handle identity to
          guess the meaning of the line (bottom = source parent, top = target parent,
          left/right = spouse). Without an id, sourceHandle is always null. */}
      <Handle
        id="top"
        type="target"
        position={Position.Top}
        className="w-4 h-4 bg-gray-400 border-2 border-white"
        style={{ top: -8 }}
      />
      <Handle
        id="bottom"
        type="source"
        position={Position.Bottom}
        className="w-4 h-4 bg-gray-400 border-2 border-white"
        style={{ bottom: -8 }}
      />
      <Handle
        id="left"
        type="target"
        position={Position.Left}
        className="w-4 h-4 bg-gray-400 border-2 border-white"
        style={{ left: -8 }}
      />
      <Handle
        id="right"
        type="source"
        position={Position.Right}
        className="w-4 h-4 bg-gray-400 border-2 border-white"
        style={{ right: -8 }}
      />

      {/* Main card */}
      <button
        type="button"
        className={getCardBorderClass()}
        onContextMenu={handleContextMenu}
        onDoubleClick={() => onEdit(member)}
        onKeyDown={handleKeyDown}
        aria-label={[
          `Family member ${member.name}`,
          `${calculateAge()} years old`,
          `generation ${member.generation}`,
          member.profession ?? null
        ].filter(Boolean).join(', ')}
        aria-describedby={`member-details-${member.id}`}
        tabIndex={0}
      >
        {/* Generation badge - Moved to top left corner */}
        <div className="absolute -top-2 -left-2">
          <div className={getGenerationBadgeClass()}>
            {member.generation}
          </div>
        </div>

        {/* Status indicators - Keep in top right */}
        <div className="absolute -top-2 -right-2 flex space-x-1">
          {member.maritalStatus === 'married' && (
            <div className="w-6 h-6 bg-yellow-400 rounded-full border-2 border-white flex items-center justify-center">
              <Heart className="w-3 h-3 text-white" />
            </div>
          )}
          {!member.isAlive && (
            <div className="w-6 h-6 bg-gray-600 rounded-full border-2 border-white flex items-center justify-center">
              <span className="text-white text-xs">✕</span>
            </div>
          )}
        </div>

        {/* Photo and basic info - Updated layout */}
        <div className="p-4">
          {/* Photo */}
          <div className="flex justify-center mb-3">
            <div className="w-16 h-16 rounded-full overflow-hidden bg-gray-200 shadow-xs">
              {member.photoUrl ? (
                <img
                  src={member.photoUrl}
                  alt={member.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className={getAvatarContainerClass()}>
                  {member.name.charAt(0)}
                </div>
              )}
            </div>
          </div>

          {/* Member info - New layout as per image */}
          <div className="text-center space-y-1" id={`member-details-${member.id}`}>
            {/* Nickname first (if exists) */}
            {member.nickname && (
              <p className="text-sm text-gray-500 italic">
                ({member.nickname})
              </p>
            )}
            
            {/* Full name */}
            <h3 className="font-bold text-gray-900 text-sm leading-tight">
              {member.name}
            </h3>
            
            {/* Birth year and age */}
            <div className="space-y-0.5">
              <p className="text-xs text-gray-600">
                {getYearDisplay()}
              </p>
              <p className="text-xs text-gray-500">
                {calculateAge()} years
              </p>
            </div>
          </div>

          {/* Additional info (profession/location) - Enhanced spacing */}
          {(member.profession || member.currentLocation) && (
            <div className="mt-3 pt-2 border-t border-gray-100">
              <div className="space-y-1 text-xs text-gray-600 text-center">
                {member.profession && (
                  <div className="flex items-center justify-center space-x-1">
                    <Briefcase className="w-3 h-3" />
                    <span className="truncate max-w-32">{member.profession}</span>
                  </div>
                )}
                
                {member.currentLocation && (
                  <div className="flex items-center justify-center space-x-1">
                    <MapPin className="w-3 h-3" />
                    <span className="truncate max-w-32">{member.currentLocation}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </button>

      {/* S-09 AC2: hidden descendant indicator + per-branch expand control */}
      {typeof data.hiddenDescendantCount === 'number' &&
        data.hiddenDescendantCount > 0 &&
        data.onExpandBranch && (
          <button
            type="button"
            className="absolute -bottom-9 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-1 text-xs bg-white border border-gray-300 rounded-full text-gray-700 hover:bg-gray-100 z-20"
            onClick={(e) => {
              e.stopPropagation();
              data.onExpandBranch?.(member.id);
            }}
            aria-label={t('generations.expandBranch', { count: data.hiddenDescendantCount })}
            title={t('generations.hiddenDescendants', { count: data.hiddenDescendantCount })}
          >
            <ChevronsDown className="w-3 h-3" aria-hidden="true" />
            {data.hiddenDescendantCount}
          </button>
        )}

      {/* Context menu */}
      {showContextMenu && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 bg-transparent cursor-default border-none p-0 m-0 outline-hidden"
            onClick={() => setShowContextMenu(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
                setShowContextMenu(false);
              }
            }}
            aria-label="Close context menu"
            tabIndex={0}
          />
          <div className="absolute top-full right-0 mt-2 w-48 bg-white border border-gray-200 rounded-lg shadow-lg z-50 py-2">
            <button
              onClick={() => {
                onEdit(member);
                setShowContextMenu(false);
              }}
              className="w-full text-left px-4 py-2 text-sm hover:bg-gray-50 transition-colors flex items-center space-x-2"
            >
              <Edit className="w-4 h-4" />
              <span>Edit Profile</span>
            </button>
            
            <button
              onClick={() => {
                onAddChild(member.id);
                setShowContextMenu(false);
              }}
              className="w-full text-left px-4 py-2 text-sm hover:bg-gray-50 transition-colors flex items-center space-x-2"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add Child</span>
            </button>
            
            <button
              onClick={() => {
                onAddSpouse(member.id);
                setShowContextMenu(false);
              }}
              className="w-full text-left px-4 py-2 text-sm hover:bg-gray-50 transition-colors flex items-center space-x-2"
            >
              <Heart className="w-4 h-4" />
              <span>Add Spouse</span>
            </button>
            
            <hr className="my-2" />
            
            <button
              onClick={() => {
                if (confirm('Are you sure you want to delete this family member?')) {
                  onDelete?.(member.id);
                }
                setShowContextMenu(false);
              }}
              className="w-full text-left px-4 py-2 text-sm hover:bg-red-50 text-red-600 transition-colors flex items-center space-x-2"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
});

FamilyMemberNode.displayName = 'FamilyMemberNode';