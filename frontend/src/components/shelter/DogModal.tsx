'use client';

import React, { useState, useEffect } from 'react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Badge from '@/components/ui/Badge';
import { Dog } from '@/types';
import { dogsApi, uploadApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { usePermissions } from '@/hooks/usePermission';
import { cn, getDogStatusText, getDogStatusColor, formatDate, getGenderText } from '@/lib/utils';
import { PawPrint, Camera, Stethoscope, RotateCcw, Heart, Trash2, Edit3, Save, Clock, ArrowRightLeft, LayoutGrid, FileSpreadsheet, Skull } from 'lucide-react';
import { sheltersApi, sectionsApi, cagesApi } from '@/lib/api';
import toast from 'react-hot-toast';
import { exportDogCard, exportDogCardPdf } from '@/lib/excel';
import QRCode from 'qrcode';

interface DogModalProps {
  dogId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdate?: () => void;
}

function getUploadsBase(): string {
  return '';
}

const statusColorMap: Record<string, 'green' | 'orange' | 'yellow' | 'blue' | 'purple' | 'red' | 'gray'> = {
  IN_SHELTER: 'green',
  HOSPITAL: 'orange',
  TREATMENT: 'yellow',
  RETURNED: 'blue',
  ADOPTED: 'purple',
  QUARANTINE: 'red',
  FOSTER: 'blue',
  DECEASED: 'gray',
};

export default function DogModal({ dogId, isOpen, onClose, onUpdate }: DogModalProps) {
  const { user } = useAuth();
  const perms = usePermissions(['dog_edit', 'dog_delete', 'dog_photo', 'cage_transfer', 'cage_status_change', 'hospital_admit', 'hospital_discharge', 'hospital_notes', 'foster_eligible_toggle']);
  const [dog, setDog] = useState<Dog | null>(null);
  const [activeTab, setActiveTab] = useState<'basic' | 'health' | 'history'>('basic');
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formData, setFormData] = useState<Partial<Dog>>({});
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [showHospitalModal, setShowHospitalModal] = useState(false);
  const [showAdoptModal, setShowAdoptModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [hospitalReason, setHospitalReason] = useState('');
  const [hospitalName, setHospitalName] = useState('');
  const [hospitalDept, setHospitalDept] = useState('');
  const [adopterName, setAdopterName] = useState('');
  const [adopterContact, setAdopterContact] = useState('');
  // Transfer state (다른 보호소 이동)
  const [transferShelters, setTransferShelters] = useState<any[]>([]);
  const [transferSections, setTransferSections] = useState<any[]>([]);
  const [transferCages, setTransferCages] = useState<any[]>([]);
  const [transferShelterId, setTransferShelterId] = useState('');
  const [transferSectionId, setTransferSectionId] = useState('');
  const [transferCageId, setTransferCageId] = useState('');
  const [isTransferring, setIsTransferring] = useState(false);
  // Deceased state
  const [showDeceasedModal, setShowDeceasedModal] = useState(false);
  const [deceasedReason, setDeceasedReason] = useState('');
  const [deceasedNotes, setDeceasedNotes] = useState('');
  const [deceasedDate, setDeceasedDate] = useState('');
  const [isProcessingDeceased, setIsProcessingDeceased] = useState(false);
  // Unadopt return state
  const [showUnadoptModal, setShowUnadoptModal] = useState(false);
  const [unadoptSections, setUnadoptSections] = useState<any[]>([]);
  const [unadoptCages, setUnadoptCages] = useState<any[]>([]);
  const [unadoptSectionId, setUnadoptSectionId] = useState('');
  const [unadoptCageId, setUnadoptCageId] = useState('');
  const [isUnadopting, setIsUnadopting] = useState(false);
  // Cage reassign state (같은 보호소 내 구역/케이지 변경)
  const [showCageChangeModal, setShowCageChangeModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [isRotating, setIsRotating] = useState(false);
  const [photoCacheBust, setPhotoCacheBust] = useState(0);
  const [dogShareUrl, setDogShareUrl] = useState<string>('');
  const [linkCopied, setLinkCopied] = useState(false);
  const [cageChangeSections, setCageChangeSections] = useState<any[]>([]);
  const [cageChangeCages, setCageChangeCages] = useState<any[]>([]);
  const [cageChangeSectionId, setCageChangeSectionId] = useState('');
  const [cageChangeCageId, setCageChangeCageId] = useState('');
  const [isSavingCageChange, setIsSavingCageChange] = useState(false);

  useEffect(() => {
    if (dogId && isOpen) {
      loadDog();
    }
  }, [dogId, isOpen]);

  const loadDog = async () => {
    if (!dogId) return;
    setIsLoading(true);
    try {
      const data = await dogsApi.getById(dogId);
      setDog(data);
      setFormData(data);
    } catch (error) {
      toast.error('강아지 정보를 불러오는데 실패했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    if (!dog) return;
    setIsSaving(true);
    try {
      await dogsApi.update(dog.id, formData);
      toast.success('저장되었습니다.');
      setIsEditing(false);
      loadDog();
      onUpdate?.();
    } catch {
      toast.error('저장에 실패했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await uploadApi.uploadImage(file);
      setFormData(prev => ({ ...prev, photo: result.url }));
      toast.success('사진이 업로드되었습니다.');
    } catch {
      toast.error('사진 업로드에 실패했습니다.');
    }
  };

  const handleHospital = async () => {
    if (!dog) return;
    try {
      await dogsApi.sendToHospital(dog.id, { reason: hospitalReason, hospitalName, department: hospitalDept });
      toast.success('병원으로 이동했습니다.');
      setShowHospitalModal(false);
      setHospitalReason('');
      setHospitalName('');
      setHospitalDept('');
      loadDog();
      onUpdate?.();
    } catch {
      toast.error('병원 이동에 실패했습니다.');
    }
  };

  const handleReturn = async () => {
    if (!dog) return;
    try {
      await dogsApi.returnFromHospital(dog.id, { notes: '보호소 복귀' });
      toast.success('보호소로 복귀했습니다.');
      loadDog();
      onUpdate?.();
    } catch {
      toast.error('복귀 처리에 실패했습니다.');
    }
  };

  const openCageChangeModal = async () => {
    if (!dog) return;
    try {
      const sections = await sectionsApi.getByShelter(dog.shelterId);
      setCageChangeSections(sections);
      const initialSectionId = dog.sectionId || '';
      setCageChangeSectionId(initialSectionId);
      setCageChangeCageId(dog.cageId || '');
      if (initialSectionId) {
        const cages = await cagesApi.getBySection(initialSectionId);
        // Show empty cages + current cage
        setCageChangeCages(cages.filter((c: any) =>
          c.id === dog.cageId ||
          c.status === 'EMPTY' ||
          (c.status === 'OCCUPIED' && (c.dogs ?? (c.dog ? [c.dog] : [])).length < (c.capacity ?? 1))
        ));
      } else {
        setCageChangeCages([]);
      }
      setShowCageChangeModal(true);
    } catch {
      toast.error('구역 정보를 불러오는데 실패했습니다.');
    }
  };

  const handleCageChangeSectionSelect = async (sectionId: string) => {
    setCageChangeSectionId(sectionId);
    setCageChangeCageId('');
    if (!sectionId) { setCageChangeCages([]); return; }
    try {
      const cages = await cagesApi.getBySection(sectionId);
      setCageChangeCages(cages.filter((c: any) =>
        c.id === dog?.cageId ||
        c.status === 'EMPTY' ||
        (c.status === 'OCCUPIED' && (c.dogs ?? (c.dog ? [c.dog] : [])).length < (c.capacity ?? 1))
      ));
    } catch {
      toast.error('케이지 목록을 불러오는데 실패했습니다.');
    }
  };

  const handleSaveCageChange = async () => {
    if (!dog) return;
    setIsSavingCageChange(true);
    try {
      // Use transfer endpoint with same shelter
      await dogsApi.transfer(dog.id, {
        newShelterId: dog.shelterId,
        newSectionId: cageChangeSectionId || undefined,
        newCageId: cageChangeCageId || undefined,
      });
      toast.success('구역/케이지가 변경되었습니다.');
      setShowCageChangeModal(false);
      loadDog();
      onUpdate?.();
    } catch {
      toast.error('변경에 실패했습니다.');
    } finally {
      setIsSavingCageChange(false);
    }
  };

  const openUnadoptModal = async () => {
    if (!dog) return;
    try {
      const sections = await sectionsApi.getByShelter(dog.shelterId);
      setUnadoptSections(sections);
      setUnadoptCages([]);
      setUnadoptSectionId('');
      setUnadoptCageId('');
      setShowUnadoptModal(true);
    } catch {
      toast.error('구역 정보를 불러오는데 실패했습니다.');
    }
  };

  const handleUnadoptSectionChange = async (sectionId: string) => {
    setUnadoptSectionId(sectionId);
    setUnadoptCageId('');
    if (!sectionId) { setUnadoptCages([]); return; }
    try {
      const cages = await cagesApi.getBySection(sectionId);
      setUnadoptCages(cages.filter((c: any) =>
        c.status === 'EMPTY' ||
        (c.status === 'OCCUPIED' && (c.dogs ?? (c.dog ? [c.dog] : [])).length < (c.capacity ?? 1))
      ));
    } catch {
      toast.error('케이지 목록을 불러오는데 실패했습니다.');
    }
  };

  const handleUnadopt = async () => {
    if (!dog) return;
    setIsUnadopting(true);
    try {
      await dogsApi.unadopt(dog.id, { sectionId: unadoptSectionId || undefined, cageId: unadoptCageId || undefined });
      toast.success('입양이 취소되었습니다. 보호소로 복귀했습니다.');
      setShowUnadoptModal(false);
      loadDog();
      onUpdate?.();
    } catch (e: any) {
      toast.error(e.response?.data?.error || '입양 취소에 실패했습니다.');
    } finally {
      setIsUnadopting(false);
    }
  };

  const handleAdopt = async () => {
    if (!dog || !adopterName) return;
    try {
      await dogsApi.adopt(dog.id, { adopterName, adopterContact });
      toast.success('입양 처리가 완료되었습니다.');
      setShowAdoptModal(false);
      loadDog();
      onUpdate?.();
    } catch {
      toast.error('입양 처리에 실패했습니다.');
    }
  };

  const handleToggleFosterEligible = async () => {
    if (!dog) return;
    try {
      await dogsApi.toggleFosterEligible(dog.id, !dog.fosterEligible);
      toast.success(dog.fosterEligible ? '임시 보호 가능 해제되었습니다.' : '임시 보호 가능으로 표시되었습니다.');
      loadDog();
      onUpdate?.();
    } catch {
      toast.error('처리에 실패했습니다.');
    }
  };

  const handleDeceased = async () => {
    if (!dog) return;
    setIsProcessingDeceased(true);
    try {
      await dogsApi.deceased(dog.id, {
        reason: deceasedReason || undefined,
        notes: deceasedNotes || undefined,
        deceasedDate: deceasedDate || undefined,
      });
      toast.success(`${dog.name}의 사망 처리가 완료되었습니다.`);
      setShowDeceasedModal(false);
      setDeceasedReason('');
      setDeceasedNotes('');
      setDeceasedDate('');
      loadDog();
      onUpdate?.();
    } catch (e: any) {
      toast.error(e.response?.data?.error || '사망 처리에 실패했습니다.');
    } finally {
      setIsProcessingDeceased(false);
    }
  };

  const openTransferModal = async () => {
    try {
      const shelters = await sheltersApi.getAll();
      setTransferShelters(shelters);
      setTransferShelterId('');
      setTransferSectionId('');
      setTransferCageId('');
      setTransferSections([]);
      setTransferCages([]);
      setShowTransferModal(true);
    } catch {
      toast.error('보호소 목록을 불러오는데 실패했습니다.');
    }
  };

  const handleTransferShelterChange = async (shelterId: string) => {
    setTransferShelterId(shelterId);
    setTransferSectionId('');
    setTransferCageId('');
    setTransferCages([]);
    if (!shelterId) { setTransferSections([]); return; }
    try {
      const sections = await sectionsApi.getByShelter(shelterId);
      setTransferSections(sections);
    } catch {
      toast.error('구역 목록을 불러오는데 실패했습니다.');
    }
  };

  const handleTransferSectionChange = async (sectionId: string) => {
    setTransferSectionId(sectionId);
    setTransferCageId('');
    if (!sectionId) { setTransferCages([]); return; }
    try {
      const cages = await cagesApi.getBySection(sectionId);
      setTransferCages(cages.filter((c: any) =>
        c.status === 'EMPTY' ||
        (c.status === 'OCCUPIED' && (c.dogs ?? (c.dog ? [c.dog] : [])).length < (c.capacity ?? 1))
      ));
    } catch {
      toast.error('케이지 목록을 불러오는데 실패했습니다.');
    }
  };

  const handleTransfer = async () => {
    if (!dog || !transferShelterId) return;
    setIsTransferring(true);
    try {
      await dogsApi.transfer(dog.id, {
        newShelterId: transferShelterId,
        newSectionId: transferSectionId || undefined,
        newCageId: transferCageId || undefined,
      });
      toast.success('보호소 이동이 완료되었습니다.');
      setShowTransferModal(false);
      loadDog();
      onUpdate?.();
    } catch {
      toast.error('보호소 이동에 실패했습니다.');
    } finally {
      setIsTransferring(false);
    }
  };

  const handleDelete = async () => {
    if (!dog || !confirm('정말로 삭제하시겠습니까?')) return;
    try {
      await dogsApi.delete(dog.id);
      toast.success('삭제되었습니다.');
      onClose();
      onUpdate?.();
    } catch {
      toast.error('삭제에 실패했습니다.');
    }
  };

  const canEdit = perms.dog_edit;
  const canDeceased = user?.role === 'SUPER_ADMIN' || user?.role === 'SHELTER_ADMIN' || user?.role === 'SHELTER_MANAGER';

  const rawPhoto = isEditing ? formData.photo : dog?.photo;
  const photoUrl = rawPhoto
    ? (rawPhoto.startsWith('http') ? rawPhoto : `${getUploadsBase()}${rawPhoto}`) + (photoCacheBust ? `?v=${photoCacheBust}` : '')
    : null;

  if (!isOpen) return null;

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} size="2xl" title="">
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-10 w-10 border-2 border-gray-200 border-t-korean-600" />
          </div>
        ) : dog ? (
          <div className="space-y-4">
            {/* Header — 사진+이름 행 */}
            <div className="flex items-start gap-3 pr-10">
              <div className="relative flex-shrink-0">
                <div
                  className={`w-16 h-16 rounded-2xl overflow-hidden bg-gray-100 ${photoUrl && !isEditing ? 'cursor-zoom-in' : ''}`}
                  onClick={() => { if (photoUrl && !isEditing) setLightboxOpen(true); }}
                >
                  {photoUrl ? (
                    <img src={photoUrl} alt={dog.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-green-50">
                      <PawPrint className="w-8 h-8 text-green-400" />
                    </div>
                  )}
                </div>
                {/* 회전 버튼 — 사진이 있고 편집 중이 아닐 때 */}
                {photoUrl && !isEditing && perms.dog_photo && (
                  <button
                    title="90° 회전"
                    disabled={isRotating}
                    onClick={async () => {
                      const filename = dog.photo?.split('/').pop();
                      if (!filename) return;
                      setIsRotating(true);
                      try {
                        const result = await uploadApi.rotateImage(filename, 90);
                        // 새 URL을 DB에 저장
                        await dogsApi.update(dog.id, { photo: result.url });
                        setPhotoCacheBust(Date.now());
                        await loadDog();
                      } catch {
                        toast.error('회전 실패');
                      } finally {
                        setIsRotating(false);
                      }
                    }}
                    className="absolute -bottom-1 -left-1 bg-white border border-gray-200 shadow text-gray-600 hover:text-korean-600 hover:border-korean-300 rounded-full p-1 transition-colors disabled:opacity-50"
                  >
                    <RotateCcw className={`w-3 h-3 ${isRotating ? 'animate-spin' : ''}`} />
                  </button>
                )}
                {isEditing && (
                  <label className="absolute -bottom-1 -right-1 bg-korean-600 text-white rounded-full p-1 cursor-pointer hover:bg-korean-700">
                    <Camera className="w-3 h-3" />
                    <input type="file" className="hidden" accept="image/*" onChange={handlePhotoUpload} />
                  </label>
                )}
              </div>

              {/* Lightbox */}
              {lightboxOpen && photoUrl && (
                <div
                  className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90"
                  onClick={() => setLightboxOpen(false)}
                >
                  <img
                    src={photoUrl}
                    alt={dog.name}
                    className="max-w-[90vw] max-h-[90vh] object-contain rounded-xl shadow-2xl"
                    onClick={e => e.stopPropagation()}
                  />
                  <button
                    className="absolute top-4 right-4 text-white/70 hover:text-white text-3xl leading-none"
                    onClick={() => setLightboxOpen(false)}
                  >✕</button>
                </div>
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                  <h2 className="text-xl font-bold text-gray-900 leading-tight">{dog.name}</h2>
                  <Badge color={statusColorMap[dog.status] || 'gray'} dot>
                    {getDogStatusText(dog.status)}
                  </Badge>
                </div>
                <p className="text-gray-500 text-xs leading-snug">
                  {dog.breed || '품종 미상'} · {dog.age ? `${dog.age}살` : '나이 미상'} · {getGenderText(dog.gender)}
                  {dog.registrationNumber && <><br /><span className="text-gray-400">#{dog.registrationNumber}</span></>}
                </p>
                <p className="text-gray-400 text-xs mt-0.5">
                  {dog.shelter?.name}{dog.section && ` · ${dog.section.name}`}
                  {dog.cage && ` · ${dog.cage.number}번 케이지`}
                </p>
              </div>
            </div>

            {/* 버튼 행 — 항상 별도 줄 */}
            <div className="flex gap-2 flex-wrap">
              {!isEditing && (
                <Button variant="outline" size="sm" onClick={async () => {
                  const webUrl = `${window.location.origin}/shelter/dogs?dog=${dog.id}`;
                  const url = await QRCode.toDataURL(webUrl, { width: 256, margin: 2 });
                  setQrDataUrl(url);
                  setDogShareUrl(webUrl);
                  setLinkCopied(false);
                  setShowQrModal(true);
                }}>
                  QR
                </Button>
              )}
              {!isEditing && (
                <div className="relative">
                  <Button variant="outline" size="sm" onClick={() => setShowExportMenu(v => !v)}>
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    카드 저장
                  </Button>
                  {showExportMenu && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setShowExportMenu(false)} />
                      <div className="absolute left-0 top-full mt-1 z-50 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden min-w-[140px]">
                        <button
                          className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50"
                          onClick={() => { setShowExportMenu(false); exportDogCard(dog).catch(() => toast.error('저장 실패')); }}
                        >
                          <FileSpreadsheet className="w-4 h-4 text-green-600" />
                          Excel (.xlsx)
                        </button>
                        <button
                          className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 border-t border-gray-100"
                          onClick={() => { setShowExportMenu(false); exportDogCardPdf(dog); }}
                        >
                          <FileSpreadsheet className="w-4 h-4 text-red-500" />
                          PDF 카드
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
              {canEdit && !isEditing && (
                <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
                  <Edit3 className="w-3.5 h-3.5" />
                  수정
                </Button>
              )}
              {isEditing && (
                <>
                  <Button variant="ghost" size="sm" onClick={() => { setIsEditing(false); setFormData(dog); }}>
                    취소
                  </Button>
                  <Button size="sm" loading={isSaving} onClick={handleSave}>
                    <Save className="w-3.5 h-3.5" />
                    저장
                  </Button>
                </>
              )}
            </div>

            {/* Deceased banner */}
            {dog.status === 'DECEASED' && (
              <div className="flex items-center gap-3 bg-gray-100 border border-gray-300 rounded-xl px-4 py-3">
                <Skull className="w-5 h-5 text-gray-500 flex-shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-gray-700">사망 처리된 개체입니다</p>
                  {dog.deceasedDate && (
                    <p className="text-xs text-gray-500">사망일: {new Date(dog.deceasedDate).toLocaleDateString('ko-KR')}</p>
                  )}
                </div>
              </div>
            )}

            {/* Status Actions */}
            {!isEditing && dog.status !== 'DECEASED' && (perms.hospital_admit || perms.hospital_discharge || perms.adoption_start || perms.cage_status_change || perms.cage_transfer || perms.dog_delete || perms.foster_eligible_toggle || canDeceased) && (
              <div className="flex gap-2 flex-wrap">
                {perms.hospital_admit && dog.status !== 'HOSPITAL' && dog.status !== 'ADOPTED' && (
                  <Button variant="outline" size="sm" onClick={() => setShowHospitalModal(true)}>
                    <Stethoscope className="w-3.5 h-3.5" />
                    병원으로 이동
                  </Button>
                )}
                {perms.hospital_discharge && dog.status === 'HOSPITAL' && (
                  <Button variant="outline" size="sm" onClick={handleReturn}>
                    <RotateCcw className="w-3.5 h-3.5" />
                    보호소로 복귀
                  </Button>
                )}
                {perms.adoption_start && dog.status !== 'ADOPTED' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-purple-600 border-purple-200 hover:bg-purple-50"
                    onClick={() => setShowAdoptModal(true)}
                  >
                    <Heart className="w-3.5 h-3.5" />
                    입양 처리
                  </Button>
                )}
                {perms.adoption_start && dog.status === 'ADOPTED' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-orange-600 border-orange-200 hover:bg-orange-50"
                    onClick={openUnadoptModal}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    입양 취소
                  </Button>
                )}
                {perms.foster_eligible_toggle && (dog.status as string) !== 'DECEASED' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className={dog.fosterEligible
                      ? 'text-teal-700 border-teal-400 bg-teal-50 hover:bg-teal-100'
                      : 'text-teal-600 border-teal-200 hover:bg-teal-50'}
                    onClick={handleToggleFosterEligible}
                    title="임시 보호 가능 여부 토글"
                  >
                    <span className="text-base leading-none">{dog.fosterEligible ? '✅' : '⬜'}</span>
                    임시 보호 가능
                  </Button>
                )}
                {perms.cage_status_change && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                    onClick={openCageChangeModal}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    구역/케이지 변경
                  </Button>
                )}
                {perms.cage_transfer && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-blue-600 border-blue-200 hover:bg-blue-50"
                    onClick={openTransferModal}
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    보호소 이동
                  </Button>
                )}
                {canDeceased && (dog.status as string) !== 'DECEASED' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-gray-600 border-gray-300 hover:bg-gray-100"
                    onClick={() => { setDeceasedDate(new Date().toISOString().split('T')[0]); setShowDeceasedModal(true); }}
                  >
                    <Skull className="w-3.5 h-3.5" />
                    사망 처리
                  </Button>
                )}
                {perms.dog_delete && (
                  <Button variant="danger" size="sm" onClick={handleDelete}>
                    <Trash2 className="w-3.5 h-3.5" />
                    삭제
                  </Button>
                )}
              </div>
            )}

            {/* Tabs */}
            <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
              {(['basic', 'health', 'history'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    'flex-1 py-1.5 text-sm font-medium rounded-md transition-all',
                    activeTab === tab ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'
                  )}
                >
                  {tab === 'basic' ? '기본정보' : tab === 'health' ? '건강정보' : '이동이력'}
                </button>
              ))}
            </div>

            {/* Tab Contents */}
            {activeTab === 'basic' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <Input
                  label="이름"
                  value={isEditing ? (formData.name || '') : (dog.name || '')}
                  onChange={e => setFormData(p => ({ ...p, name: e.target.value }))}
                  disabled={!isEditing}
                />
                <Input
                  label="등록번호"
                  value={isEditing ? (formData.registrationNumber || '') : (dog.registrationNumber || '')}
                  onChange={e => setFormData(p => ({ ...p, registrationNumber: e.target.value }))}
                  disabled={!isEditing}
                />
                <Input
                  label="품종"
                  value={isEditing ? (formData.breed || '') : (dog.breed || '')}
                  onChange={e => setFormData(p => ({ ...p, breed: e.target.value }))}
                  disabled={!isEditing}
                />
                <Select
                  label="성별"
                  value={isEditing ? (formData.gender || 'MALE') : (dog.gender || 'MALE')}
                  onChange={e => setFormData(p => ({ ...p, gender: e.target.value }))}
                  disabled={!isEditing}
                  options={[
                    { value: 'MALE', label: '수컷' },
                    { value: 'FEMALE', label: '암컷' },
                  ]}
                />
                <Input
                  label="나이 (살)"
                  type="number"
                  value={isEditing ? (formData.age?.toString() || '') : (dog.age?.toString() || '')}
                  onChange={e => setFormData(p => ({ ...p, age: parseInt(e.target.value) || undefined }))}
                  disabled={!isEditing}
                />
                <Input
                  label="체중 (kg)"
                  type="number"
                  step="0.1"
                  value={isEditing ? (formData.weight?.toString() || '') : (dog.weight?.toString() || '')}
                  onChange={e => setFormData(p => ({ ...p, weight: parseFloat(e.target.value) || undefined }))}
                  disabled={!isEditing}
                />
                <Input
                  label="색상"
                  value={isEditing ? (formData.color || '') : (dog.color || '')}
                  onChange={e => setFormData(p => ({ ...p, color: e.target.value }))}
                  disabled={!isEditing}
                />
                <Input
                  label="입소일"
                  type="date"
                  value={isEditing
                    ? (formData.arrivalDate ? formData.arrivalDate.split('T')[0] : '')
                    : (dog.arrivalDate ? dog.arrivalDate.split('T')[0] : '')}
                  onChange={e => setFormData(p => ({ ...p, arrivalDate: e.target.value }))}
                  disabled={!isEditing}
                />
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">성격</label>
                  <textarea
                    rows={2}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-korean-500 disabled:bg-gray-50"
                    value={isEditing ? (formData.character || '') : (dog.character || '')}
                    onChange={e => setFormData(p => ({ ...p, character: e.target.value }))}
                    disabled={!isEditing}
                  />
                </div>
              </div>
            )}

            {activeTab === 'health' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <Input
                    label="건강 상태"
                    value={isEditing ? (formData.healthStatus || '') : (dog.healthStatus || '')}
                    onChange={e => setFormData(p => ({ ...p, healthStatus: e.target.value }))}
                    disabled={!isEditing}
                  />
                  <Input
                    label="백신 상태"
                    value={isEditing ? (formData.vaccineStatus || '') : (dog.vaccineStatus || '')}
                    onChange={e => setFormData(p => ({ ...p, vaccineStatus: e.target.value }))}
                    disabled={!isEditing}
                  />
                </div>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded text-korean-600"
                      checked={isEditing ? (formData.neutered || false) : (dog.neutered || false)}
                      onChange={e => setFormData(p => ({ ...p, neutered: e.target.checked }))}
                      disabled={!isEditing}
                    />
                    <span className="text-sm text-gray-700">중성화 완료</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded text-korean-600"
                      checked={isEditing ? (formData.specialCare || false) : (dog.specialCare || false)}
                      onChange={e => setFormData(p => ({ ...p, specialCare: e.target.checked }))}
                      disabled={!isEditing}
                    />
                    <span className="text-sm text-gray-700">특별 관리 필요</span>
                  </label>
                </div>
                {dog.hospitalRecords && dog.hospitalRecords.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-700 mb-2">병원 기록</h3>
                    <div className="space-y-2">
                      {dog.hospitalRecords.map(record => (
                        <div key={record.id} className="bg-orange-50 rounded-lg p-3 text-sm">
                          <div className="flex justify-between">
                            <span className="font-medium text-orange-800">{record.reason || '사유 없음'}</span>
                            <span className="text-orange-600 text-xs">
                              {formatDate(record.hospitalDate)}
                              {record.returnDate && ` ~ ${formatDate(record.returnDate)}`}
                            </span>
                          </div>
                          {record.notes && <p className="text-orange-700 mt-1 text-xs">{record.notes}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">비고</label>
                  <textarea
                    rows={3}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-korean-500 disabled:bg-gray-50"
                    value={isEditing ? (formData.notes || '') : (dog.notes || '')}
                    onChange={e => setFormData(p => ({ ...p, notes: e.target.value }))}
                    disabled={!isEditing}
                    placeholder="특이사항을 입력하세요"
                  />
                </div>
              </div>
            )}

            {activeTab === 'history' && (
              <div className="space-y-2">
                {dog.statusLogs && dog.statusLogs.length > 0 ? (
                  dog.statusLogs.map((log, idx) => (
                    <div key={log.id} className="flex gap-3 items-start">
                      <div className="flex flex-col items-center">
                        <div className="w-2.5 h-2.5 rounded-full bg-korean-500 mt-1" />
                        {idx < (dog.statusLogs?.length || 0) - 1 && (
                          <div className="w-0.5 h-8 bg-gray-200 mt-1" />
                        )}
                      </div>
                      <div className="flex-1 pb-3">
                        <div className="flex items-center gap-2">
                          <Badge color={statusColorMap[log.status] || 'gray'}>
                            {getDogStatusText(log.status)}
                          </Badge>
                          <span className="text-xs text-gray-400">
                            <Clock className="w-3 h-3 inline mr-1" />
                            {formatDate(log.createdAt)}
                          </span>
                          {log.user && (
                            <span className="text-xs text-gray-500">by {log.user.name}</span>
                          )}
                        </div>
                        {log.notes && (
                          <p className="text-sm text-gray-600 mt-1">{log.notes}</p>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-center text-gray-400 text-sm py-8">이동 이력이 없습니다.</p>
                )}
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Hospital Modal */}
      <Modal isOpen={showHospitalModal} onClose={() => setShowHospitalModal(false)} title="병원 이동" size="sm">
        <div className="space-y-4">
          <Input
            label="병원명"
            value={hospitalName}
            onChange={e => setHospitalName(e.target.value)}
            placeholder="예: 서울 동물병원, 행복 동물의료원..."
          />
          <Input
            label="진료과 / 담당의"
            value={hospitalDept}
            onChange={e => setHospitalDept(e.target.value)}
            placeholder="예: 외과, 내과, 피부과..."
          />
          <Input
            label="입원 사유"
            value={hospitalReason}
            onChange={e => setHospitalReason(e.target.value)}
            placeholder="예: 슬개골 수술, 피부병 치료..."
          />
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" onClick={() => setShowHospitalModal(false)}>취소</Button>
            <Button onClick={handleHospital}>확인</Button>
          </div>
        </div>
      </Modal>

      {/* Cage Change Modal */}
      <Modal isOpen={showCageChangeModal} onClose={() => setShowCageChangeModal(false)} title="구역/케이지 변경" size="sm">
        <div className="space-y-4">
          <div className="bg-gray-50 rounded-xl p-3 text-sm text-gray-600">
            현재 위치: <span className="font-medium text-gray-900">
              {dog?.section?.name || '구역 없음'} {dog?.cage ? `· ${dog.cage.number}번 케이지` : '· 케이지 없음'}
            </span>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">구역 선택</label>
            <select
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              value={cageChangeSectionId}
              onChange={e => handleCageChangeSectionSelect(e.target.value)}
            >
              <option value="">구역 없음</option>
              {cageChangeSections.map((s: any) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          {cageChangeSectionId && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">케이지 선택</label>
              {cageChangeCages.length === 0 ? (
                <p className="text-xs text-orange-500 py-2">이 구역에 빈 케이지가 없습니다.</p>
              ) : (
                <div className="grid grid-cols-5 gap-1.5 max-h-48 overflow-y-auto">
                  <button
                    className={`border-2 rounded-lg p-2 text-xs font-medium transition-all ${
                      cageChangeCageId === '' ? 'border-korean-500 bg-korean-50 text-korean-700' : 'border-gray-200 hover:border-gray-400 text-gray-500'
                    }`}
                    onClick={() => setCageChangeCageId('')}
                  >
                    없음
                  </button>
                  {cageChangeCages.map((c: any) => (
                    <button
                      key={c.id}
                      className={`border-2 rounded-lg p-2 text-xs font-medium transition-all ${
                        cageChangeCageId === c.id
                          ? 'border-korean-500 bg-korean-50 text-korean-700'
                          : c.id === dog?.cageId
                          ? 'border-blue-300 bg-blue-50 text-blue-600'
                          : 'border-gray-200 hover:border-green-400 text-gray-700'
                      }`}
                      onClick={() => setCageChangeCageId(c.id)}
                    >
                      #{c.number}
                      {c.id === dog?.cageId && <span className="block text-xs opacity-60">현재</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setShowCageChangeModal(false)}>취소</Button>
            <Button loading={isSavingCageChange} onClick={handleSaveCageChange}>
              변경 저장
            </Button>
          </div>
        </div>
      </Modal>

      {/* Transfer Modal */}
      <Modal isOpen={showTransferModal} onClose={() => setShowTransferModal(false)} title="보호소 이동" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-gray-500">
            <span className="font-medium text-gray-700">{dog?.name}</span>을(를) 다른 보호소로 이동합니다.
          </p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">이동할 보호소 *</label>
            <select
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              value={transferShelterId}
              onChange={e => handleTransferShelterChange(e.target.value)}
            >
              <option value="">보호소 선택</option>
              {transferShelters.map((s: any) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          {transferSections.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">구역 *</label>
              <select
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
                value={transferSectionId}
                onChange={e => handleTransferSectionChange(e.target.value)}
              >
                <option value="">구역을 선택하세요</option>
                {transferSections.map((s: any) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}
          {transferSectionId && transferCages.length === 0 && (
            <p className="text-xs text-orange-500">이 구역에 빈 케이지가 없습니다.</p>
          )}
          {transferCages.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">빈 케이지 *</label>
              <select
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
                value={transferCageId}
                onChange={e => setTransferCageId(e.target.value)}
              >
                <option value="">케이지를 선택하세요</option>
                {transferCages.map((c: any) => (
                  <option key={c.id} value={c.id}>{c.number}번 케이지</option>
                ))}
              </select>
            </div>
          )}
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" onClick={() => setShowTransferModal(false)}>취소</Button>
            <Button
              loading={isTransferring}
              onClick={handleTransfer}
              disabled={
                !transferShelterId ||
                (transferSections.length > 0 && !transferSectionId) ||
                (transferCages.length > 0 && !transferCageId)
              }
              className="bg-blue-600 hover:bg-blue-700"
            >
              이동 완료
            </Button>
          </div>
        </div>
      </Modal>

      {/* Deceased Modal */}
      <Modal isOpen={showDeceasedModal} onClose={() => setShowDeceasedModal(false)} title="사망 처리" size="sm">
        <div className="space-y-4">
          <div className="flex items-center gap-3 bg-gray-50 rounded-xl p-3 border border-gray-200">
            <Skull className="w-5 h-5 text-gray-500 flex-shrink-0" />
            <p className="text-sm text-gray-700">
              <span className="font-semibold">{dog?.name}</span>의 사망을 기록합니다. 이 작업은 되돌릴 수 없습니다.
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">사망일 *</label>
            <input
              type="date"
              value={deceasedDate}
              onChange={e => setDeceasedDate(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-400"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">사망 원인</label>
            <input
              type="text"
              value={deceasedReason}
              onChange={e => setDeceasedReason(e.target.value)}
              placeholder="예: 노환, 질병, 사고..."
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-400"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">메모</label>
            <textarea
              rows={2}
              value={deceasedNotes}
              onChange={e => setDeceasedNotes(e.target.value)}
              placeholder="추가 기록사항..."
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-gray-400"
            />
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setShowDeceasedModal(false)}>취소</Button>
            <Button
              loading={isProcessingDeceased}
              onClick={handleDeceased}
              disabled={!deceasedDate}
              className="bg-gray-700 hover:bg-gray-800 text-white"
            >
              <Skull className="w-3.5 h-3.5" />
              사망 처리 확인
            </Button>
          </div>
        </div>
      </Modal>

      {/* Unadopt (입양 취소) Return Modal */}
      <Modal isOpen={showUnadoptModal} onClose={() => setShowUnadoptModal(false)} title="입양 취소 — 보호소 복귀" size="sm">
        <div className="space-y-4">
          <div className="bg-amber-50 rounded-xl p-3 text-sm text-amber-800">
            <p className="font-medium">{dog?.name} — 배정할 구역과 케이지를 선택하세요.</p>
            <p className="text-xs text-amber-600 mt-1">케이지를 선택하지 않으면 구역만 배정됩니다.</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">구역 선택</label>
            <select
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              value={unadoptSectionId}
              onChange={e => handleUnadoptSectionChange(e.target.value)}
            >
              <option value="">구역 없음</option>
              {unadoptSections.map((s: any) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          {unadoptSectionId && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">케이지 선택</label>
              {unadoptCages.length === 0 ? (
                <p className="text-xs text-orange-500 py-2">이 구역에 빈 케이지가 없습니다.</p>
              ) : (
                <div className="grid grid-cols-5 gap-1.5 max-h-48 overflow-y-auto">
                  <button
                    className={`border-2 rounded-lg p-2 text-xs font-medium transition-all ${unadoptCageId === '' ? 'border-korean-500 bg-korean-50 text-korean-700' : 'border-gray-200 hover:border-gray-400 text-gray-500'}`}
                    onClick={() => setUnadoptCageId('')}
                  >없음</button>
                  {unadoptCages.map((c: any) => (
                    <button
                      key={c.id}
                      className={`border-2 rounded-lg p-2 text-xs font-medium transition-all ${unadoptCageId === c.id ? 'border-korean-500 bg-korean-50 text-korean-700' : 'border-gray-200 hover:border-green-400 text-gray-700'}`}
                      onClick={() => setUnadoptCageId(c.id)}
                    >#{c.number}</button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setShowUnadoptModal(false)}>취소</Button>
            <Button loading={isUnadopting} onClick={handleUnadopt} className="bg-orange-600 hover:bg-orange-700">
              보호소 복귀 확인
            </Button>
          </div>
        </div>
      </Modal>

      {/* Adopt Modal */}
      <Modal isOpen={showAdoptModal} onClose={() => setShowAdoptModal(false)} title="입양 처리" size="sm">
        <div className="space-y-4">
          <Input
            label="입양자 이름"
            value={adopterName}
            onChange={e => setAdopterName(e.target.value)}
            placeholder="홍길동"
          />
          <Input
            label="입양자 연락처"
            value={adopterContact}
            onChange={e => setAdopterContact(e.target.value)}
            placeholder="010-0000-0000"
          />
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" onClick={() => setShowAdoptModal(false)}>취소</Button>
            <Button
              className="bg-purple-600 hover:bg-purple-700"
              onClick={handleAdopt}
              disabled={!adopterName}
            >
              입양 완료
            </Button>
          </div>
        </div>
      </Modal>

      {/* QR 코드 모달 */}
      {showQrModal && dog && (
        <Modal isOpen={showQrModal} onClose={() => setShowQrModal(false)} title={`${dog.name} — QR / 링크 공유`} size="sm">
          <div className="flex flex-col items-center gap-4 py-2">
            {qrDataUrl && (
              <img src={qrDataUrl} alt="QR Code" className="w-52 h-52 rounded-xl border border-gray-200" />
            )}
            <p className="text-xs text-gray-400 text-center">
              QR 스캔 또는 아래 링크로 강아지 정보 공유
            </p>

            {/* 링크 복사 영역 */}
            <div className="w-full flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2">
              <span className="flex-1 text-xs text-gray-500 truncate font-mono">{dogShareUrl}</span>
              <button
                onClick={async () => {
                  await navigator.clipboard.writeText(dogShareUrl);
                  setLinkCopied(true);
                  setTimeout(() => setLinkCopied(false), 2000);
                }}
                className="flex-shrink-0 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-korean-600 text-white hover:bg-korean-700 transition-colors"
              >
                {linkCopied ? '✓ 복사됨' : '복사'}
              </button>
            </div>

            {/* 네이티브 공유 (모바일) */}
            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <button
                onClick={() => navigator.share({ title: `${dog.name} 강아지 정보`, url: dogShareUrl })}
                className="w-full py-2.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                </svg>
                공유하기
              </button>
            )}

            <div className="flex gap-2 w-full">
              <a
                href={qrDataUrl || ''}
                download={`${dog.name}-qr.png`}
                className="flex-1 text-center py-2 rounded-lg bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition-colors"
              >
                QR PNG 저장
              </a>
              <button
                onClick={() => setShowQrModal(false)}
                className="flex-1 py-2 rounded-lg bg-gray-100 text-gray-700 text-sm font-semibold hover:bg-gray-200 transition-colors"
              >
                닫기
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
