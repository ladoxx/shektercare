'use client';

import React, { useEffect, useState } from 'react';
import { adoptPortalApi, dogsApi } from '@/lib/api';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { Check, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { INPUT_CLS } from './shared';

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

  useEffect(() => {
    if (!isOpen) {
      setSearch('');
      setLocallyImported(new Set());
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

  const handleImport = async (dog: any) => {
    setImportingId(dog.id);
    try {
      await adoptPortalApi.importDog(dog.id);
      setLocallyImported((prev) => new Set(prev).add(dog.id));
      toast.success(`"${dog.name}"을(를) 입양 포털로 가져왔습니다.`);
      onImported();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '가져오기에 실패했습니다.');
    } finally {
      setImportingId(null);
    }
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

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="보호소 강아지 가져오기" size="lg">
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
              return (
                <div key={dog.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-gray-900 truncate">{dog.name}</p>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      {dog.breed || '믹스'} · {dog.gender === 'FEMALE' ? '여아' : '남아'}
                      {dog.shelter?.name ? ` · ${dog.shelter.name}` : ''}
                    </p>
                  </div>
                  {alreadyImported ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-100 text-gray-500 text-xs font-medium flex-shrink-0">
                      <Check className="w-3.5 h-3.5" /> 등록됨
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      loading={importingId === dog.id}
                      onClick={() => handleImport(dog)}
                      className="flex-shrink-0 min-h-[36px]"
                    >
                      가져오기
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
