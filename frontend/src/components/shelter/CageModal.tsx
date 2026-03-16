'use client';

import React, { useState, useEffect } from 'react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import { Cage, Dog } from '@/types';
import { cagesApi, dogsApi } from '@/lib/api';
import { cn, getCageStatusText } from '@/lib/utils';
import DogCard from './DogCard';
import toast from 'react-hot-toast';
import { Search, UserMinus } from 'lucide-react';

interface CageModalProps {
  cage: Cage | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdate?: () => void;
  onDogClick?: (dogId: string) => void;
}

export default function CageModal({ cage, isOpen, onClose, onUpdate, onDogClick }: CageModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Dog[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [notes, setNotes] = useState(cage?.notes || '');
  const [status, setStatus] = useState(cage?.status || 'EMPTY');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (cage) {
      setNotes(cage.notes || '');
      setStatus(cage.status);
    }
  }, [cage]);

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const data = await dogsApi.getAll({ search: searchQuery, status: 'IN_SHELTER' });
      const available = (data.dogs || []).filter((d: Dog) => !d.cageId);
      setSearchResults(available);
    } catch {
      toast.error('검색에 실패했습니다.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleAssign = async (dogId: string) => {
    if (!cage) return;
    try {
      await cagesApi.assignDog(cage.id, dogId);
      toast.success('강아지가 케이지에 배정되었습니다.');
      onUpdate?.();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '배정에 실패했습니다.');
    }
  };

  const handleRemove = async () => {
    if (!cage) return;
    if (!confirm('케이지에서 강아지를 제거하시겠습니까?')) return;
    try {
      await cagesApi.removeDog(cage.id);
      toast.success('강아지가 케이지에서 제거되었습니다.');
      onUpdate?.();
      onClose();
    } catch {
      toast.error('제거에 실패했습니다.');
    }
  };

  const handleSaveCage = async () => {
    if (!cage) return;
    setIsSaving(true);
    try {
      await cagesApi.update(cage.id, { notes, status });
      toast.success('케이지 정보가 저장되었습니다.');
      onUpdate?.();
      onClose();
    } catch {
      toast.error('저장에 실패했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!cage) return null;

  const isOccupied = cage.status === 'OCCUPIED' && cage.dog;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`케이지 #${cage.number}`}
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>닫기</Button>
          <Button loading={isSaving} onClick={handleSaveCage}>저장</Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Cage Info */}
        <div className="bg-gray-50 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-gray-900">케이지 정보</h3>
            <span className={cn(
              'text-xs px-2 py-1 rounded-full font-medium',
              cage.status === 'OCCUPIED' ? 'bg-green-100 text-green-700' :
              cage.status === 'EMPTY' ? 'bg-gray-100 text-gray-600' :
              cage.status === 'HOSPITAL' ? 'bg-orange-100 text-orange-700' :
              cage.status === 'CLEANING' ? 'bg-blue-100 text-blue-700' :
              'bg-red-100 text-red-700'
            )}>
              {getCageStatusText(cage.status)}
            </span>
          </div>
          <Select
            label="케이지 상태"
            value={status}
            onChange={e => setStatus(e.target.value as any)}
            options={[
              { value: 'EMPTY', label: '비어있음' },
              { value: 'OCCUPIED', label: '사용 중' },
              { value: 'HOSPITAL', label: '병원' },
              { value: 'CLEANING', label: '청소 중' },
              { value: 'MAINTENANCE', label: '수리 중' },
            ]}
          />
        </div>

        {/* Cage Notes */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">메모</label>
          <textarea
            rows={2}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-korean-500"
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="케이지에 대한 메모를 입력하세요"
          />
        </div>

        {/* Dog section */}
        {isOccupied ? (
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-gray-900">입주 강아지</h3>
              <Button
                variant="danger"
                size="sm"
                onClick={handleRemove}
              >
                <UserMinus className="w-3.5 h-3.5" />
                강아지 빼기
              </Button>
            </div>
            <div
              className="border border-gray-200 rounded-xl p-3 cursor-pointer hover:bg-gray-50"
              onClick={() => {
                if (cage.dog?.id) {
                  onDogClick?.(cage.dog.id);
                }
              }}
            >
              <DogCard dog={cage.dog!} />
            </div>
          </div>
        ) : cage.status === 'EMPTY' ? (
          <div>
            <h3 className="font-semibold text-gray-900 mb-3">강아지 배정</h3>
            <div className="flex gap-2 mb-3">
              <Input
                placeholder="강아지 이름으로 검색..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
              />
              <Button
                variant="outline"
                onClick={handleSearch}
                loading={isSearching}
                className="flex-shrink-0"
              >
                <Search className="w-4 h-4" />
              </Button>
            </div>
            {searchResults.length > 0 && (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {searchResults.map(dog => (
                  <div
                    key={dog.id}
                    className="flex items-center justify-between border border-gray-200 rounded-lg p-2 hover:bg-gray-50"
                  >
                    <DogCard dog={dog} />
                    <Button size="sm" onClick={() => handleAssign(dog.id)}>
                      배정
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {searchResults.length === 0 && searchQuery && !isSearching && (
              <p className="text-center text-sm text-gray-400 py-4">검색 결과가 없습니다.</p>
            )}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
