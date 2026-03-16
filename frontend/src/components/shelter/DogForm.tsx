'use client';

import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import { sheltersApi, sectionsApi, cagesApi, dogsApi, uploadApi } from '@/lib/api';
import { Shelter, ShelterSection, Cage } from '@/types';
import toast from 'react-hot-toast';
import { Camera } from 'lucide-react';

const dogSchema = z.object({
  name: z.string().min(1, '이름을 입력하세요'),
  registrationNumber: z.string().optional(),
  breed: z.string().optional(),
  gender: z.string().default('MALE'),
  age: z.string().optional(),
  weight: z.string().optional(),
  color: z.string().optional(),
  character: z.string().optional(),
  healthStatus: z.string().optional(),
  vaccineStatus: z.string().optional(),
  neutered: z.boolean().default(false),
  arrivalDate: z.string().optional(),
  shelterId: z.string().min(1, '보호소를 선택하세요'),
  sectionId: z.string().optional(),
  cageId: z.string().optional(),
  status: z.string().default('IN_SHELTER'),
  specialCare: z.boolean().default(false),
  notes: z.string().optional(),
});

type DogFormData = z.infer<typeof dogSchema>;

interface DogFormProps {
  onSuccess: () => void;
  onCancel: () => void;
  defaultShelterId?: string;
  defaultSectionId?: string;
}

export default function DogForm({ onSuccess, onCancel, defaultShelterId, defaultSectionId }: DogFormProps) {
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [sections, setSections] = useState<ShelterSection[]>([]);
  const [cages, setCages] = useState<Cage[]>([]);
  const [photo, setPhoto] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<DogFormData>({
    resolver: zodResolver(dogSchema),
    defaultValues: {
      gender: 'MALE',
      status: 'IN_SHELTER',
      neutered: false,
      specialCare: false,
      shelterId: defaultShelterId || '',
      sectionId: defaultSectionId || '',
      arrivalDate: new Date().toISOString().split('T')[0],
    },
  });

  const selectedShelterId = watch('shelterId');
  const selectedSectionId = watch('sectionId');

  useEffect(() => {
    sheltersApi.getAll().then(setShelters).catch(console.error);
  }, []);

  useEffect(() => {
    if (selectedShelterId) {
      sectionsApi.getByShelter(selectedShelterId).then(setSections).catch(console.error);
    }
  }, [selectedShelterId]);

  useEffect(() => {
    if (selectedSectionId) {
      cagesApi.getBySection(selectedSectionId).then((data: Cage[]) => {
        setCages(data.filter(c => c.status === 'EMPTY'));
      }).catch(console.error);
    }
  }, [selectedSectionId]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await uploadApi.uploadImage(file);
      setPhoto(result.url);
      toast.success('사진 업로드 완료');
    } catch {
      toast.error('사진 업로드 실패');
    }
  };

  const onSubmit = async (data: DogFormData) => {
    setIsSubmitting(true);
    try {
      await dogsApi.create({
        ...data,
        photo,
        age: data.age ? parseInt(data.age) : undefined,
        weight: data.weight ? parseFloat(data.weight) : undefined,
        cageId: data.cageId || undefined,
        sectionId: data.sectionId || undefined,
      });
      toast.success('강아지가 등록되었습니다.');
      onSuccess();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '등록에 실패했습니다.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {/* Photo */}
      <div className="flex flex-col items-center">
        <div className="w-24 h-24 rounded-full bg-gray-100 overflow-hidden relative">
          {photo ? (
            <img
              src={photo.startsWith('http') ? photo : `http://localhost:3001${photo}`}
              alt="dog"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-300">
              <Camera className="w-8 h-8" />
            </div>
          )}
        </div>
        <label className="mt-2 cursor-pointer text-sm text-korean-600 hover:text-korean-700 font-medium">
          사진 업로드
          <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Input label="이름 *" error={errors.name?.message} {...register('name')} />
        <Input label="등록번호" {...register('registrationNumber')} />
        <Input label="품종" {...register('breed')} />
        <Select
          label="성별"
          options={[{ value: 'MALE', label: '수컷' }, { value: 'FEMALE', label: '암컷' }]}
          {...register('gender')}
        />
        <Input label="나이 (살)" type="number" {...register('age')} />
        <Input label="체중 (kg)" type="number" step="0.1" {...register('weight')} />
        <Input label="색상" {...register('color')} />
        <Input label="입소일" type="date" {...register('arrivalDate')} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Input label="건강 상태" {...register('healthStatus')} placeholder="예: 건강, 치료 중" />
        <Input label="백신 상태" {...register('vaccineStatus')} placeholder="예: 완료, 부분" />
      </div>

      <div className="flex gap-6">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" className="w-4 h-4 rounded" {...register('neutered')} />
          <span className="text-sm text-gray-700">중성화 완료</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" className="w-4 h-4 rounded" {...register('specialCare')} />
          <span className="text-sm text-gray-700">특별 관리 필요</span>
        </label>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Select
          label="보호소 *"
          error={errors.shelterId?.message}
          placeholder="보호소 선택"
          options={shelters.map(s => ({ value: s.id, label: s.name }))}
          {...register('shelterId')}
        />
        <Select
          label="구역"
          placeholder="구역 선택"
          options={sections.map(s => ({ value: s.id, label: s.name }))}
          {...register('sectionId')}
          disabled={!selectedShelterId}
        />
        <Select
          label="케이지"
          placeholder="케이지 선택"
          options={cages.map(c => ({ value: c.id, label: `${c.number}번` }))}
          {...register('cageId')}
          disabled={!selectedSectionId}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">성격</label>
        <textarea
          rows={2}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-korean-500"
          placeholder="성격 설명을 입력하세요"
          {...register('character')}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">비고</label>
        <textarea
          rows={2}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-korean-500"
          placeholder="특이사항을 입력하세요"
          {...register('notes')}
        />
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button variant="ghost" type="button" onClick={onCancel}>취소</Button>
        <Button type="submit" loading={isSubmitting}>강아지 등록</Button>
      </div>
    </form>
  );
}
