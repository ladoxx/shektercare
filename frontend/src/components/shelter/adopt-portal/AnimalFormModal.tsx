'use client';

import React, { useState, useEffect } from 'react';
import { adoptPortalApi, uploadApi } from '@/lib/api';
import { ADOPT_STATUSES } from '@/lib/adoptConfig';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import { Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { AnimalFormState, EMPTY_ANIMAL, INPUT_CLS, LABEL_CLS } from './shared';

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
      setForm({ ...EMPTY_ANIMAL, ...animal, photos: animal.photos || [] });
    }
  }, [animal]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, Math.max(0, 5 - form.photos.length));
    if (files.length === 0) return;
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('동물 이름을 입력해 주세요.');
      return;
    }
    setSaving(true);
    try {
      if (form.id) {
        await adoptPortalApi.updateAnimal(form.id, form);
        toast.success('동물 정보가 수정되었습니다.');
      } else {
        await adoptPortalApi.createAnimal(form);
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
      onClose={onClose}
      title={form.id ? `${form.name} 프로필 수정` : '새 동물 공개 프로필 등록'}
      size="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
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

        <div>
          <label className={LABEL_CLS}>인스타그램 영상 링크 (선택)</label>
          <input
            type="url"
            placeholder="https://www.instagram.com/..."
            value={form.video}
            onChange={(e) => setForm({ ...form, video: e.target.value })}
            className={INPUT_CLS}
          />
        </div>

        <div>
          <label className={LABEL_CLS}>사진 ({form.photos.length} / 5장)</label>
          {form.photos.length > 0 && (
            <div className="flex flex-wrap gap-2.5 mb-2.5">
              {form.photos.map((src, idx) => (
                <div key={idx} className="relative w-20 h-20 rounded-xl overflow-hidden border border-gray-200">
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
                    className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {form.photos.length < 5 && (
            <label className="flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-gray-200 rounded-xl text-sm text-gray-600 hover:border-korean-400 hover:bg-korean-50/40 cursor-pointer transition-colors">
              <Upload className="w-4 h-4 text-korean-600" />
              <span>{uploading ? '사진 업로드 중...' : '사진 선택 (최대 5장)'}</span>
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
          <Button type="button" variant="outline" onClick={onClose}>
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
