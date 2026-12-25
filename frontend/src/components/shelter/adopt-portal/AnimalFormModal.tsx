'use client';

import React, { useState, useEffect } from 'react';
import { adoptPortalApi, uploadApi } from '@/lib/api';
import { ADOPT_STATUSES } from '@/lib/adoptConfig';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import { Info, Plus, Star, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { AnimalFormState, EMPTY_ANIMAL, INPUT_CLS, LABEL_CLS } from './shared';

const MAX_PHOTOS = 15;
const MAX_VIDEOS = 2;

interface AnimalFormModalProps {
  animal: AnimalFormState | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function AnimalFormModal({ animal, onClose, onSaved }: AnimalFormModalProps) {
  const [form, setForm] = useState<AnimalFormState>(EMPTY_ANIMAL);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (animal) {
      const initialVideos =
        Array.isArray(animal.videos) && animal.videos.length > 0
          ? animal.videos.filter(Boolean).slice(0, MAX_VIDEOS)
          : animal.video
          ? [animal.video]
          : [];
      setForm({
        ...EMPTY_ANIMAL,
        ...animal,
        photos: animal.photos || [],
        videos: initialVideos.length > 0 ? initialVideos : [''],
        video: initialVideos[0] || '',
      });
    }
  }, [animal]);

  useEffect(() => {
    if (!animal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !uploading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [animal, saving, uploading, onClose]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFiles = Array.from(e.target.files || []);
    const remaining = Math.max(0, MAX_PHOTOS - form.photos.length);
    const files = rawFiles.slice(0, remaining);
    if (files.length === 0) return;
    if (rawFiles.length > remaining) {
      toast(`최대 ${MAX_PHOTOS}장까지 등록 가능하여 ${files.length}장만 업로드합니다.`);
    }
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const f of files) {
        const res = await uploadApi.uploadImage(f);
        urls.push(res.url);
      }
      setForm((prev) => ({ ...prev, photos: [...prev.photos, ...urls] }));
      toast.success(`${urls.length}장 업로드 완료`);
    } catch {
      toast.error('사진 업로드에 실패했습니다.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSetCoverPhoto = (idx: number) => {
    if (idx <= 0) return;
    setForm((prev) => {
      const next = [...prev.photos];
      const [picked] = next.splice(idx, 1);
      next.unshift(picked);
      return { ...prev, photos: next };
    });
  };

  const handleVideoChange = (idx: number, value: string) => {
    setForm((prev) => {
      const next = [...(prev.videos && prev.videos.length > 0 ? prev.videos : [''])];
      next[idx] = value;
      const firstValid = next.map((v) => v.trim()).find(Boolean) || '';
      return { ...prev, videos: next, video: firstValid };
    });
  };

  const handleAddVideoSlot = () => {
    setForm((prev) => {
      const current = prev.videos && prev.videos.length > 0 ? prev.videos : [''];
      if (current.length >= MAX_VIDEOS) return prev;
      return { ...prev, videos: [...current, ''] };
    });
  };

  const handleRemoveVideoSlot = (idx: number) => {
    setForm((prev) => {
      const current = prev.videos && prev.videos.length > 0 ? prev.videos : [''];
      const next = current.filter((_, i) => i !== idx);
      const normalized = next.length > 0 ? next : [''];
      const firstValid = normalized.map((v) => v.trim()).find(Boolean) || '';
      return { ...prev, videos: normalized, video: firstValid };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploading) return;
    if (!form.name.trim()) {
      toast.error('동물 이름을 입력해 주세요.');
      return;
    }
    const cleanedVideos = (form.videos || [])
      .map((v) => v.trim())
      .filter(Boolean)
      .slice(0, MAX_VIDEOS);
    const payload = {
      ...form,
      videos: cleanedVideos,
      video: cleanedVideos[0] || '',
    };
    setSaving(true);
    try {
      if (payload.id) {
        await adoptPortalApi.updateAnimal(payload.id, payload);
        toast.success('동물 정보가 수정되었습니다.');
      } else {
        await adoptPortalApi.createAnimal(payload);
        toast.success('새 동물이 공개 포털에 등록되었습니다.');
      }
      onSaved();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(animal)}
      onClose={() => {
        if (!saving && !uploading) onClose();
      }}
      title={form.id ? `${form.name} 프로필 수정` : '새 동물 공개 프로필 등록'}
      size="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {form.dogId && (
          <div className="flex items-start gap-2 rounded-xl bg-blue-50/70 border border-blue-200/80 px-3.5 py-2.5 text-xs text-blue-800">
            <Info className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
            <span>
              보호소 개체와 연동된 프로필입니다. 입양·임시보호 인계 완료 시 보호소 상태가 자동으로 동기화됩니다.
            </span>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className={LABEL_CLS}>이름 *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>종류</label>
            <select
              value={form.species}
              onChange={(e) => setForm({ ...form, species: e.target.value })}
              className={INPUT_CLS}
            >
              <option>강아지</option>
              <option>고양이</option>
              <option>기타</option>
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>성별</label>
            <select
              value={form.sex}
              onChange={(e) => setForm({ ...form, sex: e.target.value })}
              className={INPUT_CLS}
            >
              <option>여아</option>
              <option>남아</option>
              <option>확인 필요</option>
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>나이</label>
            <input
              placeholder="예: 2살 추정"
              value={form.age}
              onChange={(e) => setForm({ ...form, age: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>몸무게</label>
            <input
              placeholder="예: 12kg"
              value={form.weight}
              onChange={(e) => setForm({ ...form, weight: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>공개 상태</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className={INPUT_CLS}
            >
              {ADOPT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={LABEL_CLS}>한 줄 소개</label>
          <input
            value={form.lead}
            onChange={(e) => setForm({ ...form, lead: e.target.value })}
            placeholder="예: 사람 곁에 있을 때 가장 행복한 아이"
            className={INPUT_CLS}
          />
        </div>

        <div>
          <label className={LABEL_CLS}>성격 · 특징 (줄바꿈으로 구분)</label>
          <textarea
            rows={3}
            value={form.traits}
            onChange={(e) => setForm({ ...form, traits: e.target.value })}
            className={INPUT_CLS}
          />
        </div>

        <div>
          <label className={LABEL_CLS}>건강 · 중성화 · 예방접종 정보</label>
          <input
            value={form.health}
            onChange={(e) => setForm({ ...form, health: e.target.value })}
            className={INPUT_CLS}
          />
        </div>

        <div>
          <label className={LABEL_CLS}>구조 이야기</label>
          <textarea
            rows={3}
            value={form.story}
            onChange={(e) => setForm({ ...form, story: e.target.value })}
            className={INPUT_CLS}
          />
        </div>

        <div>
          <label className={LABEL_CLS}>기다리는 가족</label>
          <textarea
            rows={2}
            value={form.family}
            onChange={(e) => setForm({ ...form, family: e.target.value })}
            className={INPUT_CLS}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-gray-700">
              영상 링크 (최대 {MAX_VIDEOS}개 · 유튜브 / 인스타그램 / 비메오 / MP4 URL)
            </label>
            {(form.videos?.length || 1) < MAX_VIDEOS && (
              <button
                type="button"
                onClick={handleAddVideoSlot}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-korean-50 hover:bg-korean-100 text-korean-700 text-xs font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                영상 추가
              </button>
            )}
          </div>
          <div className="space-y-2">
            {(form.videos && form.videos.length > 0 ? form.videos : ['']).map((videoUrl, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-gray-500 bg-gray-100 px-2 py-1 rounded-lg flex-shrink-0">
                  영상 {idx + 1}
                </span>
                <div className="relative flex-1">
                  <input
                    type="text"
                    placeholder="https://youtu.be/... 또는 https://www.instagram.com/..."
                    value={videoUrl}
                    onChange={(e) => handleVideoChange(idx, e.target.value)}
                    className={`${INPUT_CLS} pr-8`}
                  />
                  {(videoUrl || (form.videos?.length || 0) > 1) && (
                    <button
                      type="button"
                      aria-label={`영상 ${idx + 1} 삭제`}
                      onClick={() => handleRemoveVideoSlot(idx)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label className="block text-xs font-semibold text-gray-700">
              사진 ({form.photos.length} / {MAX_PHOTOS}장)
            </label>
            <span className="text-[11px] text-gray-400">첫 번째 사진이 대표 이미지로 노출됩니다</span>
          </div>
          {form.photos.length > 0 && (
            <div className="flex flex-wrap gap-2.5 mb-2.5">
              {form.photos.map((src, idx) => (
                <div
                  key={`${src}-${idx}`}
                  className={`relative w-24 h-24 rounded-xl overflow-hidden border ${
                    idx === 0 ? 'border-korean-500 ring-2 ring-korean-200' : 'border-gray-200'
                  }`}
                >
                  <img src={src} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    aria-label="사진 삭제"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        photos: prev.photos.filter((_, i) => i !== idx),
                      }))
                    }
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  {idx === 0 ? (
                    <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-korean-600 text-white text-[10px] font-bold shadow-sm">
                      <Star className="w-2.5 h-2.5 fill-current" /> 대표
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label="대표 사진으로 설정"
                      onClick={() => handleSetCoverPhoto(idx)}
                      className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/70 hover:bg-korean-600 text-white text-[10px] font-semibold transition-colors"
                    >
                      대표
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {form.photos.length < MAX_PHOTOS && (
            <label
              className={`flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-gray-200 rounded-xl text-sm text-gray-600 hover:border-korean-400 hover:bg-korean-50/40 transition-colors ${
                uploading ? 'opacity-60 cursor-wait' : 'cursor-pointer'
              }`}
            >
              <Upload className="w-4 h-4 text-korean-600" />
              <span>
                {uploading ? '사진 업로드 중...' : `사진 선택 (최대 ${MAX_PHOTOS}장)`}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={uploading}
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </label>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
          <Button type="button" variant="outline" disabled={saving || uploading} onClick={onClose}>
            취소
          </Button>
          <Button type="submit" loading={saving} disabled={uploading}>
            저장 및 포털 반영
          </Button>
        </div>
      </form>
    </Modal>
  );
}
