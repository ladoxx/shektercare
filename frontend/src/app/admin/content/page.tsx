'use client';

import React, { useEffect, useState } from 'react';
import { contentApi, uploadApi } from '@/lib/api';
import { WebsiteContent } from '@/types';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import {
  FileText, Save, Camera, Plus, Eye, EyeOff, ExternalLink,
  Image as ImageIcon, Type, AlignLeft, BarChart2, Megaphone, X, Check
} from 'lucide-react';
import toast from 'react-hot-toast';
import Link from 'next/link';

interface ContentItem extends WebsiteContent {
  isEditing?: boolean;
  editTitle?: string;
  editContent?: string;
  editImageUrl?: string;
}

const SECTION_META: Record<string, { label: string; description: string; icon: any; color: string; hasImage: boolean }> = {
  hero: {
    label: 'Hero 섹션',
    description: '메인 페이지 최상단 전체화면 배경 이미지와 타이틀',
    icon: ImageIcon,
    color: 'bg-purple-100 text-purple-600',
    hasImage: true,
  },
  about: {
    label: '단체 소개 섹션',
    description: '단체 소개 텍스트와 이미지',
    icon: Type,
    color: 'bg-blue-100 text-blue-600',
    hasImage: true,
  },
  contact: {
    label: '연락처 정보',
    description: '주소:/전화:/이메일:/운영시간: 형식으로 한 줄씩 → 문의 페이지에 반영됨',
    icon: AlignLeft,
    color: 'bg-green-100 text-green-600',
    hasImage: false,
  },
  stats: {
    label: '통계 수치',
    description: '숫자|설명 형식으로 한 줄씩 (예: 500+|구조된 동물)',
    icon: BarChart2,
    color: 'bg-orange-100 text-orange-600',
    hasImage: false,
  },
  cta: {
    label: 'CTA 섹션',
    description: '하단 행동 유도 섹션 제목과 설명 문구',
    icon: Megaphone,
    color: 'bg-pink-100 text-pink-600',
    hasImage: false,
  },
};

const DEFAULT_SECTIONS = ['hero', 'about', 'contact', 'stats', 'cta'];

export default function ContentPage() {
  const [items, setItems] = useState<ContentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSection, setNewSection] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const load = async () => {
    try {
      const data = await contentApi.getAllAuth();
      setItems((data.content || []).map((c: WebsiteContent) => ({
        ...c,
        editTitle: c.title || '',
        editContent: c.content || '',
        editImageUrl: c.imageUrl || '',
        isEditing: false,
      })));
    } catch { toast.error('로드 실패'); }
    finally { setIsLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleSave = async (item: ContentItem) => {
    setSavingId(item.id);
    try {
      await contentApi.update(item.id, {
        title: item.editTitle,
        content: item.editContent,
        imageUrl: item.editImageUrl,
      });
      toast.success('저장되었습니다.');
      setItems(prev => prev.map(i =>
        i.id === item.id
          ? { ...i, isEditing: false, title: i.editTitle, content: i.editContent, imageUrl: i.editImageUrl }
          : i
      ));
    } catch { toast.error('저장 실패 - 권한을 확인해주세요.'); }
    finally { setSavingId(null); }
  };

  const handleToggleVisible = async (item: ContentItem) => {
    try {
      await contentApi.update(item.id, { isVisible: !item.isVisible });
      setItems(prev => prev.map(i => i.id === item.id ? { ...i, isVisible: !i.isVisible } : i));
      toast.success(item.isVisible ? '숨김 처리되었습니다.' : '표시 처리되었습니다.');
    } catch { toast.error('처리 실패'); }
  };

  const handleImageUpload = async (itemId: string, file: File) => {
    try {
      const result = await uploadApi.uploadImage(file);
      setItems(prev => prev.map(i => i.id === itemId ? { ...i, editImageUrl: result.url } : i));
      toast.success('이미지 업로드 완료');
    } catch { toast.error('이미지 업로드 실패'); }
  };

  const DEFAULT_CONTENT: Record<string, { title: string; content: string }> = {
    hero: { title: '동물을 위한 따뜻한 손길', content: '버려진 동물들에게 새로운 삶의 기회를 드립니다. 함께하면 더 나은 세상을 만들 수 있습니다.' },
    about: { title: '동물과 함께하는 이야기', content: '저희 단체는 버려지고 학대받는 동물들을 구조하여 건강한 새 보금자리를 찾아드리고 있습니다.' },
    contact: { title: '연락처', content: '전화: +82 2-555-0100\n이메일: info@animalcare.or.kr\n운영시간: 평일 09:00-18:00' },
    stats: { title: '통계', content: '500+|구조된 동물\n100+|입양 완료\n50+|자원봉사자\n8+|활동 연수' },
    cta: { title: '함께 변화를 만들어요', content: '자원봉사, 후원, 입양을 통해 동물들에게 새로운 희망을 선물하세요.' },
  };

  const handleCreateSection = async () => {
    if (!newSection) { toast.error('섹션을 선택하세요.'); return; }
    setIsCreating(true);
    try {
      await contentApi.create({
        section: newSection,
        title: newTitle || DEFAULT_CONTENT[newSection]?.title || '',
        content: newContent || DEFAULT_CONTENT[newSection]?.content || '',
        isVisible: true,
      });
      toast.success('섹션이 생성되었습니다.');
      setShowAddForm(false);
      setNewSection(''); setNewTitle(''); setNewContent('');
      load();
    } catch { toast.error('생성 실패'); }
    finally { setIsCreating(false); }
  };

  const handleCreateAllMissing = async () => {
    setIsCreating(true);
    try {
      for (const s of missingSections) {
        const def = DEFAULT_CONTENT[s] || { title: '', content: '' };
        await contentApi.create({ section: s, title: def.title, content: def.content, isVisible: true });
      }
      toast.success(`${missingSections.length}개 섹션이 생성되었습니다.`);
      load();
    } catch { toast.error('일부 섹션 생성 실패'); }
    finally { setIsCreating(false); }
  };

  const existingSections = items.map(i => i.section);
  const missingSections = DEFAULT_SECTIONS.filter(s => !existingSections.includes(s));

  if (isLoading) return <div className="flex items-center justify-center py-20"><LoadingSpinner size="lg" /></div>;

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">콘텐츠 관리</h1>
          <p className="text-gray-500 text-sm mt-1">웹사이트 각 섹션의 내용을 수정하세요</p>
        </div>
        <div className="flex gap-2">
          <Link href="/" target="_blank">
            <Button variant="outline" size="sm">
              <ExternalLink className="w-3.5 h-3.5" />
              사이트 미리보기
            </Button>
          </Link>
          {missingSections.length > 0 && (
            <Button size="sm" onClick={() => setShowAddForm(true)}>
              <Plus className="w-3.5 h-3.5" />
              섹션 추가
            </Button>
          )}
        </div>
      </div>

      {/* Missing sections notice */}
      {missingSections.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <div className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0">⚠️</div>
          <div className="flex-1">
            <p className="text-sm font-medium text-amber-800">누락된 섹션이 있습니다</p>
            <p className="text-xs text-amber-600 mt-1">
              다음 섹션이 DB에 없습니다: <strong>{missingSections.join(', ')}</strong>
            </p>
            <button
              onClick={handleCreateAllMissing}
              disabled={isCreating}
              className="mt-2 text-xs bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1"
            >
              {isCreating ? (
                <div className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Plus className="w-3 h-3" />
              )}
              누락 섹션 모두 자동 생성
            </button>
          </div>
        </div>
      )}

      {/* Add Section Form */}
      {showAddForm && (
        <div className="bg-white rounded-2xl border border-korean-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">새 섹션 추가</h2>
            <button onClick={() => setShowAddForm(false)} className="p-1 text-gray-400 hover:text-gray-600">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">섹션 선택 *</label>
            <select
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              value={newSection}
              onChange={e => setNewSection(e.target.value)}
            >
              <option value="">선택하세요</option>
              {missingSections.map(s => (
                <option key={s} value={s}>{SECTION_META[s]?.label || s} ({s})</option>
              ))}
            </select>
            {newSection && SECTION_META[newSection] && (
              <p className="text-xs text-gray-500 mt-1">{SECTION_META[newSection].description}</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">제목</label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              placeholder="섹션 제목..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">내용</label>
            <textarea
              rows={3}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-korean-500"
              value={newContent}
              onChange={e => setNewContent(e.target.value)}
              placeholder="내용 입력..."
            />
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" size="sm" onClick={() => setShowAddForm(false)}>취소</Button>
            <Button size="sm" loading={isCreating} onClick={handleCreateSection} disabled={!newSection}>
              <Check className="w-3.5 h-3.5" />
              생성
            </Button>
          </div>
        </div>
      )}

      {/* Content Items */}
      {items.map(item => {
        const meta = SECTION_META[item.section];
        const Icon = meta?.icon || FileText;

        return (
          <div key={item.id} className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${!item.isVisible ? 'opacity-60' : ''}`}>
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${meta?.color || 'bg-gray-100 text-gray-500'}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold text-gray-900 text-sm">{meta?.label || item.section}</h2>
                    <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full hidden sm:inline">{item.section}</span>
                    {!item.isVisible && <span className="text-xs bg-red-100 text-red-500 px-2 py-0.5 rounded-full">숨김</span>}
                  </div>
                  {meta?.description && (
                    <p className="text-xs text-gray-400 mt-0.5 truncate">{meta.description}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  onClick={() => handleToggleVisible(item)}
                  className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                  title={item.isVisible ? '숨기기' : '표시하기'}
                >
                  {item.isVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
                {item.isEditing ? (
                  <>
                    <Button variant="ghost" size="sm" onClick={() => setItems(prev => prev.map(i => i.id === item.id ? { ...i, isEditing: false } : i))}>
                      취소
                    </Button>
                    <Button size="sm" loading={savingId === item.id} onClick={() => handleSave(item)}>
                      <Save className="w-3.5 h-3.5" />
                      저장
                    </Button>
                  </>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => setItems(prev => prev.map(i => i.id === item.id ? { ...i, isEditing: true } : i))}>
                    수정
                  </Button>
                )}
              </div>
            </div>

            <div className="p-6 space-y-4">
              {/* Title */}
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1 uppercase tracking-wide">제목</label>
                {item.isEditing ? (
                  <input
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
                    value={item.editTitle || ''}
                    onChange={e => setItems(prev => prev.map(i => i.id === item.id ? { ...i, editTitle: e.target.value } : i))}
                    placeholder="제목 입력..."
                  />
                ) : (
                  <p className="text-sm text-gray-800 bg-gray-50 rounded-lg px-3 py-2 min-h-[36px]">
                    {item.title || <span className="text-gray-300 italic">제목 없음</span>}
                  </p>
                )}
              </div>

              {/* Content */}
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1 uppercase tracking-wide">
                  내용
                  {item.section === 'stats' && <span className="ml-1 text-orange-500 normal-case">(형식: 숫자|설명, 한 줄씩)</span>}
                  {item.section === 'contact' && <span className="ml-1 text-green-500 normal-case">(전화, 이메일 등 한 줄씩)</span>}
                </label>
                {item.isEditing ? (
                  <textarea
                    rows={item.section === 'stats' || item.section === 'contact' ? 5 : 4}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-korean-500"
                    value={item.editContent || ''}
                    onChange={e => setItems(prev => prev.map(i => i.id === item.id ? { ...i, editContent: e.target.value } : i))}
                    placeholder={
                      item.section === 'stats'
                        ? '500+|구조된 동물\n100+|입양 완료\n50+|자원봉사자\n8+|활동 연수'
                        : item.section === 'contact'
                        ? '주소: 서울특별시 마포구 동물보호길 15\n전화: +82 2-555-0100\n이메일: info@animalcare.or.kr\n운영시간: 평일 09:00-18:00'
                        : '내용 입력...'
                    }
                  />
                ) : (
                  <p className="text-sm text-gray-800 bg-gray-50 rounded-lg px-3 py-2 whitespace-pre-wrap min-h-[60px]">
                    {item.content || <span className="text-gray-300 italic">내용 없음</span>}
                  </p>
                )}
              </div>

              {/* Image (hero, about only) */}
              {meta?.hasImage && (
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1 uppercase tracking-wide">이미지</label>
                  {item.isEditing ? (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <input
                          className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
                          value={item.editImageUrl || ''}
                          onChange={e => setItems(prev => prev.map(i => i.id === item.id ? { ...i, editImageUrl: e.target.value } : i))}
                          placeholder="https://... 또는 업로드"
                        />
                        <label className="cursor-pointer border border-gray-300 rounded-lg px-3 py-2 text-sm hover:bg-gray-50 flex items-center gap-1 whitespace-nowrap text-gray-700">
                          <Camera className="w-4 h-4" />
                          업로드
                          <input type="file" accept="image/*" className="hidden"
                            onChange={e => { const f = e.target.files?.[0]; if (f) handleImageUpload(item.id, f); }} />
                        </label>
                      </div>
                      {item.editImageUrl && (
                        <img src={item.editImageUrl} alt="미리보기" className="w-full h-32 object-cover rounded-lg" />
                      )}
                    </div>
                  ) : (
                    item.imageUrl
                      ? <img src={item.imageUrl} alt="preview" className="w-full h-32 object-cover rounded-lg" />
                      : <div className="w-full h-20 bg-gray-50 rounded-lg flex items-center justify-center text-gray-300 text-sm">이미지 없음</div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {items.length === 0 && (
        <div className="text-center py-16 text-gray-400">
          <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="mb-4">콘텐츠가 없습니다.</p>
          <Button onClick={() => setShowAddForm(true)}><Plus className="w-4 h-4" />섹션 추가하기</Button>
        </div>
      )}
    </div>
  );
}
