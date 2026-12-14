'use client';

import React, { useState, useEffect } from 'react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import Select from '@/components/ui/Select';
import { Cage, Dog } from '@/types';
import { cagesApi, dogsApi } from '@/lib/api';
import { cn, getCageStatusText } from '@/lib/utils';
import DogCard from './DogCard';
import toast from 'react-hot-toast';
import { Search, UserMinus, RefreshCw, Trash2 } from 'lucide-react';

interface CageModalProps {
  cage: Cage | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdate?: () => void;
  onDogClick?: (dogId: string) => void;
}

export default function CageModal({ cage, isOpen, onClose, onUpdate, onDogClick }: CageModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [allUnassigned, setAllUnassigned] = useState<Dog[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [notes, setNotes] = useState(cage?.notes || '');
  const [status, setStatus] = useState(cage?.status || 'EMPTY');
  const [capacity, setCapacity] = useState<number>(cage?.capacity ?? 1);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [removingDogId, setRemovingDogId] = useState<string | null>(null);

  const dogs = cage?.dogs ?? (cage?.dog ? [cage.dog] : []);
  const cageCapacity = cage?.capacity ?? 1;
  const canAssignMore = dogs.length < cageCapacity;

  useEffect(() => {
    if (cage) {
      setNotes(cage.notes || '');
      setStatus(cage.status);
      setCapacity(cage.capacity ?? 1);
    }
  }, [cage]);

  // 빈 케이지 혹은 정원 여유 있을 때 미배정 강아지 로드
  useEffect(() => {
    if (isOpen && (cage?.status === 'EMPTY' || canAssignMore)) {
      loadUnassigned();
    } else {
      setAllUnassigned([]);
      setSearchQuery('');
    }
  }, [isOpen, cage?.id]);

  const loadUnassigned = async () => {
    setIsSearching(true);
    try {
      const targetShelterId = (cage as any)?.section?.shelterId || (cage as any)?.shelterId;
      const data = await dogsApi.getAll({
        status: 'IN_SHELTER',
        limit: 200,
        ...(targetShelterId ? { shelterId: targetShelterId } : {}),
      });
      const available = (data.dogs || []).filter((d: Dog) => !d.cageId);
      setAllUnassigned(available);
    } catch {
      toast.error('강아지 목록을 불러오지 못했습니다.');
    } finally {
      setIsSearching(false);
    }
  };

  const searchResults = searchQuery.trim()
    ? allUnassigned.filter(d =>
        d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (d.breed || '').toLowerCase().includes(searchQuery.toLowerCase())
      )
    : allUnassigned;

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

  const handleRemove = async (dogId: string, dogName: string) => {
    if (!cage) return;
    if (!confirm(`${dogName}을(를) 케이지에서 제거하시겠습니까?`)) return;
    setRemovingDogId(dogId);
    try {
      await cagesApi.removeDog(cage.id, dogId);
      toast.success('강아지가 케이지에서 제거되었습니다.');
      onUpdate?.();
      onClose();
    } catch {
      toast.error('제거에 실패했습니다.');
    } finally {
      setRemovingDogId(null);
    }
  };

  const handleDelete = async () => {
    if (!cage) return;
    if (dogs.length > 0) {
      toast.error('케이지에 강아지가 있습니다. 먼저 강아지를 이동시키세요.');
      return;
    }
    if (!confirm(`케이지 #${cage.number}을(를) 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.`)) return;
    setIsDeleting(true);
    try {
      await cagesApi.delete(cage.id);
      toast.success(`케이지 #${cage.number}이(가) 삭제되었습니다.`);
      onUpdate?.();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '삭제에 실패했습니다.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSaveCage = async () => {
    if (!cage) return;
    setIsSaving(true);
    try {
      await cagesApi.update(cage.id, { notes, status, capacity });
      toast.success('케이지 정보가 저장되었습니다.');
      onUpdate?.();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '저장에 실패했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!cage) return null;

  const isOccupied = cage.status === 'OCCUPIED' && dogs.length > 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`케이지 #${cage.number}`}
      size="md"
      footer={
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="danger"
            size="sm"
            loading={isDeleting}
            onClick={handleDelete}
            disabled={dogs.length > 0}
            title={dogs.length > 0 ? '강아지가 있는 케이지는 삭제할 수 없습니다' : '케이지 삭제'}
          >
            <Trash2 className="w-3.5 h-3.5" />
            삭제
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>닫기</Button>
            <Button loading={isSaving} onClick={handleSaveCage}>저장</Button>
          </div>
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
          <div className="space-y-3">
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
            {/* Capacity toggle */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">케이지 정원</label>
              <div className="flex gap-2">
                {[1, 2].map(val => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setCapacity(val)}
                    className={cn(
                      'flex-1 py-1.5 rounded-lg text-sm font-medium border transition-colors',
                      capacity === val
                        ? 'bg-korean-600 text-white border-korean-600'
                        : 'bg-white text-gray-600 border-gray-300 hover:border-korean-400'
                    )}
                  >
                    {val}마리
                  </button>
                ))}
              </div>
            </div>
          </div>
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

        {/* Dogs in cage */}
        {isOccupied && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-gray-900">
                입주 강아지
                <span className="ml-2 text-xs text-gray-400 font-normal">{dogs.length}/{cageCapacity}마리</span>
              </h3>
            </div>
            <div className="space-y-2">
              {dogs.map(dog => (
                <div key={dog.id} className="flex items-center gap-2 border border-gray-200 rounded-xl p-2">
                  <div
                    className="flex-1 cursor-pointer hover:bg-gray-50 rounded-lg"
                    onClick={() => onDogClick?.(dog.id)}
                  >
                    <DogCard dog={dog} />
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    loading={removingDogId === dog.id}
                    onClick={() => handleRemove(dog.id, dog.name)}
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    빼기
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Assign dog section — show when there is room */}
        {(cage.status === 'EMPTY' || (cage.status === 'OCCUPIED' && canAssignMore)) && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-gray-900">강아지 배정</h3>
              <div className="flex items-center gap-2">
                {!isSearching && (
                  <span className="text-xs text-gray-400">케이지 없는 강아지 {allUnassigned.length}마리</span>
                )}
                <button onClick={loadUnassigned} className="text-gray-400 hover:text-gray-600" title="새로고침">
                  <RefreshCw className={`w-3.5 h-3.5 ${isSearching ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="이름 또는 품종으로 검색..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
              />
            </div>
            {isSearching ? (
              <p className="text-center text-sm text-gray-400 py-4">불러오는 중...</p>
            ) : searchResults.length > 0 ? (
              <div className="space-y-2 max-h-52 overflow-y-auto">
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
            ) : (
              <p className="text-center text-sm text-gray-400 py-4">
                {allUnassigned.length === 0 ? '케이지 없는 강아지가 없습니다.' : '검색 결과가 없습니다.'}
              </p>
            )}
          </div>
        )}

        {/* Full cage message */}
        {cage.status === 'OCCUPIED' && !canAssignMore && (
          <p className="text-center text-sm text-gray-400 bg-gray-50 rounded-lg py-3">
            케이지가 가득 찼습니다 ({dogs.length}/{cageCapacity}마리). 정원을 늘리려면 위에서 변경하세요.
          </p>
        )}
      </div>
    </Modal>
  );
}
