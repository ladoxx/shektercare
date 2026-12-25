'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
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
import { PawPrint, Camera, Stethoscope, RotateCcw, Heart, Trash2, Edit3, Save, Clock, ArrowRightLeft, LayoutGrid, FileSpreadsheet, Skull, MoreHorizontal, Plus, Star, X, Loader2 } from 'lucide-react';
import { sheltersApi, sectionsApi, cagesApi } from '@/lib/api';
import toast from 'react-hot-toast';
import { exportDogCard, exportDogCardPdf } from '@/lib/excel';
import DogMedicalTab from '@/components/shelter/DogMedicalTab';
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
  const perms = usePermissions(['dog_edit', 'dog_delete', 'dog_photo', 'cage_transfer', 'cage_status_change', 'hospital_admit', 'hospital_discharge', 'hospital_notes', 'adoption_start', 'foster_eligible_toggle']);
  const [dog, setDog] = useState<Dog | null>(null);
  const [activeTab, setActiveTab] = useState<'basic' | 'health' | 'medical' | 'history'>('basic');
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formData, setFormData] = useState<Partial<Dog>>({});
  const [ageInput, setAgeInput] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [isSubmittingHospital, setIsSubmittingHospital] = useState(false);
  const [isReturningHospital, setIsReturningHospital] = useState(false);
  const [isSubmittingAdopt, setIsSubmittingAdopt] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxPhotoSrc, setLightboxPhotoSrc] = useState<string | null>(null);
  const [uploadingGallery, setUploadingGallery] = useState(false);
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
  const [showDeceasedConfirm, setShowDeceasedConfirm] = useState(false);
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
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [lightboxOpen]);

  useEffect(() => {
    setIsEditing(false);
    setActiveTab('basic');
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
      setAgeInput(data.age != null ? String(data.age) : '');
      setWeightInput(data.weight != null ? String(data.weight) : '');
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
      const parsedAge = ageInput.trim() === '' ? null : Number(ageInput);
      const parsedWeight = weightInput.trim() === '' ? null : Number(weightInput);
      const payload = {
        ...formData,
        age: parsedAge !== null && !Number.isNaN(parsedAge) ? parsedAge : null,
        weight: parsedWeight !== null && !Number.isNaN(parsedWeight) ? parsedWeight : null,
      };
      await dogsApi.update(dog.id, payload as any);
      toast.success('저장되었습니다.');
      setIsEditing(false);
      loadDog();
      onUpdate?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '저장에 실패했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await uploadApi.uploadImage(file, dog?.id);
      setFormData(prev => {
        const existing = Array.isArray(prev.photos) ? prev.photos.filter(Boolean) : [];
        const nextPhotos = existing.length > 0
          ? [result.url, ...existing.filter((p) => p !== result.url && p !== prev.photo)].slice(0, 5)
          : [result.url];
        return { ...prev, photo: result.url, photos: nextPhotos };
      });
      toast.success('사진이 업로드되었습니다.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '사진 업로드에 실패했습니다.');
    } finally {
      e.target.value = '';
    }
  };

  const getEffectivePhotos = (): string[] => {
    const src = isEditing ? formData : dog;
    if (!src) return [];
    if (Array.isArray(src.photos) && src.photos.length > 0) {
      return src.photos.filter(Boolean).slice(0, 5);
    }
    return src.photo ? [src.photo] : [];
  };

  const persistGalleryPhotos = async (nextPhotos: string[], successMessage: string) => {
    if (!dog) return;
    const trimmed = nextPhotos.filter(Boolean).slice(0, 5);
    const nextCover = trimmed[0] || '';
    await dogsApi.update(dog.id, { photos: trimmed, photo: nextCover });
    setDog(prev => (prev ? { ...prev, photos: trimmed, photo: nextCover || null } : prev));
    setFormData(prev => ({ ...prev, photos: trimmed, photo: nextCover || null }));
    toast.success(successMessage);
    onUpdate?.();
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFiles = Array.from(e.target.files || []);
    if (!dog || rawFiles.length === 0) return;
    const currentPhotos = getEffectivePhotos();
    const remaining = Math.max(0, 5 - currentPhotos.length);
    if (remaining === 0) {
      toast.error('사진은 최대 5장까지 등록할 수 있습니다.');
      e.target.value = '';
      return;
    }
    const files = rawFiles.slice(0, remaining);
    if (rawFiles.length > remaining) {
      toast(`최대 5장까지 등록 가능하여 ${files.length}장만 업로드합니다.`);
    }
    setUploadingGallery(true);
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const res = await uploadApi.uploadImage(file, dog.id);
        if (res?.url) uploaded.push(res.url);
      }
      if (uploaded.length > 0) {
        await persistGalleryPhotos(
          [...currentPhotos, ...uploaded],
          `${uploaded.length}장의 사진이 추가되었습니다.`
        );
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '사진 업로드에 실패했습니다.');
    } finally {
      setUploadingGallery(false);
      e.target.value = '';
    }
  };

  const handleSetCoverGalleryPhoto = async (idx: number) => {
    if (!dog || idx <= 0 || uploadingGallery) return;
    const currentPhotos = getEffectivePhotos();
    if (idx >= currentPhotos.length) return;
    const next = [...currentPhotos];
    const [picked] = next.splice(idx, 1);
    next.unshift(picked);
    setUploadingGallery(true);
    try {
      await persistGalleryPhotos(next, '대표 사진이 변경되었습니다.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '대표 사진 변경에 실패했습니다.');
    } finally {
      setUploadingGallery(false);
    }
  };

  const handleRemoveGalleryPhoto = async (idx: number) => {
    if (!dog || uploadingGallery) return;
    const currentPhotos = getEffectivePhotos();
    const next = currentPhotos.filter((_, i) => i !== idx);
    setUploadingGallery(true);
    try {
      await persistGalleryPhotos(next, '사진이 삭제되었습니다.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '사진 삭제에 실패했습니다.');
    } finally {
      setUploadingGallery(false);
    }
  };

  const handleHospital = async () => {
    if (!dog || isSubmittingHospital) return;
    setIsSubmittingHospital(true);
    try {
      await dogsApi.sendToHospital(dog.id, { reason: hospitalReason, hospitalName, department: hospitalDept });
      toast.success('병원으로 이동했습니다.');
      setShowHospitalModal(false);
      setHospitalReason('');
      setHospitalName('');
      setHospitalDept('');
      loadDog();
      onUpdate?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '병원 이동에 실패했습니다.');
    } finally {
      setIsSubmittingHospital(false);
    }
  };

  const handleReturn = async () => {
    if (!dog || isReturningHospital) return;
    setIsReturningHospital(true);
    try {
      await dogsApi.returnFromHospital(dog.id, { notes: '보호소 복귀' });
      toast.success('보호소로 복귀했습니다.');
      loadDog();
      onUpdate?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '복귀 처리에 실패했습니다.');
    } finally {
      setIsReturningHospital(false);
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

  const openUnadoptModal = () => {
    if (!dog) return;
    setShowUnadoptModal(true);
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
    if (!dog || !adopterName || isSubmittingAdopt) return;
    setIsSubmittingAdopt(true);
    try {
      await dogsApi.adopt(dog.id, { adopterName, adopterContact });
      toast.success('입양 처리가 완료되었습니다.');
      setShowAdoptModal(false);
      loadDog();
      onUpdate?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '입양 처리에 실패했습니다.');
    } finally {
      setIsSubmittingAdopt(false);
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

  const canEdit = Boolean(perms.dog_edit && dog?.status !== 'DECEASED');
  const canManagePhotos = Boolean(perms.dog_photo && perms.dog_edit && dog?.status !== 'DECEASED');
  const canDeceased = user?.role === 'SUPER_ADMIN' || user?.role === 'SHELTER_ADMIN' || user?.role === 'SHELTER_MANAGER';

  const galleryPhotos = getEffectivePhotos();
  const resolvePhotoUrl = (raw?: string | null) => {
    if (!raw) return null;
    const url = raw.startsWith('http') ? raw : `${getUploadsBase()}${raw}`;
    return photoCacheBust ? `${url}${url.includes('?') ? '&v=' : '?v='}${photoCacheBust}` : url;
  };

  const rawPhoto = isEditing ? formData.photo : dog?.photo;
  const photoUrl = resolvePhotoUrl(rawPhoto);
  const activeLightboxUrl = lightboxPhotoSrc || photoUrl;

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
            {/* Modern Profile Header Card */}
            <div className="bg-[#faf9f6] border border-gray-200/80 rounded-2xl p-4 pr-10 flex items-start gap-4">
              <div className="relative flex-shrink-0">
                <div
                  className={cn(
                    'w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-gray-100 border-2 border-white shadow-sm',
                    photoUrl && !isEditing ? 'cursor-zoom-in' : ''
                  )}
                  onClick={() => {
                    if (photoUrl && !isEditing) {
                      setLightboxPhotoSrc(photoUrl);
                      setLightboxOpen(true);
                    }
                  }}
                >
                  {photoUrl ? (
                    <img src={photoUrl} alt={dog.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-green-50">
                      <PawPrint className="w-8 h-8 text-green-400" />
                    </div>
                  )}
                </div>
                {photoUrl && !isEditing && dog.photo?.startsWith('/uploads/') && dog.status !== 'DECEASED' && perms.dog_photo && perms.dog_edit && (
                  <button
                    type="button"
                    title="90° 회전"
                    aria-label="사진 90도 회전"
                    disabled={isRotating}
                    onClick={async () => {
                      const filename = dog.photo?.startsWith('/uploads/')
                        ? dog.photo.replace(/^\/uploads\//, '')
                        : '';
                      if (!filename) return;
                      setIsRotating(true);
                      try {
                        const result = await uploadApi.rotateImage(filename, 90);
                        await dogsApi.update(dog.id, { photo: result.url });
                        setPhotoCacheBust(Date.now());
                        await loadDog();
                        onUpdate?.();
                      } catch {
                        toast.error('회전 실패');
                      } finally {
                        setIsRotating(false);
                      }
                    }}
                    className="absolute -bottom-1.5 -left-1.5 bg-white border border-gray-200 shadow text-gray-600 hover:text-korean-600 hover:border-korean-300 rounded-full p-1.5 transition-colors disabled:opacity-50"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${isRotating ? 'animate-spin' : ''}`} />
                  </button>
                )}
                {isEditing && (
                  <label className="absolute -bottom-1.5 -right-1.5 bg-korean-600 text-white rounded-full p-2 cursor-pointer hover:bg-korean-700 shadow">
                    <Camera className="w-3.5 h-3.5" />
                    <input type="file" className="hidden" accept="image/*" onChange={handlePhotoUpload} />
                  </label>
                )}
              </div>

              {/* Lightbox (portaled to document.body so modal transform never clips it) */}
              {lightboxOpen && activeLightboxUrl && typeof document !== 'undefined' && createPortal(
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="사진 크게 보기"
                  className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 p-4"
                  onClick={() => {
                    setLightboxOpen(false);
                    setLightboxPhotoSrc(null);
                  }}
                >
                  <img
                    src={activeLightboxUrl}
                    alt={dog.name}
                    className="max-w-[90vw] max-h-[85vh] object-contain rounded-xl shadow-2xl"
                    onClick={e => e.stopPropagation()}
                  />
                  <button
                    type="button"
                    aria-label="닫기"
                    className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white text-xl flex items-center justify-center"
                    onClick={() => {
                      setLightboxOpen(false);
                      setLightboxPhotoSrc(null);
                    }}
                  >
                    ✕
                  </button>
                </div>,
                document.body
              )}

              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-bold text-gray-900 leading-tight">{dog.name}</h2>
                  <Badge color={statusColorMap[dog.status] || 'gray'} dot>
                    {getDogStatusText(dog.status)}
                  </Badge>
                  {dog.fosterEligible && dog.status === 'IN_SHELTER' && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                      임보 가능
                    </span>
                  )}
                </div>

                {/* Quick Meta Chips */}
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="px-2 py-0.5 rounded-md bg-white border border-gray-200 text-gray-700 font-medium">
                    {dog.breed || '품종 미상'}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-gray-200 text-gray-700">
                    {getGenderText(dog.gender)}{dog.neutered ? ' (중성화)' : ''}
                  </span>
                  {dog.age != null && (
                    <span className="px-2 py-0.5 rounded-md bg-white border border-gray-200 text-gray-700">
                      {dog.age}살
                    </span>
                  )}
                  {dog.weight != null && (
                    <span className="px-2 py-0.5 rounded-md bg-white border border-gray-200 text-gray-700">
                      {dog.weight}kg
                    </span>
                  )}
                </div>

                <p className="text-gray-500 text-xs flex items-center gap-2 flex-wrap">
                  <span>{dog.shelter?.name || '보호소 미지정'}</span>
                  {dog.registrationNumber && (
                    <span className="text-gray-400 font-mono">#{dog.registrationNumber}</span>
                  )}
                </p>
              </div>
            </div>

            {/* Clean Organized Action Area — All Options Directly Visible */}
            <div className="space-y-2">
              {/* Row 1: Primary Card Actions */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {!isEditing && canEdit && (
                  <Button size="sm" onClick={() => setIsEditing(true)}>
                    <Edit3 className="w-3.5 h-3.5" />
                    수정
                  </Button>
                )}
                {isEditing && (
                  <>
                    <Button variant="ghost" size="sm" onClick={() => {
                      setIsEditing(false);
                      setFormData(dog);
                      setAgeInput(dog.age != null ? String(dog.age) : '');
                      setWeightInput(dog.weight != null ? String(dog.weight) : '');
                    }}>
                      취소
                    </Button>
                    <Button size="sm" loading={isSaving} onClick={handleSave}>
                      <Save className="w-3.5 h-3.5" />
                      저장
                    </Button>
                  </>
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
              </div>

              {/* Row 2: Status & Management Actions (Directly Visible) */}
              {!isEditing && dog.status !== 'DECEASED' && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {perms.hospital_admit && dog.status !== 'HOSPITAL' && dog.status !== 'ADOPTED' && (
                    <Button variant="outline" size="sm" className="text-orange-600 border-orange-200 hover:bg-orange-50" onClick={() => setShowHospitalModal(true)}>
                      <Stethoscope className="w-3.5 h-3.5" />
                      병원 이동
                    </Button>
                  )}
                  {perms.hospital_discharge && dog.status === 'HOSPITAL' && (
                    <Button variant="outline" size="sm" loading={isReturningHospital} className="text-blue-600 border-blue-200 hover:bg-blue-50" onClick={handleReturn}>
                      <RotateCcw className="w-3.5 h-3.5" />
                      보호소 복귀
                    </Button>
                  )}
                  {perms.cage_transfer && (
                    <Button variant="outline" size="sm" className="text-blue-600 border-blue-200 hover:bg-blue-50" onClick={openTransferModal}>
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      보호소 이동
                    </Button>
                  )}
                  {perms.adoption_start && dog.status === 'ADOPTED' && (
                    <Button variant="outline" size="sm" className="text-orange-600 border-orange-200 hover:bg-orange-50" onClick={openUnadoptModal}>
                      <RotateCcw className="w-3.5 h-3.5" />
                      입양 취소
                    </Button>
                  )}
                  {canDeceased && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-gray-600 border-gray-300 hover:bg-gray-100"
                      onClick={() => setShowDeceasedConfirm(true)}
                    >
                      <Skull className="w-3.5 h-3.5" />
                      사망 처리
                    </Button>
                  )}
                  {perms.dog_delete && (
                    <Button variant="outline" size="sm" className="text-red-600 border-red-200 hover:bg-red-50" onClick={handleDelete}>
                      <Trash2 className="w-3.5 h-3.5" />
                      삭제
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* Clean Foster-Eligible Toggle Switch (Only for IN_SHELTER dogs) */}
            {!isEditing && perms.foster_eligible_toggle && dog.status === 'IN_SHELTER' && (
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-teal-50/60 border border-teal-100">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-teal-900">임시 보호 가능 대상</p>
                  <p className="text-[11px] text-teal-700/80">활성화하면 입양 관리의 임시보호 가능 목록에 표시됩니다</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(dog.fosterEligible)}
                  onClick={handleToggleFosterEligible}
                  className={cn(
                    'relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-1',
                    dog.fosterEligible ? 'bg-teal-600' : 'bg-gray-300'
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 mt-0.5',
                      dog.fosterEligible ? 'translate-x-5' : 'translate-x-0.5'
                    )}
                  />
                </button>
              </div>
            )}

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

            {/* Tabs */}
            <div className="grid grid-cols-4 gap-1 bg-gray-100 rounded-xl p-1">
              {(['basic', 'health', 'medical', 'history'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    'py-1.5 px-1.5 sm:px-2 text-[11px] sm:text-sm font-medium rounded-lg transition-all whitespace-nowrap',
                    activeTab === tab ? 'bg-white shadow-sm text-gray-900 font-semibold' : 'text-gray-500 hover:text-gray-700'
                  )}
                >
                  {tab === 'basic'
                    ? '기본정보'
                    : tab === 'health'
                    ? '건강정보'
                    : tab === 'medical'
                    ? `병원·검사${dog.hospitalRecords?.length ? ` (${dog.hospitalRecords.length})` : ''}`
                    : '이동이력'}
                </button>
              ))}
            </div>

            {/* Tab Contents */}
            {activeTab === 'basic' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                {/* 사진 갤러리 (최대 5장) — 콤팩트 1줄 배치 */}
                <div className="sm:col-span-2 pb-2.5 border-b border-gray-100">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <h3 className="text-xs font-semibold text-gray-700">
                      사진 갤러리 <span className="font-normal text-gray-400">({galleryPhotos.length}/5)</span>
                    </h3>
                    {canManagePhotos && galleryPhotos.length < 5 && (
                      <label
                        className={cn(
                          'inline-flex items-center gap-1 px-2 py-1 rounded-md bg-korean-50 hover:bg-korean-100 text-korean-700 text-[11px] font-semibold transition-colors',
                          uploadingGallery ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                        )}
                      >
                        {uploadingGallery ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Plus className="w-3 h-3" />
                        )}
                        <span>추가</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          disabled={uploadingGallery}
                          onChange={handleGalleryUpload}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>

                  <div className="grid grid-cols-5 gap-1.5">
                    {[0, 1, 2, 3, 4].map((slotIdx) => {
                      const rawSrc = galleryPhotos[slotIdx];
                      const resolvedSrc = resolvePhotoUrl(rawSrc);
                      if (resolvedSrc) {
                        return (
                          <div
                            key={`${rawSrc}-${slotIdx}`}
                            className={cn(
                              'relative h-14 sm:h-16 rounded-lg overflow-hidden border bg-gray-100 group',
                              slotIdx === 0 ? 'border-korean-500 ring-1 ring-korean-200' : 'border-gray-200'
                            )}
                          >
                            <img
                              src={resolvedSrc}
                              alt={`${dog.name} 사진 ${slotIdx + 1}`}
                              onClick={() => {
                                setLightboxPhotoSrc(resolvedSrc);
                                setLightboxOpen(true);
                              }}
                              className="w-full h-full object-cover cursor-zoom-in"
                            />
                            {slotIdx === 0 ? (
                              <span className="absolute bottom-0.5 left-0.5 inline-flex items-center px-1 py-px rounded bg-korean-600/95 text-white text-[9px] font-bold">
                                대표
                              </span>
                            ) : canManagePhotos ? (
                              <button
                                type="button"
                                disabled={uploadingGallery}
                                onClick={() => handleSetCoverGalleryPhoto(slotIdx)}
                                className="absolute bottom-0.5 left-0.5 px-1 py-px rounded bg-black/65 hover:bg-korean-600 text-white text-[9px] font-semibold transition-colors disabled:opacity-50"
                              >
                                대표
                              </button>
                            ) : null}
                            {canManagePhotos && (
                              <button
                                type="button"
                                aria-label="사진 삭제"
                                disabled={uploadingGallery}
                                onClick={() => handleRemoveGalleryPhoto(slotIdx)}
                                className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 hover:bg-red-600 text-white flex items-center justify-center transition-colors disabled:opacity-50"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                        );
                      }

                      if (canManagePhotos && slotIdx === galleryPhotos.length) {
                        return (
                          <label
                            key={`add-slot-${slotIdx}`}
                            className={cn(
                              'h-14 sm:h-16 rounded-lg border border-dashed border-gray-300 hover:border-korean-400 hover:bg-korean-50/40 flex flex-col items-center justify-center gap-0.5 text-gray-400 hover:text-korean-600 transition-colors',
                              uploadingGallery ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                            )}
                          >
                            {uploadingGallery ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Camera className="w-4 h-4" />
                            )}
                            <span className="text-[9px] font-semibold">추가</span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              disabled={uploadingGallery}
                              onChange={handleGalleryUpload}
                              className="hidden"
                            />
                          </label>
                        );
                      }

                      return (
                        <div
                          key={`empty-slot-${slotIdx}`}
                          className="h-14 sm:h-16 rounded-lg border border-dashed border-gray-200/80 bg-gray-50/60 flex items-center justify-center text-gray-300 text-[10px]"
                        >
                          {slotIdx + 1}
                        </div>
                      );
                    })}
                  </div>
                </div>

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
                  min="0"
                  value={isEditing ? ageInput : (dog.age != null ? String(dog.age) : '')}
                  onChange={e => setAgeInput(e.target.value)}
                  disabled={!isEditing}
                />
                <Input
                  label="체중 (kg)"
                  type="number"
                  step="0.1"
                  min="0"
                  value={isEditing ? weightInput : (dog.weight != null ? String(dog.weight) : '')}
                  onChange={e => setWeightInput(e.target.value)}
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
                <div className="sm:col-span-2">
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

            {activeTab === 'medical' && (
              <DogMedicalTab
                dogId={dog.id}
                records={dog.hospitalRecords || []}
                canEdit={Boolean(perms.hospital_notes && dog.status !== 'DECEASED')}
                onChanged={() => {
                  loadDog();
                  onUpdate?.();
                }}
              />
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
            <Button loading={isSubmittingHospital} onClick={handleHospital}>확인</Button>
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
              onChange={e => setTransferShelterId(e.target.value)}
            >
              <option value="">보호소 선택</option>
              {transferShelters.map((s: any) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" onClick={() => setShowTransferModal(false)}>취소</Button>
            <Button
              loading={isTransferring}
              onClick={handleTransfer}
              disabled={!transferShelterId}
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
            <p className="font-medium">{dog?.name}의 입양을 취소하고 보호소로 복귀 처리하시겠습니까?</p>
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setShowUnadoptModal(false)}>취소</Button>
            <Button loading={isUnadopting} onClick={handleUnadopt} className="bg-orange-600 hover:bg-orange-700">
              보호소 복귀 확인
            </Button>
          </div>
        </div>
      </Modal>

      {/* Custom In-App Deceased Confirmation Modal */}
      <Modal
        isOpen={showDeceasedConfirm}
        onClose={() => setShowDeceasedConfirm(false)}
        title="사망 처리 확인"
        size="sm"
      >
        <div className="space-y-4 text-center py-1">
          <div className="w-12 h-12 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center mx-auto">
            <Skull className="w-6 h-6 text-gray-600" />
          </div>
          <div className="space-y-1.5">
            <p className="text-base font-bold text-gray-900">
              &ldquo;{dog?.name}&rdquo; 개체를 사망 처리하시겠습니까?
            </p>
            <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
              잘못 누르셨다면 취소를 눌러주세요.
              <br />
              계속 진행하시면 사망일 및 사유 입력 화면으로 이동합니다.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => setShowDeceasedConfirm(false)}
              className="w-full justify-center"
            >
              취소
            </Button>
            <Button
              className="w-full justify-center bg-gray-800 hover:bg-gray-900 text-white"
              onClick={() => {
                setShowDeceasedConfirm(false);
                setDeceasedDate(new Date().toISOString().split('T')[0]);
                setShowDeceasedModal(true);
              }}
            >
              계속 진행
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
              loading={isSubmittingAdopt}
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
