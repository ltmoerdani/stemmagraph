import React, { memo } from 'react';
import type { FamilyMember } from '../../types/family';
import { useFamilyStore } from '../../store/familyStore';

interface MemberCardProps {
  member: FamilyMember;
  position: { x: number; y: number };
  isSelected?: boolean;
  showConnections?: boolean;
  size?: 'small' | 'medium' | 'large';
}

const MemberCardImpl: React.FC<MemberCardProps> = ({ 
  member, 
  position, 
  isSelected = false,
  showConnections = true,
  size = 'medium'
}) => {
  // The selected member id from the store is used to highlight the card; the
  // selection action still goes through setSelectedMember.
  const selectedMemberId = useFamilyStore((s) => s.selectedMember?.id ?? null);
  const setSelectedMember = useFamilyStore((s) => s.setSelectedMember);

  const handleClick = () => {
    setSelectedMember(member);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleClick();
    }
  };

  const getBirthYear = () => {
    return new Date(member.birthDate ?? '').getFullYear();
  };

  const getDeathYear = () => {
    return member.deathDate ? new Date(member.deathDate).getFullYear() : null;
  };

  const getYearDisplay = () => {
    const birthYear = getBirthYear();
    const deathYear = getDeathYear();
    
    if (deathYear) {
      return `(${birthYear}-${deathYear})`;
    }
    return `(${birthYear})`;
  };

  const calculateAge = () => {
    const birthYear = getBirthYear();
    const currentYear = member.isAlive ? new Date().getFullYear() : (getDeathYear() ?? new Date().getFullYear());
    return currentYear - birthYear;
  };

  // Consistent card sizing
  const getCardSize = () => {
    switch (size) {
      case 'small':
        return { width: 'w-32', height: 'h-40', photo: 'w-12 h-12', text: 'text-xs' };
      case 'large':
        return { width: 'w-48', height: 'h-56', photo: 'w-24 h-24', text: 'text-sm' };
      default:
        return { width: 'w-40', height: 'h-48', photo: 'w-16 h-16', text: 'text-sm' };
    }
  };

  const cardSize = getCardSize();

  const getBorderColor = () => {
    if (!member.isAlive) return 'border-gray-400';
    if (isSelected || selectedMemberId === member.id) {
      return member.gender === 'male' ? 'border-blue-500' : 'border-pink-500';
    }
    return member.gender === 'male' ? 'border-blue-200' : 'border-pink-200';
  };

  const getBackgroundColor = () => {
    if (!member.isAlive) return 'bg-gray-50';
    if (isSelected || selectedMemberId === member.id) {
      return member.gender === 'male' ? 'bg-blue-50' : 'bg-pink-50';
    }
    return 'bg-white';
  };

  const getPhotoBackgroundColor = () => {
    return member.gender === 'male' ? 'bg-blue-400' : 'bg-pink-400';
  };

  const getGenerationBadgeColor = () => {
    return member.gender === 'male' ? 'bg-blue-500' : 'bg-pink-500';
  };

  const getAriaLabel = () => {
    const professionText = member.profession ? `, ${member.profession}` : '';
    const statusText = member.isAlive ? 'living' : 'deceased';
    return `Family member ${member.name}, ${calculateAge()} years, ${statusText}, generation ${member.generation}${professionText}`;
  };

  const currentlySelected = selectedMemberId === member.id;

  return (
    <div
      className={`absolute transition-all duration-200 transform hover:scale-105 hover:z-10 ${
        currentlySelected ? 'z-20 scale-105' : ''
      }`}
      style={{
        left: position.x,
        top: position.y,
        transform: `translate(-50%, -50%)`,
      }}
    >
      <button
        type="button"
        className={`${cardSize.width} ${cardSize.height} ${getBackgroundColor()} rounded-xl shadow-md hover:shadow-lg border-2 focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200 ${
          getBorderColor()
        } ${
          currentlySelected ? 'shadow-lg ring-2 ring-blue-400' : ''
        } ${
          !member.isAlive ? 'opacity-75' : ''
        } relative overflow-hidden`}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        aria-label={getAriaLabel()}
        aria-pressed={currentlySelected}
      >
        {/* Generation Badge - Moved to top left corner */}
        <div className="absolute -top-2 -left-2">
          <div className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center text-white shadow-xs ${
            getGenerationBadgeColor()
          }`}>
            {member.generation}
          </div>
        </div>

        {/* Status Indicators - Keep in top right */}
        <div className="absolute -top-2 -right-2 flex space-x-1 z-10">
          {member.maritalStatus === 'married' && (
            <div className="w-5 h-5 bg-yellow-400 rounded-full border-2 border-white flex items-center justify-center shadow-xs">
              <span className="text-xs" aria-hidden="true">💍</span>
            </div>
          )}
          {!member.isAlive && (
            <div className="w-5 h-5 bg-gray-600 rounded-full border-2 border-white flex items-center justify-center shadow-xs">
              <span className="text-xs text-white" aria-hidden="true">✕</span>
            </div>
          )}
        </div>

        {/* Photo */}
        <div className="p-4 pb-2">
          <div className={`${cardSize.photo} mx-auto rounded-full overflow-hidden bg-gray-200 shadow-xs`}>
            {member.photoUrl ? (
              <img
                src={member.photoUrl}
                alt={member.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div 
                className={`w-full h-full flex items-center justify-center text-white text-lg font-bold ${
                  getPhotoBackgroundColor()
                }`}
              >
                {member.name.charAt(0)}
              </div>
            )}
          </div>
        </div>

        {/* Info - Updated layout like image */}
        <div className="px-3 pb-4 text-center">
          {/* Nickname first (if exists) */}
          {member.nickname && (
            <p className="text-xs text-gray-500 mb-1 italic">
              ({member.nickname})
            </p>
          )}
          
          {/* Full name */}
          <h3 className={`font-bold text-gray-900 ${cardSize.text} leading-tight mb-1 truncate`}>
            {member.name}
          </h3>
          
          {/* Birth year and age */}
          <div className="space-y-0.5">
            <p className="text-xs text-gray-600">
              {getYearDisplay()}
            </p>
            <p className="text-xs text-gray-500">
              {calculateAge()} tahun
            </p>
          </div>
          
          {/* Profession (if exists and space allows) */}
          {member.profession && size !== 'small' && (
            <p className="text-xs text-gray-500 mt-1 truncate">
              {member.profession}
            </p>
          )}
        </div>

        {/* Connection Points for Lines */}
        {showConnections && (
          <>
            {/* Top connection point (for parents) */}
            <div className="absolute -top-1 left-1/2 transform -translate-x-1/2 w-3 h-3 bg-gray-300 rounded-full opacity-0 group-hover:opacity-100 transition-opacity border-2 border-white" />
            
            {/* Bottom connection point (for children) */}
            <div className="absolute -bottom-1 left-1/2 transform -translate-x-1/2 w-3 h-3 bg-gray-300 rounded-full opacity-0 group-hover:opacity-100 transition-opacity border-2 border-white" />
            
            {/* Left connection point (for spouse/siblings) */}
            <div className="absolute top-1/2 -left-1 transform -translate-y-1/2 w-3 h-3 bg-gray-300 rounded-full opacity-0 group-hover:opacity-100 transition-opacity border-2 border-white" />
            
            {/* Right connection point (for spouse/siblings) */}
            <div className="absolute top-1/2 -right-1 transform -translate-y-1/2 w-3 h-3 bg-gray-300 rounded-full opacity-0 group-hover:opacity-100 transition-opacity border-2 border-white" />
          </>
        )}
      </button>
    </div>
  );
};
// v446 M-01: cards are wrapped in memo so a change to one card does not
// trigger a re-render of every card in the canvas.
export const MemberCard = memo(MemberCardImpl);
MemberCard.displayName = 'MemberCard';
