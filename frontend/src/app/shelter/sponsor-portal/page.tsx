'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  HeartHandshake,
  ImagePlus,
  Images,
  Loader2,
  PawPrint,
  Pin,
  Plus,
  Search,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { dogsApi, sponsorPortalApi } from '@/lib/api';
import { usePermissions } from '@/hooks/usePermission';
import { useAuth } from '@/lib/auth';
import { UserRole } from '@/types';
import SponsorStatusTag, { SPONSOR_STATUSES } from '@/components/public/sponsor/SponsorStatusTag';
import SponsorDetailView, { SponsorPostItem } from '@/components/public/sponsor/SponsorDetailView';

const MAX_PHOTOS = 15;
const MAX_VIDEOS = 2;

function getDogGalleryPhotos(dog: any): string[] {
  if (Array.isArray(dog?.photos) && dog.photos.length > 0) {
    return dog.photos.filter(Boolean).slice(0, 5);
  }
  return dog?.photo ? [dog.photo] : [];
}

const EMPTY_FORM = {
  id: '',
  dogName: '',
  title: '',
  species: '믹스견',
  sex: '추정 중',
  age: '',
  weight: '',
  status: '긴급 구조 · 치료',
  summary: '',
  rescueStory: '',
  supportPlea: '',
  sponsorUrl: '',
  photos: [] as string[],
  videoUrl: '',
  videos: [''] as string[],
  isVisible: false,
  order: 0,
};

function sanitizePreviewVideoUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export default function SponsorPortalAdminPage() {
  const { user } = useAuth();
  const perms = usePermissions(['sponsor_portal_view', 'sponsor_portal_manage', 'dog_view']);
  const isSuperAdmin = user?.role === UserRole.SUPER_ADMIN;
  const canManage = isSuperAdmin || perms.sponsor_portal_manage;
  const canView = isSuperAdmin || perms.sponsor_portal_view || perms.sponsor_portal_manage;
  const canImportDog = isSuperAdmin || perms.dog_view;

  const [posts, setPosts] = useState<SponsorPostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'public' | 'draft'>('all');

  // Portal settings modal
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [savedSettings, setSavedSettings] = useState({
    defaultSponsorUrl: 'https://link.inpock.co.kr/carekorea',
    bankName: '하나은행',
    bankAccount: '350-910009-45704',
    bankHolder: '사단법인 동물권단체케어',
    bankDepositNote: '입금 시 *구조예금* 또는 아이 이름으로 표기해 주세요',
    heroHeadline: '',
    heroDescription: '',
  });
  const [settingsForm, setSettingsForm] = useState({
    defaultSponsorUrl: 'https://link.inpock.co.kr/carekorea',
    bankName: '하나은행',
    bankAccount: '350-910009-45704',
    bankHolder: '사단법인 동물권단체케어',
    bankDepositNote: '입금 시 *구조예금* 또는 아이 이름으로 표기해 주세요',
    heroHeadline: '',
    heroDescription: '',
  });

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingVideoSlot, setUploadingVideoSlot] = useState<number | null>(null);
  const uploadingVideo = uploadingVideoSlot !== null;

  // Fullscreen draft/post preview
  const [previewPost, setPreviewPost] = useState<SponsorPostItem | null>(null);
  const [reorderingId, setReorderingId] = useState<string | null>(null);

  // Import dog modal
  const [importOpen, setImportOpen] = useState(false);
  const [dogSearch, setDogSearch] = useState('');
  const [dogResults, setDogResults] = useState<any[]>([]);
  const [dogLoading, setDogLoading] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [pendingImportDog, setPendingImportDog] = useState<any | null>(null);
  const [importSelectedPhotos, setImportSelectedPhotos] = useState<string[]>([]);

  const loadPosts = async () => {
    setLoading(true);
    try {
      const res = await sponsorPortalApi.getAdminPosts();
      setPosts(Array.isArray(res?.posts) ? res.posts : []);
      if (res?.settings) {
        const nextSettings = {
          defaultSponsorUrl: res.settings.defaultSponsorUrl || 'https://link.inpock.co.kr/carekorea',
          bankName: res.settings.bankName || '하나은행',
          bankAccount: res.settings.bankAccount || '350-910009-45704',
          bankHolder: res.settings.bankHolder || '사단법인 동물권단체케어',
          bankDepositNote:
            res.settings.bankDepositNote || '입금 시 *구조예금* 또는 아이 이름으로 표기해 주세요',
          heroHeadline: res.settings.heroHeadline || '',
          heroDescription: res.settings.heroDescription || '',
        };
        setSavedSettings(nextSettings);
        setSettingsForm(nextSettings);
      }
    } catch {
      toast.error('대모·대부 목록을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canView) loadPosts();
  }, [canView]);

  const openSettingsModal = () => {
    setSettingsForm(savedSettings);
    setSettingsOpen(true);
  };

  const closeSettingsModal = () => {
    setSettingsForm(savedSettings);
    setSettingsOpen(false);
  };

  useEffect(() => {
    if (!previewPost && !settingsOpen && !importOpen && !modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (previewPost) {
        setPreviewPost(null);
      } else if (settingsOpen) {
        setSettingsForm(savedSettings);
        setSettingsOpen(false);
      } else if (importOpen) {
        setImportOpen(false);
        setPendingImportDog(null);
        setImportSelectedPhotos([]);
      } else if (modalOpen) {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewPost, settingsOpen, importOpen, modalOpen, savedSettings]);

  const importedDogIds = useMemo(
    () => new Set(posts.map((p) => p.dogId).filter(Boolean) as string[]),
    [posts]
  );

  const visibilityCounts = useMemo(
    () => ({
      all: posts.length,
      public: posts.filter((p) => p.isVisible).length,
      draft: posts.filter((p) => !p.isVisible).length,
    }),
    [posts]
  );

  const topVisibleRankById = useMemo(() => {
    const map = new Map<string, number>();
    let rank = 0;
    for (const p of posts) {
      if (p.isVisible) {
        rank += 1;
        map.set(p.id, rank);
        if (rank >= 3) break;
      }
    }
    return map;
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (visibilityFilter === 'public' && !p.isVisible) return false;
      if (visibilityFilter === 'draft' && p.isVisible) return false;
      if (!q) return true;
      return (
        (p.dogName || '').toLowerCase().includes(q) ||
        (p.title || '').toLowerCase().includes(q) ||
        (p.summary || '').toLowerCase().includes(q)
      );
    });
  }, [posts, search, statusFilter, visibilityFilter]);

  const hasActiveFilter = Boolean(search.trim()) || statusFilter !== 'all' || visibilityFilter !== 'all';

  const openCreate = () => {
    setForm({ ...EMPTY_FORM, photos: [], videos: [''] });
    setModalOpen(true);
  };

  const openEdit = (post: SponsorPostItem) => {
    const initialVideos =
      Array.isArray(post.videos) && post.videos.length > 0
        ? post.videos.filter(Boolean).slice(0, MAX_VIDEOS)
        : post.videoUrl
        ? [post.videoUrl]
        : [];
    setForm({
      id: post.id,
      dogName: post.dogName,
      title: post.title,
      species: post.species,
      sex: post.sex,
      age: post.age,
      weight: post.weight,
      status: post.status,
      summary: post.summary,
      rescueStory: post.rescueStory,
      supportPlea: post.supportPlea,
      sponsorUrl: post.ownSponsorUrl ?? post.sponsorUrl ?? '',
      photos: post.photos || [],
      videoUrl: initialVideos[0] || '',
      videos: initialVideos.length > 0 ? initialVideos : [''],
      isVisible: post.isVisible,
      order: post.order || 0,
    });
    setModalOpen(true);
  };

  const handleSaveSettings = async () => {
    setSettingsSaving(true);
    try {
      await sponsorPortalApi.updateSettings(settingsForm);
      toast.success('포털 설정이 저장되었습니다.');
      setSettingsOpen(false);
      await loadPosts();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '설정 저장에 실패했습니다.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const remaining = Math.max(0, MAX_PHOTOS - form.photos.length);
    if (remaining === 0) {
      toast.error(`사진은 최대 ${MAX_PHOTOS}장까지 등록할 수 있습니다.`);
      e.target.value = '';
      return;
    }
    const selectedFiles = Array.from(files).slice(0, remaining);
    setUploadingPhoto(true);
    try {
      const added: string[] = [];
      for (const file of selectedFiles) {
        const res = await sponsorPortalApi.uploadMedia(file);
        if (res?.url) added.push(res.url);
      }
      if (added.length > 0) {
        setForm((prev) => ({ ...prev, photos: [...prev.photos, ...added].slice(0, MAX_PHOTOS) }));
        toast.success(`${added.length}장의 사진이 업로드되었습니다.`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '사진 업로드에 실패했습니다.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const updateVideoSlots = (updater: (prevSlots: string[]) => string[]) => {
    setForm((prev) => {
      const base = prev.videos && prev.videos.length > 0 ? prev.videos : [''];
      const next = updater(base).slice(0, MAX_VIDEOS);
      const normalized = next.length > 0 ? next : [''];
      const firstValid = normalized.map((v) => v.trim()).find(Boolean) || '';
      return { ...prev, videos: normalized, videoUrl: firstValid };
    });
  };

  const handleVideoUpload = async (slotIdx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      toast.error('동영상은 20MB 이하만 직접 업로드할 수 있습니다. 큰 영상은 YouTube 링크를 입력해 주세요.');
      e.target.value = '';
      return;
    }
    setUploadingVideoSlot(slotIdx);
    try {
      const res = await sponsorPortalApi.uploadMedia(file);
      if (res?.url) {
        updateVideoSlots((prev) => {
          const next = [...prev];
          next[slotIdx] = res.url;
          return next;
        });
        toast.success(`구조 영상 ${slotIdx + 1}이(가) 업로드되었습니다.`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '영상 업로드에 실패했습니다.');
    } finally {
      setUploadingVideoSlot(null);
      e.target.value = '';
    }
  };

  const handleSave = async (overrideVisible?: boolean) => {
    if (!form.dogName.trim() && !form.title.trim()) {
      toast.error('아이 이름 또는 제목을 입력해 주세요.');
      return;
    }
    const cleanedVideos = (form.videos || [])
      .map((v) => v.trim())
      .filter(Boolean)
      .slice(0, MAX_VIDEOS);
    const payload = {
      ...form,
      videos: cleanedVideos,
      videoUrl: cleanedVideos[0] || '',
      ...(typeof overrideVisible === 'boolean' ? { isVisible: overrideVisible } : {}),
    };
    setSaving(true);
    try {
      if (payload.id) {
        await sponsorPortalApi.updatePost(payload.id, payload);
        toast.success('게시글이 수정되었습니다.');
      } else {
        const { order: _omittedOrder, ...createPayload } = payload;
        await sponsorPortalApi.createPost(createPayload);
        toast.success(payload.isVisible ? '게시글이 공개 등록되었습니다.' : '비공개 초안으로 저장되었습니다.');
      }
      setModalOpen(false);
      await loadPosts();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handlePinTop = async (post: SponsorPostItem) => {
    try {
      await sponsorPortalApi.pinPost(post.id);
      toast.success(`"${post.dogName}" 이야기를 대표 스토리로 지정했습니다.`);
      await loadPosts();
    } catch {
      toast.error('대표 지정에 실패했습니다.');
    }
  };

  const handleMoveOrder = async (post: SponsorPostItem, direction: 'up' | 'down') => {
    const visibleIdx = filteredPosts.findIndex((p) => p.id === post.id);
    if (visibleIdx === -1) return;
    const swapVisibleIdx = direction === 'up' ? visibleIdx - 1 : visibleIdx + 1;
    if (swapVisibleIdx < 0 || swapVisibleIdx >= filteredPosts.length) return;

    const neighbor = filteredPosts[swapVisibleIdx];
    setReorderingId(post.id);
    try {
      if (post.order !== neighbor.order) {
        await Promise.all([
          sponsorPortalApi.updatePost(post.id, { order: neighbor.order }),
          sponsorPortalApi.updatePost(neighbor.id, { order: post.order }),
        ]);
      } else {
        const nextList = [...posts];
        const idxA = nextList.findIndex((p) => p.id === post.id);
        const idxB = nextList.findIndex((p) => p.id === neighbor.id);
        if (idxA === -1 || idxB === -1) return;
        [nextList[idxA], nextList[idxB]] = [nextList[idxB], nextList[idxA]];
        const updates: Promise<any>[] = [];
        nextList.forEach((item, index) => {
          if (item.order !== index) {
            updates.push(sponsorPortalApi.updatePost(item.id, { order: index }));
          }
        });
        await Promise.all(updates);
      }
      toast.success(`"${post.dogName}" 순서를 ${direction === 'up' ? '앞으로' : '뒤로'} 이동했습니다.`);
      await loadPosts();
    } catch {
      toast.error('순서 변경에 실패했습니다.');
    } finally {
      setReorderingId(null);
    }
  };

  const handleCopyLink = async (post: SponsorPostItem) => {
    const url = `${window.location.origin}/sponsor?post=${encodeURIComponent(post.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('공유 링크가 복사되었습니다.');
    } catch {
      toast.error('링크 복사에 실패했습니다.');
    }
  };

  const handleToggleVisibility = async (post: SponsorPostItem) => {
    try {
      await sponsorPortalApi.updatePost(post.id, { isVisible: !post.isVisible });
      toast.success(post.isVisible ? '비공개로 전환했습니다.' : '공개 페이지에 게시했습니다.');
      await loadPosts();
    } catch {
      toast.error('공개 상태 변경에 실패했습니다.');
    }
  };

  const handleDelete = async (post: SponsorPostItem) => {
    if (!window.confirm(`"${post.dogName}" 게시글을 삭제하시겠습니까?`)) return;
    try {
      await sponsorPortalApi.deletePost(post.id);
      toast.success('삭제되었습니다.');
      await loadPosts();
    } catch {
      toast.error('삭제에 실패했습니다.');
    }
  };

  const searchShelterDogs = async (query: string) => {
    setDogLoading(true);
    try {
      const res = await dogsApi.getAll({ search: query || undefined, limit: 20 });
      const list = Array.isArray(res) ? res : res?.dogs || res?.data || [];
      setDogResults(list);
    } catch {
      setDogResults([]);
    } finally {
      setDogLoading(false);
    }
  };

  const openImportModal = () => {
    setImportOpen(true);
    setPendingImportDog(null);
    setImportSelectedPhotos([]);
    setDogSearch('');
    searchShelterDogs('');
  };

  const closeImportModal = () => {
    setImportOpen(false);
    setPendingImportDog(null);
    setImportSelectedPhotos([]);
  };

  const executeImportDog = async (dogId: string, selectedPhotos?: string[]) => {
    setImportingId(dogId);
    try {
      const res = await sponsorPortalApi.importDog(dogId, selectedPhotos);
      toast.success('비공개 초안으로 불러왔습니다. 이야기를 다듬어 공개해 주세요.');
      closeImportModal();
      await loadPosts();
      if (res?.post) openEdit(res.post);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '불러오기에 실패했습니다.');
    } finally {
      setImportingId(null);
    }
  };

  const handleStartImportDog = (dog: any) => {
    const photos = getDogGalleryPhotos(dog);
    if (photos.length > 0) {
      setPendingImportDog(dog);
      setImportSelectedPhotos(photos);
    } else {
      executeImportDog(dog.id, []);
    }
  };

  const toggleImportPhoto = (url: string) => {
    setImportSelectedPhotos((prev) =>
      prev.includes(url) ? prev.filter((item) => item !== url) : [...prev, url]
    );
  };

  if (!canView) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center text-sm text-gray-500">
        대모·대부 관리 페이지에 접근 권한이 없습니다. 관리자에게 <b>대모·대부 조회</b> 권한을 요청해 주세요.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#23266d] via-[#2d3082] to-[#3f44a6] p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/15 ring-1 ring-white/25 flex items-center justify-center flex-shrink-0">
              <HeartHandshake className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">대모·대부 관리</h1>
              <p className="text-indigo-100/85 text-xs sm:text-sm mt-1">
                구조 스토리, 사진·영상과 포털 기본 결연 링크를 한곳에서 관리합니다
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/sponsor"
              target="_blank"
              className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <span>공개 페이지</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={openSettingsModal}
                  className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>포털 설정</span>
                </button>
                {canImportDog && (
                  <button
                    type="button"
                    onClick={openImportModal}
                    className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <PawPrint className="w-3.5 h-3.5" />
                    <span>강아지 불러오기</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={openCreate}
                  className="px-4 py-2 rounded-xl bg-white text-[#2d3082] hover:bg-indigo-50 text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>새 이야기 작성</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: `전체 (${visibilityCounts.all})` },
                { key: 'public', label: `공개 중 (${visibilityCounts.public})` },
                { key: 'draft', label: `비공개 초안 (${visibilityCounts.draft})` },
              ] as const
            ).map((v) => (
              <button
                key={v.key}
                type="button"
                onClick={() => setVisibilityFilter(v.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  visibilityFilter === v.key
                    ? 'bg-[#2d3082] text-white border-[#2d3082]'
                    : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                }`}
              >
                {v.label}
              </button>
            ))}

            <span className="h-4 w-px bg-gray-200 mx-1 hidden sm:inline-block" />

            {(['all', ...SPONSOR_STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  statusFilter === st
                    ? 'bg-indigo-50 text-[#2d3082] border-[#2d3082]/40'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}
              >
                {st === 'all' ? '모든 상태' : st}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="이름·제목·요약 검색"
              className="w-full pl-9 pr-8 py-1.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2d3082]/25"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="검색어 지우기"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Posts List */}
      {loading ? (
        <div className="py-16 flex items-center justify-center text-gray-400 text-sm gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> 불러오는 중...
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center space-y-3">
          <HeartHandshake className="w-8 h-8 text-gray-300 mx-auto" />
          <p className="text-sm font-semibold text-gray-700">조건에 맞는 대모·대부 이야기가 없습니다.</p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setVisibilityFilter('all');
              }}
              className="px-3.5 py-1.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-semibold text-gray-700"
            >
              필터 초기화
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPosts.map((post, idx) => {
            const visibleRank = topVisibleRankById.get(post.id);
            const isMoving = reorderingId === post.id;
            const linkedWarning =
              post.isVisible &&
              post.linkedDog &&
              (post.linkedDog.status === 'DECEASED'
                ? '사망 처리된 개체 — 비공개 전환 권장'
                : post.linkedDog.adopted || post.linkedDog.status === 'ADOPTED'
                ? '입양 완료됨 — 비공개 전환 권장'
                : null);

            return (
              <div
                key={post.id}
                className="bg-white rounded-2xl border border-gray-200/80 overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[16/10] bg-gray-100">
                  {post.photos[0] ? (
                    <img src={post.photos[0]} alt={post.dogName} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-300">
                      <PawPrint className="w-8 h-8" />
                    </div>
                  )}
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 flex-wrap">
                    <SponsorStatusTag status={post.status} overlay />
                    {visibleRank === 1 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold shadow-sm">
                        대표 · TOP 1
                      </span>
                    )}
                    {visibleRank === 2 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#2d3082] text-white text-[10px] font-bold shadow-sm">
                        메인 · TOP 2
                      </span>
                    )}
                    {visibleRank === 3 && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold shadow-sm">
                        메인 · TOP 3
                      </span>
                    )}
                  </div>
                  <div className="absolute top-2.5 right-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                        post.isVisible ? 'bg-emerald-600 text-white' : 'bg-gray-700 text-white'
                      }`}
                    >
                      {post.isVisible ? '공개 중' : '비공개'}
                    </span>
                  </div>
                  {((Array.isArray(post.videos) && post.videos.filter(Boolean).length > 0) || post.videoUrl) && (
                    <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                      <Film className="w-3 h-3" />
                      {Array.isArray(post.videos) && post.videos.filter(Boolean).length > 1
                        ? `영상 ${post.videos.filter(Boolean).length}`
                        : '영상'}
                    </span>
                  )}
                </div>

                {linkedWarning && (
                  <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2 text-[11px] text-amber-800 font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                      {linkedWarning}
                    </span>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleToggleVisibility(post)}
                        className="underline font-bold whitespace-nowrap"
                      >
                        숨기기
                      </button>
                    )}
                  </div>
                )}

                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-gray-900 truncate">{post.dogName}</h3>
                    <span className="text-[11px] text-gray-400 flex-shrink-0">순서 {post.order}</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5 truncate">{post.title}</p>
                  <p className="text-xs text-gray-600 mt-2 mb-4 line-clamp-2 leading-relaxed">
                    {post.summary || post.rescueStory}
                  </p>

                  <div className="mt-auto pt-3 border-t border-gray-100 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewPost(post)}
                      className="py-1.5 px-2.5 rounded-lg bg-gray-50 hover:bg-gray-100 text-xs font-semibold text-gray-700 inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" /> 미리보기
                    </button>
                    {post.isVisible && (
                      <button
                        type="button"
                        onClick={() => handleCopyLink(post)}
                        className="py-1.5 px-2.5 rounded-lg bg-gray-50 hover:bg-gray-100 text-xs font-semibold text-gray-700 inline-flex items-center gap-1"
                      >
                        <Copy className="w-3.5 h-3.5" /> 링크
                      </button>
                    )}
                    {canManage && (
                      <>
                        <div className="inline-flex items-center rounded-lg border border-gray-200 overflow-hidden bg-gray-50">
                          <button
                            type="button"
                            disabled={idx === 0 || Boolean(reorderingId)}
                            onClick={() => handleMoveOrder(post, 'up')}
                            title="순서 위로 이동"
                            aria-label="순서 위로 이동"
                            className="p-1.5 text-gray-600 hover:bg-gray-100 disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            {isMoving ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ChevronUp className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <span className="w-px h-4 bg-gray-200" />
                          <button
                            type="button"
                            disabled={idx === filteredPosts.length - 1 || Boolean(reorderingId)}
                            onClick={() => handleMoveOrder(post, 'down')}
                            title="순서 아래로 이동"
                            aria-label="순서 아래로 이동"
                            className="p-1.5 text-gray-600 hover:bg-gray-100 disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {post.isVisible && visibleRank !== 1 && (
                          <button
                            type="button"
                            onClick={() => handlePinTop(post)}
                            title="대표 스토리(TOP 1)로 맨 앞 고정"
                            className="py-1.5 px-2.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-700 inline-flex items-center gap-1"
                          >
                            <Pin className="w-3.5 h-3.5" /> 대표
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleVisibility(post)}
                          className="py-1.5 px-2.5 rounded-lg bg-gray-50 hover:bg-gray-100 text-xs font-semibold text-gray-700 inline-flex items-center gap-1"
                        >
                          {post.isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          {post.isVisible ? '숨김' : '공개'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(post)}
                          className="ml-auto py-1.5 px-2.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-[#2d3082] inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> 수정
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(post)}
                          className="py-1.5 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-600"
                          aria-label="삭제"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Portal Global Settings Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between flex-shrink-0">
              <h2 className="font-bold text-gray-900">대모·대부 포털 설정</h2>
              <button
                type="button"
                onClick={closeSettingsModal}
                className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  정기후원자 되기 기본 URL (전체 공통)
                </label>
                <input
                  type="text"
                  value={settingsForm.defaultSponsorUrl}
                  onChange={(e) => setSettingsForm({ ...settingsForm, defaultSponsorUrl: e.target.value })}
                  placeholder="https://link.inpock.co.kr/carekorea"
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2d3082]/25"
                />
                <p className="text-[11px] text-gray-500 mt-1">
                  개별 게시글에 링크가 없을 때 자동으로 적용됩니다.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-gray-100">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">일시후원 은행명</label>
                  <input
                    type="text"
                    value={settingsForm.bankName}
                    onChange={(e) => setSettingsForm({ ...settingsForm, bankName: e.target.value })}
                    placeholder="하나은행"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2d3082]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">예금주</label>
                  <input
                    type="text"
                    value={settingsForm.bankHolder}
                    onChange={(e) => setSettingsForm({ ...settingsForm, bankHolder: e.target.value })}
                    placeholder="사단법인 동물권단체케어"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2d3082]/25"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">일시후원 계좌번호</label>
                  <input
                    type="text"
                    value={settingsForm.bankAccount}
                    onChange={(e) => setSettingsForm({ ...settingsForm, bankAccount: e.target.value })}
                    placeholder="350-910009-45704"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2d3082]/25"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">입금 표기 안내</label>
                  <input
                    type="text"
                    value={settingsForm.bankDepositNote}
                    onChange={(e) => setSettingsForm({ ...settingsForm, bankDepositNote: e.target.value })}
                    placeholder="입금 시 *구조예금* 또는 아이 이름으로 표기해 주세요"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2d3082]/25"
                  />
                </div>
              </div>
              <div className="pt-1 border-t border-gray-100">
                <label className="block text-xs font-semibold text-gray-700 mb-1">상단 영상 아래 대표 제목</label>
                <input
                  type="text"
                  value={settingsForm.heroHeadline}
                  onChange={(e) => setSettingsForm({ ...settingsForm, heroHeadline: e.target.value })}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2d3082]/25"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  상단 영상 아래 안내 문구 (줄바꿈으로 문단 구분)
                </label>
                <textarea
                  rows={4}
                  value={settingsForm.heroDescription}
                  onChange={(e) => setSettingsForm({ ...settingsForm, heroDescription: e.target.value })}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2d3082]/25"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-gray-100 flex justify-end gap-2 flex-shrink-0 bg-white">
              <button
                type="button"
                onClick={closeSettingsModal}
                className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleSaveSettings}
                disabled={settingsSaving}
                className="px-5 py-2 rounded-xl bg-[#2d3082] hover:bg-[#24266b] text-white text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {settingsSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>설정 저장</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="sticky top-0 z-10 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between">
              <h2 className="font-bold text-gray-900">
                {form.id ? '대모·대부 이야기 수정' : '새 대모·대부 이야기 작성'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">아이 이름 *</label>
                  <input
                    type="text"
                    value={form.dogName}
                    onChange={(e) => setForm({ ...form, dogName: e.target.value })}
                    placeholder="예: 마음이"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2d3082]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">상태 분류</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2d3082]/25"
                  >
                    {SPONSOR_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">이야기 제목</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="예: 차가운 길 위에서 구조된 아이의 대모·대부가 되어주세요"
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2d3082]/25"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">품종</label>
                  <input
                    type="text"
                    value={form.species}
                    onChange={(e) => setForm({ ...form, species: e.target.value })}
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">성별</label>
                  <input
                    type="text"
                    value={form.sex}
                    onChange={(e) => setForm({ ...form, sex: e.target.value })}
                    placeholder="암컷 / 수컷"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">추정 나이</label>
                  <input
                    type="text"
                    value={form.age}
                    onChange={(e) => setForm({ ...form, age: e.target.value })}
                    placeholder="예: 3살 추정"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">체중</label>
                  <input
                    type="text"
                    value={form.weight}
                    onChange={(e) => setForm({ ...form, weight: e.target.value })}
                    placeholder="예: 9.5kg"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">카드 한 줄 요약</label>
                <input
                  type="text"
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  placeholder="목록에 표시될 짧은 소개 문장"
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">구조 이야기 (이 아이가 걸어온 시간)</label>
                <textarea
                  rows={4}
                  value={form.rescueStory}
                  onChange={(e) => setForm({ ...form, rescueStory: e.target.value })}
                  placeholder="구조 당시 상황, 아이가 견뎌온 시간, 현재 지내고 있는 모습을 진솔하게 적어주세요."
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">지금 이 아이에게 필요한 손길</label>
                <textarea
                  rows={3}
                  value={form.supportPlea}
                  onChange={(e) => setForm({ ...form, supportPlea: e.target.value })}
                  placeholder="아이가 가족을 만나거나 회복할 때까지 어떤 도움이 필요한지 안내해 주세요."
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              {/* Photos */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div>
                    <label className="text-xs font-semibold text-gray-700">
                      사진 ({form.photos.length} / {MAX_PHOTOS}장)
                    </label>
                    <p className="text-[11px] text-gray-400">
                      첫 번째 사진이 대표 이미지로 표시됩니다. 썸네일의 &ldquo;대표&rdquo; 버튼으로 변경할 수 있습니다.
                    </p>
                  </div>
                  <label
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-[#2d3082] flex-shrink-0 ${
                      uploadingPhoto || uploadingVideo || form.photos.length >= MAX_PHOTOS
                        ? 'opacity-50 pointer-events-none'
                        : 'cursor-pointer'
                    }`}
                  >
                    {uploadingPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                    <span>사진 추가</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingPhoto || uploadingVideo || form.photos.length >= MAX_PHOTOS}
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                {form.photos.length > 0 && (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {form.photos.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className={`relative aspect-square rounded-lg overflow-hidden border ${
                          idx === 0 ? 'border-[#2d3082] ring-2 ring-[#2d3082]/25' : 'border-gray-200'
                        }`}
                      >
                        <img src={url} alt="" className="w-full h-full object-cover" />
                        {idx === 0 ? (
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#2d3082] text-white text-[10px] font-bold shadow-sm">
                            대표
                          </span>
                        ) : (
                          <button
                            type="button"
                            title="대표 사진으로 지정"
                            aria-label="대표 사진으로 지정"
                            onClick={() =>
                              setForm((prev) => {
                                const next = [...prev.photos];
                                const [picked] = next.splice(idx, 1);
                                next.unshift(picked);
                                return { ...prev, photos: next };
                              })
                            }
                            className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/65 hover:bg-[#2d3082] text-white text-[10px] font-semibold transition-colors"
                          >
                            대표
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label="사진 삭제"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              photos: prev.photos.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 hover:bg-rose-600 text-white flex items-center justify-center transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Videos (up to 2) */}
              <div className="space-y-3 p-3.5 rounded-xl bg-gray-50 border border-gray-200/80">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-semibold text-gray-700">
                    구조 영상 (최대 {MAX_VIDEOS}개 · YouTube/Vimeo/Instagram 링크 또는 MP4 업로드)
                  </label>
                  {(form.videos?.length || 1) < MAX_VIDEOS && (
                    <button
                      type="button"
                      onClick={() => updateVideoSlots((prev) => [...prev, ''])}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-[#2d3082] text-xs font-semibold transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>영상 추가</span>
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {(form.videos && form.videos.length > 0 ? form.videos : ['']).map((vidUrl, slotIdx) => (
                    <div key={slotIdx} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-gray-600">영상 {slotIdx + 1}</span>
                        <label
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-gray-300 hover:bg-gray-100 text-[11px] font-semibold text-gray-700 ${
                            uploadingPhoto || uploadingVideo ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                          }`}
                        >
                          {uploadingVideoSlot === slotIdx ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Upload className="w-3 h-3" />
                          )}
                          <span>MP4 업로드 (최대 20MB)</span>
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime"
                            disabled={uploadingPhoto || uploadingVideo}
                            onChange={(e) => handleVideoUpload(slotIdx, e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          value={vidUrl}
                          onChange={(e) =>
                            updateVideoSlots((prev) => {
                              const next = [...prev];
                              next[slotIdx] = e.target.value;
                              return next;
                            })
                          }
                          placeholder="https://youtu.be/... 또는 업로드된 영상 경로"
                          className="w-full border border-gray-300 bg-white rounded-xl pl-3 pr-8 py-2 text-sm"
                        />
                        {(vidUrl || (form.videos?.length || 0) > 1) && (
                          <button
                            type="button"
                            onClick={() =>
                              updateVideoSlots((prev) => prev.filter((_, i) => i !== slotIdx))
                            }
                            aria-label={`영상 ${slotIdx + 1} 삭제`}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <p className="text-[11px] text-gray-500">
                  모바일·브라우저에서 원활한 재생을 위해 <span className="font-semibold text-gray-700">.mp4 (H.264)</span> 형식을 권장합니다.
                </p>
              </div>

              {/* Order & Individual Sponsor URL */}
              <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">노출 순서 (0=맨 앞)</label>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={form.order}
                    onChange={(e) => setForm({ ...form, order: Number(e.target.value) || 0 })}
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    개별 결연 링크 (비워두면 포털 기본 링크 사용)
                  </label>
                  <input
                    type="text"
                    value={form.sponsorUrl}
                    onChange={(e) => setForm({ ...form, sponsorUrl: e.target.value })}
                    placeholder="비워두면 포털 설정의 기본 링크가 자동 적용됩니다"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 z-10 bg-white border-t border-gray-100 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const previewVideos = (form.videos || [])
                    .map((v) => sanitizePreviewVideoUrl(v))
                    .filter(Boolean)
                    .slice(0, MAX_VIDEOS);
                  setPreviewPost({
                    ...form,
                    id: form.id || 'preview',
                    videos: previewVideos,
                    videoUrl: previewVideos[0] || sanitizePreviewVideoUrl(form.videoUrl),
                    sponsorUrl: form.sponsorUrl.trim() || savedSettings.defaultSponsorUrl || '',
                  });
                }}
                className="px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>미리보기</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSave(false)}
                  disabled={saving || uploadingPhoto || uploadingVideo}
                  className="px-4 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  초안 저장
                </button>
                <button
                  type="button"
                  onClick={() => handleSave(true)}
                  disabled={saving || uploadingPhoto || uploadingVideo}
                  className="px-5 py-2 rounded-xl bg-[#2d3082] hover:bg-[#24266b] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>저장 후 공개</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Draft / Post Preview Overlay */}
      {previewPost && (
        <div className="fixed inset-0 z-[60] bg-[#faf9f6] overflow-y-auto">
          <div className="sticky top-0 z-40 bg-amber-500 text-white px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-bold shadow">
            <span className="truncate">
              미리보기 모드 — {previewPost.isVisible ? '공개 게시글' : '비공개 초안 (아직 외부에 보이지 않습니다)'}
            </span>
            <button
              type="button"
              onClick={() => setPreviewPost(null)}
              className="px-3 py-1 rounded-lg bg-black/25 hover:bg-black/40 text-white inline-flex items-center gap-1 flex-shrink-0 whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" /> 미리보기 닫기
            </button>
          </div>
          <SponsorDetailView
            post={{
              ...previewPost,
              videos: Array.isArray(previewPost.videos)
                ? previewPost.videos.map((v) => sanitizePreviewVideoUrl(v)).filter(Boolean)
                : undefined,
              videoUrl: sanitizePreviewVideoUrl(previewPost.videoUrl),
            }}
            portalSettings={savedSettings}
            relatedPosts={[]}
            onBack={() => setPreviewPost(null)}
            onSelectPost={() => {}}
          />
        </div>
      )}

      {/* Import Shelter Dog Modal (with Duplicate Guard Badge + Photo Picker Step) */}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[82vh] flex flex-col shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-bold text-gray-900">
                {pendingImportDog ? `${pendingImportDog.name} — 가져올 사진 선택` : '보호소 강아지 불러오기'}
              </h2>
              <button
                type="button"
                onClick={closeImportModal}
                className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {pendingImportDog ? (() => {
              const dogPhotos = getDogGalleryPhotos(pendingImportDog);
              const allSelected =
                dogPhotos.length > 0 && importSelectedPhotos.length === dogPhotos.length;
              return (
                <div className="p-5 space-y-4 overflow-y-auto">
                  <div className="flex items-center justify-between gap-2 bg-gray-50 border border-gray-200/80 rounded-xl px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-gray-900 truncate">{pendingImportDog.name}</p>
                      <p className="text-xs text-gray-500">
                        대모·대부 이야기에 가져올 사진을 선택하세요 ({importSelectedPhotos.length} / {dogPhotos.length}장)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setImportSelectedPhotos(allSelected ? [] : dogPhotos)}
                      className="text-xs font-bold text-[#2d3082] hover:underline whitespace-nowrap flex-shrink-0"
                    >
                      {allSelected ? '전체 해제' : '전체 선택'}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                    {dogPhotos.map((url, idx) => {
                      const selIdx = importSelectedPhotos.indexOf(url);
                      const isSelected = selIdx !== -1;
                      return (
                        <button
                          key={`${url}-${idx}`}
                          type="button"
                          onClick={() => toggleImportPhoto(url)}
                          className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all text-left ${
                            isSelected
                              ? 'border-[#2d3082] ring-2 ring-[#2d3082]/25'
                              : 'border-gray-200 opacity-55 hover:opacity-85'
                          }`}
                        >
                          <img src={url} alt={`${pendingImportDog.name} 사진 ${idx + 1}`} className="w-full h-full object-cover" />
                          <span
                            className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center transition-colors shadow-sm ${
                              isSelected
                                ? 'bg-[#2d3082] text-white'
                                : 'bg-black/45 text-white/70 border border-white/60'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" />}
                          </span>
                          {selIdx === 0 && (
                            <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#2d3082] text-white text-[10px] font-bold shadow-sm">
                              대표
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
                    <button
                      type="button"
                      disabled={importingId === pendingImportDog.id}
                      onClick={() => {
                        setPendingImportDog(null);
                        setImportSelectedPhotos([]);
                      }}
                      className="px-3 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>뒤로</span>
                    </button>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={importingId === pendingImportDog.id}
                        onClick={() => executeImportDog(pendingImportDog.id, [])}
                        className="px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      >
                        사진 없이 불러오기
                      </button>
                      <button
                        type="button"
                        disabled={importingId === pendingImportDog.id || importSelectedPhotos.length === 0}
                        onClick={() => executeImportDog(pendingImportDog.id, importSelectedPhotos)}
                        className="px-4 py-2 rounded-xl bg-[#2d3082] hover:bg-[#24266b] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {importingId === pendingImportDog.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>선택한 사진으로 불러오기 ({importSelectedPhotos.length}장)</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })() : (
              <>
                <div className="p-4 border-b border-gray-100">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={dogSearch}
                      onChange={(e) => setDogSearch(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && searchShelterDogs(dogSearch)}
                      placeholder="강아지 이름 검색..."
                      className="flex-1 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => searchShelterDogs(dogSearch)}
                      className="px-4 py-2 rounded-xl bg-[#2d3082] text-white text-xs font-bold"
                    >
                      검색
                    </button>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-gray-100 p-2">
                  {dogLoading ? (
                    <div className="py-10 text-center text-xs text-gray-400">검색 중...</div>
                  ) : dogResults.length === 0 ? (
                    <div className="py-10 text-center text-xs text-gray-400">검색 결과가 없습니다.</div>
                  ) : (
                    dogResults.map((d) => {
                      const already = importedDogIds.has(d.id);
                      const dogPhotos = getDogGalleryPhotos(d);
                      return (
                        <div key={d.id} className="p-2.5 flex items-center gap-3 hover:bg-gray-50 rounded-xl">
                          <div className="w-11 h-11 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
                            {dogPhotos[0] ? (
                              <img src={dogPhotos[0]} alt={d.name} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-gray-300">
                                <PawPrint className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-sm font-bold text-gray-900 truncate">{d.name}</p>
                              {dogPhotos.length > 0 && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 text-[10px] font-semibold flex-shrink-0">
                                  <Images className="w-2.5 h-2.5" />
                                  {dogPhotos.length}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500 truncate">
                              {d.shelter?.name || '-'} · {d.breed || '믹스견'}
                            </p>
                          </div>
                          {already ? (
                            <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-[11px] font-bold text-gray-500">
                              이미 등록됨
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={importingId === d.id}
                              onClick={() => handleStartImportDog(d)}
                              className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-xs font-bold text-[#2d3082] disabled:opacity-50"
                            >
                              {importingId === d.id ? '불러오는 중...' : '불러오기'}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
