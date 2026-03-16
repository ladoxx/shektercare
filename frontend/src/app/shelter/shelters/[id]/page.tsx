'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { sheltersApi, sectionsApi, cagesApi } from '@/lib/api';
import { Shelter, Cage } from '@/types';
import CageGrid from '@/components/shelter/CageGrid';
import DogModal from '@/components/shelter/DogModal';
import CageModal from '@/components/shelter/CageModal';
import Modal from '@/components/ui/Modal';
import DogForm from '@/components/shelter/DogForm';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { useAuth } from '@/lib/auth';
import { UserRole } from '@/types';
import {
  Building2, MapPin, Users, PawPrint, Plus, Grid3X3,
  ChevronDown, ChevronUp, Trash2, Edit3, Check, X, Layers,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import toast from 'react-hot-toast';

export default function ShelterDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [shelter, setShelter] = useState<Shelter | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedSection, setExpandedSection] = useState<string | null>(null);
  const [selectedCage, setSelectedCage] = useState<Cage | null>(null);
  const [selectedDogId, setSelectedDogId] = useState<string | null>(null);
  const [showDogModal, setShowDogModal] = useState(false);
  const [showCageModal, setShowCageModal] = useState(false);
  const [showAddDogModal, setShowAddDogModal] = useState(false);
  const [gridKey, setGridKey] = useState(0);

  // Section management state
  const [showAddSection, setShowAddSection] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');
  const [newSectionDesc, setNewSectionDesc] = useState('');
  const [isSavingSection, setIsSavingSection] = useState(false);
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [editSectionName, setEditSectionName] = useState('');

  // Cage add state (per section)
  const [addingCagesForSection, setAddingCagesForSection] = useState<string | null>(null);
  const [cageCount, setCageCount] = useState('10');
  const [cageStartNum, setCageStartNum] = useState('1');
  const [isSavingCages, setIsSavingCages] = useState(false);

  const isAdmin = user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.SHELTER_ADMIN;
  const canManage = isAdmin || user?.role === UserRole.SHELTER_MANAGER;

  const load = useCallback(async () => {
    try {
      const data = await sheltersApi.getById(id);
      setShelter(data);
      if (data.sections?.length > 0 && !expandedSection) {
        setExpandedSection(data.sections[0].id);
      }
    } catch {
      toast.error('보호소 정보를 불러오는데 실패했습니다.');
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [id]);

  const handleAddSection = async () => {
    if (!newSectionName.trim()) return;
    setIsSavingSection(true);
    try {
      const section = await sectionsApi.create({
        shelterId: id,
        name: newSectionName.trim(),
        description: newSectionDesc.trim() || undefined,
        order: (shelter?.sections?.length || 0),
      });
      toast.success('구역이 추가되었습니다.');
      setNewSectionName('');
      setNewSectionDesc('');
      setShowAddSection(false);
      setExpandedSection(section.id);
      load();
    } catch {
      toast.error('구역 추가에 실패했습니다.');
    } finally {
      setIsSavingSection(false);
    }
  };

  const handleDeleteSection = async (sectionId: string, sectionName: string) => {
    if (!confirm(`"${sectionName}" 구역을 삭제하시겠습니까?\n내부 케이지와 강아지 정보도 모두 삭제됩니다.`)) return;
    try {
      await sectionsApi.delete(sectionId);
      toast.success('구역이 삭제되었습니다.');
      if (expandedSection === sectionId) setExpandedSection(null);
      load();
    } catch {
      toast.error('구역 삭제에 실패했습니다. 강아지가 있는 구역은 먼저 강아지를 이동해주세요.');
    }
  };

  const handleUpdateSection = async (sectionId: string) => {
    if (!editSectionName.trim()) return;
    try {
      await sectionsApi.update(sectionId, { name: editSectionName.trim() });
      toast.success('구역 이름이 수정되었습니다.');
      setEditingSectionId(null);
      load();
    } catch {
      toast.error('수정에 실패했습니다.');
    }
  };

  const handleAddCages = async (sectionId: string) => {
    const count = parseInt(cageCount);
    const startNum = parseInt(cageStartNum);
    if (!count || count < 1 || count > 100) {
      toast.error('1~100 사이의 숫자를 입력하세요.');
      return;
    }
    setIsSavingCages(true);
    try {
      for (let i = 0; i < count; i++) {
        await cagesApi.create({ sectionId, number: startNum + i });
      }
      toast.success(`${count}개의 케이지가 추가되었습니다.`);
      setAddingCagesForSection(null);
      setCageCount('10');
      setCageStartNum('1');
      setGridKey(k => k + 1);
      load();
    } catch {
      toast.error('케이지 추가에 실패했습니다.');
    } finally {
      setIsSavingCages(false);
    }
  };

  const handleCageClick = (cage: Cage) => {
    setSelectedCage(cage);
    setShowCageModal(true);
  };

  const handleDogClick = (dogId: string) => {
    setSelectedDogId(dogId);
    setShowCageModal(false);
    setShowDogModal(true);
  };

  const handleUpdate = () => {
    setGridKey(k => k + 1);
    load();
  };

  const activeSectionForDogAdd = shelter?.sections?.find(s => s.id === expandedSection);

  if (isLoading) {
    return <div className="flex items-center justify-center py-20"><LoadingSpinner size="lg" text="로딩 중..." /></div>;
  }

  if (!shelter) {
    return <div className="text-center py-20 text-gray-400">보호소를 찾을 수 없습니다.</div>;
  }

  const totalCages = shelter.sections?.reduce((a, s) => a + (s.cages?.length || 0), 0) || 0;
  const occupiedCages = shelter.sections?.reduce((a, s) => a + (s.cages?.filter(c => c.status === 'OCCUPIED').length || 0), 0) || 0;

  return (
    <div className="space-y-5">
      {/* Shelter Info Header */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-korean-100 rounded-2xl flex items-center justify-center">
              <Building2 className="w-7 h-7 text-korean-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{shelter.name}</h1>
              {shelter.address && (
                <p className="text-gray-500 text-sm flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3.5 h-3.5" />{shelter.address}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {shelter.manager && (
              <div className="flex items-center gap-2 bg-gray-50 rounded-xl px-3 py-2">
                <Users className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-600">담당자: {shelter.manager.name}</span>
              </div>
            )}
            {canManage && (
              <Button onClick={() => setShowAddDogModal(true)}>
                <Plus className="w-4 h-4" />강아지 추가
              </Button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5">
          <div className="bg-gray-50 rounded-xl p-3 text-center">
            <p className="text-2xl font-bold text-gray-900">{shelter._count?.dogs || 0}</p>
            <p className="text-xs text-gray-500 mt-0.5">전체 강아지</p>
          </div>
          <div className="bg-blue-50 rounded-xl p-3 text-center">
            <p className="text-2xl font-bold text-blue-700">{shelter.sections?.length || 0}</p>
            <p className="text-xs text-blue-500 mt-0.5">구역 수</p>
          </div>
          <div className="bg-green-50 rounded-xl p-3 text-center">
            <p className="text-2xl font-bold text-green-700">{totalCages}</p>
            <p className="text-xs text-green-600 mt-0.5">전체 케이지</p>
          </div>
          <div className="bg-korean-50 rounded-xl p-3 text-center">
            <p className="text-2xl font-bold text-korean-700">{occupiedCages}</p>
            <p className="text-xs text-korean-600 mt-0.5">사용 중</p>
          </div>
        </div>
      </div>

      {/* Sections */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-korean-600" />
            구역 관리
          </h2>
          {canManage && (
            <Button size="sm" variant="outline" onClick={() => setShowAddSection(true)}>
              <Plus className="w-3.5 h-3.5" />새 구역 추가
            </Button>
          )}
        </div>

        {/* Add Section Form */}
        {showAddSection && (
          <div className="bg-korean-50 border border-korean-200 rounded-2xl p-4 space-y-3">
            <h3 className="font-medium text-korean-800">새 구역 추가</h3>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="구역 이름 *"
                placeholder="예: A동, 1구역"
                value={newSectionName}
                onChange={e => setNewSectionName(e.target.value)}
              />
              <Input
                label="설명 (선택)"
                placeholder="예: 소형견 구역"
                value={newSectionDesc}
                onChange={e => setNewSectionDesc(e.target.value)}
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="ghost" size="sm" onClick={() => { setShowAddSection(false); setNewSectionName(''); setNewSectionDesc(''); }}>
                취소
              </Button>
              <Button size="sm" loading={isSavingSection} onClick={handleAddSection} disabled={!newSectionName.trim()}>
                <Check className="w-3.5 h-3.5" />추가
              </Button>
            </div>
          </div>
        )}

        {shelter.sections?.length === 0 && (
          <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center text-gray-400">
            <Grid3X3 className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="text-sm">구역이 없습니다. "새 구역 추가"를 눌러 구역을 만들어보세요.</p>
          </div>
        )}

        {shelter.sections?.map(section => {
          const sectionCages = section.cages || [];
          const secOccupied = sectionCages.filter(c => c.status === 'OCCUPIED').length;
          const secEmpty = sectionCages.filter(c => c.status === 'EMPTY').length;
          const secHospital = sectionCages.filter(c => c.status === 'HOSPITAL').length;
          const isExpanded = expandedSection === section.id;
          const isEditingThis = editingSectionId === section.id;
          const isAddingCagesHere = addingCagesForSection === section.id;

          return (
            <div key={section.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              {/* Section Header */}
              <div className="px-5 py-4 flex items-center gap-3">
                <button
                  className="flex-1 flex items-center gap-3 text-left"
                  onClick={() => setExpandedSection(isExpanded ? null : section.id)}
                >
                  <div className="w-9 h-9 bg-korean-100 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Grid3X3 className="w-4 h-4 text-korean-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    {isEditingThis ? (
                      <input
                        className="text-base font-semibold text-gray-900 bg-transparent border-b border-korean-400 outline-none w-40"
                        value={editSectionName}
                        onChange={e => setEditSectionName(e.target.value)}
                        onClick={e => e.stopPropagation()}
                        autoFocus
                      />
                    ) : (
                      <span className="text-base font-semibold text-gray-900">{section.name}</span>
                    )}
                    {section.description && (
                      <p className="text-xs text-gray-400">{section.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs mr-3">
                    <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded-full">사용 {secOccupied}</span>
                    <span className="bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">빈 {secEmpty}</span>
                    {secHospital > 0 && <span className="bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full">병원 {secHospital}</span>}
                    <span className="text-gray-400">/ {sectionCages.length}개</span>
                  </div>
                  {isExpanded ? <ChevronUp className="w-4 h-4 text-gray-400 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />}
                </button>

                {/* Section action buttons */}
                {canManage && (
                  <div className="flex items-center gap-1 flex-shrink-0" onClick={e => e.stopPropagation()}>
                    {isEditingThis ? (
                      <>
                        <button
                          className="p-1.5 rounded-lg text-korean-600 hover:bg-korean-50"
                          onClick={() => handleUpdateSection(section.id)}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100"
                          onClick={() => setEditingSectionId(null)}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                          title="케이지 추가"
                          onClick={() => {
                            setAddingCagesForSection(isAddingCagesHere ? null : section.id);
                            setExpandedSection(section.id);
                          }}
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                        <button
                          className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                          title="구역 이름 수정"
                          onClick={() => { setEditingSectionId(section.id); setEditSectionName(section.name); }}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {isAdmin && (
                          <button
                            className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-500"
                            title="구역 삭제"
                            onClick={() => handleDeleteSection(section.id, section.name)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Add Cages Form (inline) */}
              {isAddingCagesHere && (
                <div className="mx-5 mb-4 bg-blue-50 border border-blue-200 rounded-xl p-4">
                  <p className="text-sm font-medium text-blue-800 mb-3">케이지 추가</p>
                  <div className="flex items-end gap-3 flex-wrap">
                    <div className="w-28">
                      <label className="block text-xs font-medium text-gray-700 mb-1">시작 번호</label>
                      <input
                        type="number"
                        min="1"
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                        value={cageStartNum}
                        onChange={e => setCageStartNum(e.target.value)}
                      />
                    </div>
                    <div className="w-28">
                      <label className="block text-xs font-medium text-gray-700 mb-1">추가 개수</label>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                        value={cageCount}
                        onChange={e => setCageCount(e.target.value)}
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        loading={isSavingCages}
                        onClick={() => handleAddCages(section.id)}
                        className="bg-blue-600 hover:bg-blue-700"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {cageCount}개 추가
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setAddingCagesForSection(null)}>
                        취소
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* Cage Grid (collapsible) */}
              {isExpanded && (
                <div className="border-t border-gray-50 p-5">
                  {sectionCages.length === 0 ? (
                    <div className="text-center py-8 text-gray-400">
                      <Grid3X3 className="w-8 h-8 mx-auto mb-2 opacity-30" />
                      <p className="text-sm">케이지가 없습니다.</p>
                      {canManage && (
                        <button
                          className="mt-2 text-xs text-korean-600 hover:underline"
                          onClick={() => setAddingCagesForSection(section.id)}
                        >
                          + 케이지 추가하기
                        </button>
                      )}
                    </div>
                  ) : (
                    <CageGrid
                      key={`${section.id}-${gridKey}`}
                      sectionId={section.id}
                      onCageClick={handleCageClick}
                    />
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Dog Modal */}
      <DogModal
        dogId={selectedDogId}
        isOpen={showDogModal}
        onClose={() => { setShowDogModal(false); setSelectedDogId(null); }}
        onUpdate={handleUpdate}
      />

      {/* Cage Modal */}
      <CageModal
        cage={selectedCage}
        isOpen={showCageModal}
        onClose={() => { setShowCageModal(false); setSelectedCage(null); }}
        onUpdate={handleUpdate}
        onDogClick={handleDogClick}
      />

      {/* Add Dog Modal */}
      <Modal
        isOpen={showAddDogModal}
        onClose={() => setShowAddDogModal(false)}
        title="강아지 새 등록"
        size="2xl"
      >
        <DogForm
          onSuccess={() => { setShowAddDogModal(false); handleUpdate(); }}
          onCancel={() => setShowAddDogModal(false)}
          defaultShelterId={shelter.id}
          defaultSectionId={activeSectionForDogAdd?.id || undefined}
        />
      </Modal>
    </div>
  );
}
