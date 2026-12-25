'use client';

import React, { useEffect, useState } from 'react';
import { adoptPortalApi, dogsApi } from '@/lib/api';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { ArrowLeft, Check, Images, PawPrint, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { INPUT_CLS } from './shared';

function getDogGalleryPhotos(dog: any): string[] {
  if (Array.isArray(dog?.photos) && dog.photos.length > 0) {
    return dog.photos.filter(Boolean).slice(0, 5);
  }
  return dog?.photo ? [dog.photo] : [];
}

interface ImportDogModalProps {
  isOpen: boolean;
  existingDogIds: Set<string>;
  onClose: () => void;
  onImported: () => void;
}

export default function ImportDogModal({
  isOpen,
  existingDogIds,
  onClose,
  onImported,
}: ImportDogModalProps) {
  const [shelterDogs, setShelterDogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [importingId, setImportingId] = useState<string | null>(null);
  const [locallyImported, setLocallyImported] = useState<Set<string>>(new Set());
  const [pendingDog, setPendingDog] = useState<any | null>(null);
  const [selectedPhotos, setSelectedPhotos] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) {
      setSearch('');
      setLocallyImported(new Set());
      setPendingDog(null);
      setSelectedPhotos([]);
      return;
    }
    setLoading(true);
    dogsApi
      .getAll({ limit: 200 })
      .then((res) => {
        const eligible = (res.dogs || []).filter(
          (d: any) => d.status !== 'ADOPTED' && d.status !== 'DECEASED'
        );
        setShelterDogs(eligible);
      })
      .catch(() => toast.error('보호소 강아지 목록을 불러오지 못했습니다.'))
      .finally(() => setLoading(false));
  }, [isOpen]);

  const executeImport = async (dog: any, photosToImport?: string[]) => {
    setImportingId(dog.id);
    try {
      await adoptPortalApi.importDog(dog.id, photosToImport);
      setLocallyImported((prev) => new Set(prev).add(dog.id));
      setPendingDog(null);
      setSelectedPhotos([]);
      toast.success(`"${dog.name}"을(를) 입양 포털로 가져왔습니다.`);
      onImported();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '가져오기에 실패했습니다.');
    } finally {
      setImportingId(null);
    }
  };

  const handleStartImport = (dog: any) => {
    const photos = getDogGalleryPhotos(dog);
    if (photos.length > 0) {
      setPendingDog(dog);
      setSelectedPhotos(photos);
    } else {
      executeImport(dog, []);
    }
  };

  const togglePhoto = (url: string) => {
    setSelectedPhotos((prev) =>
      prev.includes(url) ? prev.filter((item) => item !== url) : [...prev, url]
    );
  };

  const filtered = shelterDogs.filter((d) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      d.name.toLowerCase().includes(q) ||
      (d.breed || '').toLowerCase().includes(q) ||
      (d.shelter?.name || '').toLowerCase().includes(q)
    );
  });

  const pendingPhotos = pendingDog ? getDogGalleryPhotos(pendingDog) : [];
  const allPendingSelected =
    pendingPhotos.length > 0 && selectedPhotos.length === pendingPhotos.length;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={pendingDog ? `${pendingDog.name} — 가져올 사진 선택` : '보호소 강아지 가져오기'}
      size="lg"
    >
      {pendingDog ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 bg-gray-50 border border-gray-200/80 rounded-xl px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900 truncate">{pendingDog.name}</p>
              <p className="text-xs text-gray-500">
                입양 포털에 가져올 사진을 선택하세요 ({selectedPhotos.length} / {pendingPhotos.length}장 선택됨)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPhotos(allPendingSelected ? [] : pendingPhotos)}
              className="text-xs font-semibold text-korean-600 hover:text-korean-700 whitespace-nowrap flex-shrink-0"
            >
              {allPendingSelected ? '전체 해제' : '전체 선택'}
            </button>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
            {pendingPhotos.map((url, idx) => {
              const selectedIdx = selectedPhotos.indexOf(url);
              const isSelected = selectedIdx !== -1;
              return (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  onClick={() => togglePhoto(url)}
                  className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all text-left ${
                    isSelected
                      ? 'border-korean-600 ring-2 ring-korean-200'
                      : 'border-gray-200 opacity-55 hover:opacity-85'
                  }`}
                >
                  <img src={url} alt={`${pendingDog.name} 사진 ${idx + 1}`} className="w-full h-full object-cover" />
                  <span
                    className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center transition-colors shadow-sm ${
                      isSelected
                        ? 'bg-korean-600 text-white'
                        : 'bg-black/45 text-white/70 border border-white/60'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                  </span>
                  {selectedIdx === 0 && (
                    <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-korean-600 text-white text-[10px] font-bold shadow-sm">
                      대표
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={importingId === pendingDog.id}
              onClick={() => {
                setPendingDog(null);
                setSelectedPhotos([]);
              }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              뒤로
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={importingId === pendingDog.id}
                onClick={() => executeImport(pendingDog, [])}
              >
                사진 없이 불러오기
              </Button>
              <Button
                type="button"
                size="sm"
                loading={importingId === pendingDog.id}
                disabled={selectedPhotos.length === 0}
                onClick={() => executeImport(pendingDog, selectedPhotos)}
              >
                선택한 사진으로 불러오기 ({selectedPhotos.length}장)
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="강아지 이름, 품종 또는 보호소 검색..."
              className={`${INPUT_CLS} pl-9`}
            />
          </div>

          {loading ? (
            <div className="py-10 flex justify-center">
              <LoadingSpinner />
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-gray-400">
              가져올 수 있는 보호소 강아지가 없습니다.
            </div>
          ) : (
            <div className="divide-y divide-gray-100 max-h-[55vh] overflow-y-auto -mx-2 px-2">
              {filtered.map((dog) => {
                const alreadyImported = existingDogIds.has(dog.id) || locallyImported.has(dog.id);
                const photos = getDogGalleryPhotos(dog);
                return (
                  <div key={dog.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
                        {photos[0] ? (
                          <img src={photos[0]} alt={dog.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-300">
                            <PawPrint className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="font-semibold text-sm text-gray-900 truncate">{dog.name}</p>
                          {photos.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 text-[10px] font-semibold flex-shrink-0">
                              <Images className="w-2.5 h-2.5" />
                              {photos.length}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 truncate mt-0.5">
                          {dog.breed || '믹스'} · {dog.gender === 'FEMALE' ? '여아' : '남아'}
                          {dog.shelter?.name ? ` · ${dog.shelter.name}` : ''}
                        </p>
                      </div>
                    </div>
                    {alreadyImported ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-100 text-gray-500 text-xs font-medium flex-shrink-0">
                        <Check className="w-3.5 h-3.5" /> 등록됨
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        loading={importingId === dog.id}
                        onClick={() => handleStartImport(dog)}
                        className="flex-shrink-0 min-h-[36px]"
                      >
                        불러오기
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
