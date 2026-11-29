import React, { useState } from 'react';
import { X, Phone, Mail, MapPin, Calendar, Briefcase, GraduationCap, Heart, MessageCircle, Edit } from 'lucide-react';
import { useFamilyStore } from '../../store/familyStore';
import { UnifiedMemberModal } from '../Forms/UnifiedMemberModal';
import { MemberDetailSidebarKinship } from './MemberDetailSidebarKinship';
import { AssociationEditor } from './AssociationEditor';
import { MemberAuthPhoto } from './MemberAuthPhoto';
import { MemberPhotoControls } from './MemberPhotoControls';
import { CommentsSection } from './CommentsSection';

export const MemberDetailSidebar: React.FC = () => {
  const { selectedMember, setSelectedMember, updateMember } = useFamilyStore();
  const [showEditModal, setShowEditModal] = useState(false);

  if (!selectedMember) return null;

  const calculateAge = (birthDate: string, deathDate?: string) => {
    const birth = new Date(birthDate);
    const end = deathDate ? new Date(deathDate) : new Date();
    return end.getFullYear() - birth.getFullYear();
  };

  const handleClose = () => {
    setSelectedMember(null);
  };

  const handleEdit = () => {
    setShowEditModal(true);
  };

  return (
    <>
      <div className="w-80 bg-white border-l border-gray-200 p-6 overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-gray-900">Member Details</h2>
          <div className="flex items-center space-x-2">
            <button
              onClick={handleEdit}
              className="p-2 rounded-md hover:bg-gray-100 text-gray-600 hover:text-gray-800"
              title="Edit"
            >
              <Edit className="w-4 h-4" />
            </button>
            <button
              onClick={handleClose}
              className="p-2 rounded-md hover:bg-gray-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Profile Photo */}
        <div className="text-center mb-6">
          <div className="w-32 h-32 mx-auto mb-4 rounded-full overflow-hidden bg-gray-200">
            <MemberAuthPhoto
              memberId={selectedMember.id}
              photoUrl={selectedMember.photoUrl}
              name={selectedMember.name}
            />
          </div>
          <MemberPhotoControls
            memberId={selectedMember.id}
            hasPhoto={Boolean(selectedMember.photoUrl)}
            onUpdated={(url) => {
              if (selectedMember === null) return;
              const next = { ...selectedMember, photoUrl: url ?? undefined };
              setSelectedMember(next);
              void updateMember(selectedMember.id, { photoUrl: url ?? undefined });
            }}
          />
          <h3 className="text-2xl font-bold text-gray-900">{selectedMember.name}</h3>
          {selectedMember.nickname && (
            <p className="text-gray-600">"{selectedMember.nickname}"</p>
          )}
          {selectedMember.marga && (
            <p className="text-gray-600">{selectedMember.marga}</p>
          )}
        </div>

        {/* Basic Information */}
        <div className="space-y-4 mb-8">
          <div className="flex items-center space-x-3">
            <Calendar className="w-5 h-5 text-gray-400" />
            <div>
              <p className="text-sm text-gray-600">Birth Date</p>
              <p className="font-medium">
                {new Date(selectedMember.birthDate ?? '').toLocaleDateString('en-US', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric'
                })}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <Calendar className="w-5 h-5 text-gray-400" />
            <div>
              <p className="text-sm text-gray-600">Age</p>
              <p className="font-medium">
                {calculateAge(selectedMember.birthDate ?? '', selectedMember.deathDate)} years
                {!selectedMember.isAlive && ' (dec.)'}
              </p>
            </div>
          </div>

          {selectedMember.birthPlace && (
            <div className="flex items-center space-x-3">
              <MapPin className="w-5 h-5 text-gray-400" />
              <div>
                <p className="text-sm text-gray-600">Birth Place</p>
                <p className="font-medium">{selectedMember.birthPlace}</p>
              </div>
            </div>
          )}

          {selectedMember.currentLocation && (
            <div className="flex items-center space-x-3">
              <MapPin className="w-5 h-5 text-gray-400" />
              <div>
                <p className="text-sm text-gray-600">Current Location</p>
                <p className="font-medium">{selectedMember.currentLocation}</p>
              </div>
            </div>
          )}

          {selectedMember.profession && (
            <div className="flex items-center space-x-3">
              <Briefcase className="w-5 h-5 text-gray-400" />
              <div>
                <p className="text-sm text-gray-600">Profession</p>
                <p className="font-medium">{selectedMember.profession}</p>
              </div>
            </div>
          )}

          {selectedMember.education && (
            <div className="flex items-center space-x-3">
              <GraduationCap className="w-5 h-5 text-gray-400" />
              <div>
                <p className="text-sm text-gray-600">Education</p>
                <p className="font-medium">{selectedMember.education}</p>
              </div>
            </div>
          )}

          <div className="flex items-center space-x-3">
            <Heart className="w-5 h-5 text-gray-400" />
            <div>
              <p className="text-sm text-gray-600">Marital Status</p>
              <p className="font-medium">
                {selectedMember.maritalStatus === 'married' && 'Married'}
                {selectedMember.maritalStatus === 'single' && 'Single'}
                {selectedMember.maritalStatus === 'divorced' && 'Divorced'}
                {selectedMember.maritalStatus === 'widowed' && 'Widowed'}
              </p>
            </div>
          </div>
        </div>

        {selectedMember.id && <CommentsSection key={selectedMember.id} memberId={selectedMember.id} />}

        <MemberDetailSidebarKinship />

        <AssociationEditor member={selectedMember} />

        {/* Contact Information */}
        {(selectedMember.phone || selectedMember.email) && (
          <div className="mb-8">
            <h4 className="text-lg font-semibold text-gray-900 mb-4">Contact</h4>
            <div className="space-y-3">
              {selectedMember.phone && (
                <div className="flex items-center space-x-3">
                  <Phone className="w-5 h-5 text-gray-400" />
                  <span className="text-sm">{selectedMember.phone}</span>
                </div>
              )}
              {selectedMember.email && (
                <div className="flex items-center space-x-3">
                  <Mail className="w-5 h-5 text-gray-400" />
                  <span className="text-sm">{selectedMember.email}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-3">
          <button 
            onClick={handleEdit}
            className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
          >
            Edit Profile
          </button>
          
          {selectedMember.phone && (
            <button className="w-full px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors flex items-center justify-center space-x-2">
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </button>
          )}
          
          {selectedMember.email && (
            <button className="w-full px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 transition-colors flex items-center justify-center space-x-2">
              <Mail className="w-4 h-4" />
              <span>Email</span>
            </button>
          )}
          
          <button className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition-colors">
            Share Profile
          </button>
        </div>
      </div>

      <UnifiedMemberModal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        editingMember={selectedMember}
      />
    </>
  );
};