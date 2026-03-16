'use client';

import React, { useEffect, useState } from 'react';
import { contentApi, uploadApi } from '@/lib/api';
import { GalleryImage } from '@/types';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { Image, Plus, Trash2, ChevronUp, ChevronDown, Edit3, Save, X } from 'lucide-react';
import toast from 'react-hot-toast';

interface GalleryItem extends GalleryImage {
  isEditing?: boolean;
  editCaption?: string;
}

export default function GalleryManagePage() {
  const [images, setImages] = useState<GalleryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = async () => {
    try {
      const data = await contentApi.getAllAuth();
      setImages((data.gallery || []).map((img: GalleryImage) => ({
        ...img,
        editCaption: img.caption || '',
        isEditing: false,
      })));
    } catch { toast.error('로드 실패'); }
    finally { setIsLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const uploadResult = await uploadApi.uploadImage(file);
      const newImage = await contentApi.create({
        type: 'gallery',
        imageUrl: `http://localhost:3001${uploadResult.url}`,
        order: images.length + 1,
      });
      toast.success('이미지가 추가되었습니다.');
      load();
    } catch { toast.error('업로드 실패'); }
    finally { setIsUploading(false); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('삭제하시겠습니까?')) return;
    try {
      await contentApi.delete(id, 'gallery');
      toast.success('삭제되었습니다.');
      setImages(prev => prev.filter(img => img.id !== id));
    } catch { toast.error('삭제 실패'); }
  };

  const handleSaveCaption = async (item: GalleryItem) => {
    setSavingId(item.id);
    try {
      await contentApi.update(item.id, { type: 'gallery', caption: item.editCaption });
      toast.success('저장되었습니다.');
      setImages(prev => prev.map(i => i.id === item.id ? { ...i, isEditing: false, caption: i.editCaption } : i));
    } catch { toast.error('저장 실패'); }
    finally { setSavingId(null); }
  };

  const handleReorder = async (id: string, direction: 'up' | 'down') => {
    const idx = images.findIndex(i => i.id === id);
    if (direction === 'up' && idx === 0) return;
    if (direction === 'down' && idx === images.length - 1) return;

    const newImages = [...images];
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    [newImages[idx], newImages[swapIdx]] = [newImages[swapIdx], newImages[idx]];

    setImages(newImages);

    try {
      await Promise.all([
        contentApi.update(newImages[idx].id, { type: 'gallery', order: idx + 1 }),
        contentApi.update(newImages[swapIdx].id, { type: 'gallery', order: swapIdx + 1 }),
      ]);
    } catch { toast.error('순서 변경 실패'); load(); }
  };

  if (isLoading) return <div className="flex items-center justify-center py-20"><LoadingSpinner size="lg" /></div>;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">갤러리 관리</h1>
          <p className="text-gray-500 text-sm mt-1">총 {images.length}개 이미지</p>
        </div>
        <label className="cursor-pointer inline-flex items-center gap-2 bg-korean-600 hover:bg-korean-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors">
          {isUploading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Plus className="w-4 h-4" />}
          이미지 추가
          <input type="file" accept="image/*" onChange={handleUpload} className="hidden" disabled={isUploading} />
        </label>
      </div>

      {images.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-gray-100">
          <Image className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p className="text-gray-400">갤러리에 이미지가 없습니다.</p>
          <label className="mt-4 cursor-pointer inline-block">
            <span className="text-primary-600 hover:underline text-sm font-medium">이미지를 추가하세요</span>
            <input type="file" accept="image/*" onChange={handleUpload} className="hidden" />
          </label>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {images.map((img, idx) => (
            <div key={img.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="relative aspect-video">
                <img
                  src={img.url}
                  alt={img.caption || ''}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2 right-2 flex gap-1">
                  <button
                    onClick={() => handleReorder(img.id, 'up')}
                    disabled={idx === 0}
                    className="w-7 h-7 bg-black/40 hover:bg-black/60 text-white rounded-lg flex items-center justify-center disabled:opacity-30"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleReorder(img.id, 'down')}
                    disabled={idx === images.length - 1}
                    className="w-7 h-7 bg-black/40 hover:bg-black/60 text-white rounded-lg flex items-center justify-center disabled:opacity-30"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(img.id)}
                    className="w-7 h-7 bg-red-500/80 hover:bg-red-600 text-white rounded-lg flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="absolute bottom-2 left-2 bg-black/40 text-white text-xs px-2 py-1 rounded-full">
                  #{idx + 1}
                </div>
              </div>

              <div className="p-3 flex items-center gap-2">
                {img.isEditing ? (
                  <>
                    <input
                      className="flex-1 border border-gray-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                      value={img.editCaption || ''}
                      onChange={e => setImages(prev => prev.map(i => i.id === img.id ? { ...i, editCaption: e.target.value } : i))}
                      placeholder="캡션 입력..."
                    />
                    <button
                      onClick={() => setImages(prev => prev.map(i => i.id === img.id ? { ...i, isEditing: false } : i))}
                      className="p-1.5 text-gray-400 hover:text-gray-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleSaveCaption(img)}
                      disabled={savingId === img.id}
                      className="p-1.5 text-primary-600 hover:text-primary-700"
                    >
                      <Save className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <p className="flex-1 text-sm text-gray-600 truncate">{img.caption || '(캡션 없음)'}</p>
                    <button
                      onClick={() => setImages(prev => prev.map(i => i.id === img.id ? { ...i, isEditing: true } : i))}
                      className="p-1.5 text-gray-400 hover:text-primary-600"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
