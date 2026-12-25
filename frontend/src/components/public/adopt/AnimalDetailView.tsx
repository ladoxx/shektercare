'use client';

import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Share2, X, ZoomIn } from 'lucide-react';
import toast from 'react-hot-toast';
import RescueVideoEmbed from '@/components/public/sponsor/RescueVideoEmbed';

export interface PublicAnimal {
  id: string;
  name: string;
  species: string;
  sex: string;
  age: string;
  weight: string;
  status: string;
  lead: string;
  traits: string;
  health: string;
  story: string;
  family: string;
  video: string;
  videos?: string[];
  photos: string[];
}

/** Korean 받침 (final consonant) check: 찐빵 -> 찐빵이, 보리 -> 보리 */
export function withKoreanYi(name: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return '';
  const code = trimmed.charCodeAt(trimmed.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const hasBatchim = (code - 0xac00) % 28 !== 0;
    return hasBatchim ? `${trimmed}이` : trimmed;
  }
  return trimmed;
}

export function getSafeVideoUrl(url?: string): { href: string; label: string; embeddable?: boolean } | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/uploads/')) {
    return { href: trimmed, label: '영상 보기', embeddable: true };
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    if (['instagram.com', 'www.instagram.com', 'instagr.am'].includes(host)) {
      return { href: u.href, label: '인스타그램 영상 보기', embeddable: false };
    }
    if (['youtube.com', 'www.youtube.com', 'youtu.be', 'www.youtu.be', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(host)) {
      let ytId: string | null = null;
      if (host === 'youtu.be' || host === 'www.youtu.be') {
        ytId = u.pathname.slice(1).split('/')[0] || null;
      } else if (
        u.pathname.startsWith('/shorts/') ||
        u.pathname.startsWith('/live/') ||
        u.pathname.startsWith('/embed/')
      ) {
        ytId = u.pathname.split('/')[2] || null;
      } else {
        ytId = u.searchParams.get('v');
      }
      return { href: u.href, label: '유튜브 영상 보기', embeddable: Boolean(ytId) };
    }
    if (['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(host)) {
      const hasNumericId = /vimeo\.com\/(?:video\/)?(\d+)/i.test(u.href);
      return { href: u.href, label: '비메오 영상 보기', embeddable: hasNumericId };
    }
    if (/\.(mp4|webm|mov)(\?.*)?$/i.test(u.pathname)) {
      return { href: u.href, label: '영상 보기', embeddable: true };
    }
    return null;
  } catch {
    return null;
  }
}

export function StatusTag({ status, compact = false }: { status: string; compact?: boolean }) {
  const isUrgent = status === '긴급 임시보호';
  const isFosterNow = status === '임시보호 중';

  const label = isFosterNow
    ? compact
      ? '임보 중 · 입양가능'
      : '임시보호 중 · 입양 가능'
    : status;

  const tone = isUrgent
    ? 'bg-[#a33c32]/95 backdrop-blur-sm text-white shadow-sm'
    : 'bg-[#2d3082]/95 backdrop-blur-sm text-white shadow-sm';

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold px-2.5 py-1 rounded-full ${tone}`}
    >
      {isUrgent && (
        <span className="relative flex w-2 h-2 flex-shrink-0">
          <span className="absolute inset-0 rounded-full bg-white animate-urgent-dot" />
          <span className="relative inline-flex rounded-full w-2 h-2 bg-white" />
        </span>
      )}
      {label}
    </span>
  );
}

interface AnimalDetailViewProps {
  animal: PublicAnimal;
  otherAnimals: PublicAnimal[];
  onBack: () => void;
  onSelectAnimal: (animal: PublicAnimal) => void;
  onApply: (type: '입양' | '임시보호' | '상담') => void;
}

export default function AnimalDetailView({
  animal,
  otherAnimals,
  onBack,
  onSelectAnimal,
  onApply,
}: AnimalDetailViewProps) {
  const [photoIdx, setPhotoIdx] = useState(0);
  const [brokenPhotos, setBrokenPhotos] = useState<Record<number, boolean>>({});
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchStartX = React.useRef<number | null>(null);

  useEffect(() => {
    setPhotoIdx(0);
    setBrokenPhotos({});
    setLightboxOpen(false);
  }, [animal.id]);

  // Lightbox keyboard (Escape, Left/Right) + body scroll lock
  useEffect(() => {
    if (!lightboxOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      else if (e.key === 'ArrowLeft' && animal.photos?.length > 1) {
        setPhotoIdx((i) => (i - 1 + animal.photos.length) % animal.photos.length);
      } else if (e.key === 'ArrowRight' && animal.photos?.length > 1) {
        setPhotoIdx((i) => (i + 1) % animal.photos.length);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [lightboxOpen, animal.photos?.length]);

  const photos = animal.photos || [];
  const hasPhotos = photos.length > 0;
  const activeSrc = hasPhotos ? photos[Math.min(photoIdx, photos.length - 1)] : '';
  const rawVideos =
    Array.isArray(animal.videos) && animal.videos.length > 0
      ? animal.videos
      : animal.video
      ? [animal.video]
      : [];
  const validVideos = Array.from(
    new Set(rawVideos.map((v) => (v || '').trim()).filter(Boolean))
  )
    .slice(0, 2)
    .map((url) => getSafeVideoUrl(url))
    .filter((v): v is NonNullable<typeof v> => Boolean(v));
  const nameYi = withKoreanYi(animal.name);
  const isDone = animal.status === '입양 완료';
  const isInFoster = animal.status === '임시보호 중';
  const canFoster = ['긴급 임시보호', '임시보호 모집', '임시보호·입양 모집'].includes(animal.status);

  const prevPhoto = () => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length);
  const nextPhoto = () => setPhotoIdx((i) => (i + 1) % photos.length);

  const handleShare = async () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
    const shareTitle = `CARE ADOPT · ${animal.name}`;
    const shareText = animal.lead || `${nameYi}의 새로운 가족을 기다려요.`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      toast.success('프로필 링크가 복사되었습니다.');
    } catch {
      // User cancelled share or clipboard unavailable
    }
  };

  const traitsList = (animal.traits || '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

  const storyList = (animal.story || '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

  return (
    <div className="max-w-[1120px] mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-16">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-2 mb-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3 -ml-3 rounded-xl text-sm font-bold text-[#2d3082] hover:bg-[#efedf8]/60 transition"
        >
          <ChevronLeft className="w-4 h-4" /> 가족을 기다리는 아이들
        </button>
        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full text-xs font-bold border border-[#d9d7e2] bg-white text-[#24243a] hover:bg-[#faf9f6] transition"
        >
          <Share2 className="w-3.5 h-3.5 text-[#2d3082]" /> 공유하기
        </button>
      </div>

      {/* 1. 사진 갤러리 + 아이 정보 (바둑이 정보) */}
      <div className="grid grid-cols-1 md:grid-cols-[1.1fr_0.9fr] gap-6 lg:gap-8 items-start">
        {/* Gallery */}
        <div className="space-y-3">
          <div
            className="relative aspect-[4/3] rounded-[18px] overflow-hidden bg-[#efedf8] group"
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current !== null && photos.length > 1) {
                const dx = e.changedTouches[0].clientX - touchStartX.current;
                if (dx > 40) prevPhoto();
                else if (dx < -40) nextPhoto();
              }
              touchStartX.current = null;
            }}
          >
            {activeSrc && !brokenPhotos[photoIdx] ? (
              <>
                <img
                  src={activeSrc}
                  alt={`${animal.name} 사진 ${photoIdx + 1}`}
                  onError={() => setBrokenPhotos((prev) => ({ ...prev, [photoIdx]: true }))}
                  onClick={() => setLightboxOpen(true)}
                  className="w-full h-full object-cover cursor-zoom-in"
                />
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  aria-label="사진 크게 보기"
                  className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70 transition"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#2d3082]/60 font-bold text-lg">
                {animal.name}
              </div>
            )}

            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={prevPhoto}
                  aria-label="이전 사진"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-[#24243a] shadow flex items-center justify-center hover:bg-white transition"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={nextPhoto}
                  aria-label="다음 사진"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-[#24243a] shadow flex items-center justify-center hover:bg-white transition"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
                <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/60 text-white text-xs font-semibold">
                  {photoIdx + 1} / {photos.length}
                </span>
              </>
            )}
          </div>

          {photos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {photos.map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPhotoIdx(i)}
                  className={`w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden flex-shrink-0 border-2 transition ${
                    i === photoIdx ? 'border-[#2d3082]' : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                >
                  {!brokenPhotos[i] ? (
                    <img
                      src={src}
                      alt=""
                      loading="lazy"
                      onError={() => setBrokenPhotos((prev) => ({ ...prev, [i]: true }))}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-[#efedf8]" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Animal Profile Info Card (바둑이 정보) */}
        <div className="bg-white border border-[#e8e6ee] rounded-[18px] p-5 sm:p-6 space-y-4 shadow-sm">
          <div className="space-y-2">
            <StatusTag status={animal.status} />
            <h1 className="text-3xl font-extrabold text-[#24243a] tracking-[-0.03em]">
              {animal.name}
            </h1>
            <p className="text-sm text-[#676877]">
              {[animal.species, animal.sex, animal.age, animal.weight].filter(Boolean).join(' · ')}
            </p>
            {animal.lead && (
              <p className="text-base font-semibold text-[#2d3082] pt-1">{animal.lead}</p>
            )}
          </div>

          {traitsList.length > 0 && (
            <div className="pt-3 border-t border-[#e8e6ee] space-y-2">
              <h2 className="text-sm font-extrabold text-[#24243a]">
                {nameYi}는 이런 아이예요!
              </h2>
              <ul className="space-y-1.5 text-sm text-[#4c4d5e]">
                {traitsList.map((t, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-[#2d3082] font-bold">·</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {animal.health && (
            <div className="pt-3 border-t border-[#e8e6ee] space-y-1">
              <h2 className="text-xs font-extrabold text-[#676877]">건강 · 기본 정보</h2>
              <p className="text-sm text-[#3b3c4d] leading-relaxed">{animal.health}</p>
            </div>
          )}
        </div>
      </div>

      {/* 2. 구조 스토리 → 3. 이런 가족을 기다려요 → 4. 임보·입양 신청 버튼 */}
      <div className="mt-6 space-y-5">
        {/* 2. 구조 스토리 */}
        {storyList.length > 0 && (
          <section className="bg-[#faf9f6] border border-[#e8e6ee] rounded-[18px] p-5 sm:p-6 space-y-3">
            <h2 className="text-lg font-extrabold text-[#2d3082]">어떻게 구조되었나요?</h2>
            <div className="space-y-2.5 text-sm sm:text-base text-[#3b3c4d] leading-relaxed">
              {storyList.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </section>
        )}

        {/* 3. 이런 가족을 기다려요 */}
        {animal.family && (
          <section className="bg-white border border-[#e8e6ee] rounded-[18px] p-5 sm:p-6 space-y-2">
            <h2 className="text-lg font-extrabold text-[#2d3082]">이런 가족을 기다려요</h2>
            <p className="text-sm sm:text-base text-[#3b3c4d] leading-relaxed whitespace-pre-line">
              {animal.family}
            </p>
          </section>
        )}

        {/* Videos (up to 2) */}
        {validVideos.length > 0 && (
          <div className="space-y-4">
            {validVideos.map((vid, idx) =>
              vid.embeddable ? (
                <section
                  key={`${vid.href}-${idx}`}
                  className="bg-white border border-[#e8e6ee] rounded-[18px] p-5 sm:p-6 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-[#2d3082]">
                      {validVideos.length > 1
                        ? `${nameYi}의 영상 ${idx + 1}`
                        : `${nameYi}의 영상`}
                    </h2>
                    <span className="text-xs font-bold text-[#676877]">VIDEO</span>
                  </div>
                  <RescueVideoEmbed
                    variant="theater"
                    videoUrl={vid.href}
                    poster={photos[0]}
                    title={`${animal.name} 영상 ${idx + 1}`}
                  />
                </section>
              ) : (
                <a
                  key={`${vid.href}-${idx}`}
                  href={vid.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 p-4 rounded-[16px] border border-[#e8e6ee] bg-white hover:bg-[#faf9f6] transition"
                >
                  <div>
                    <p className="text-xs font-bold text-[#2d3082]">
                      VIDEO{validVideos.length > 1 ? ` ${idx + 1}` : ''}
                    </p>
                    <p className="text-sm font-bold text-[#24243a] mt-0.5">
                      {nameYi}의 {vid.label}
                    </p>
                  </div>
                  <span className="text-[#2d3082] font-extrabold text-sm">열기 ↗</span>
                </a>
              )
            )}
          </div>
        )}

        {/* 4. 임보 · 입양 신청 버튼 */}
        <section className="bg-white border border-[#dcdaf0] rounded-[18px] p-5 sm:p-6 shadow-sm">
          {!isDone ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-extrabold text-[#24243a]">
                  {nameYi}의 가족이 되어주시겠어요?
                </h2>
                <p className="text-xs sm:text-sm text-[#676877]">
                  임시보호나 입양이 궁금하시다면 부담 없이 상담부터 신청하실 수 있어요.
                </p>
              </div>
              {isInFoster && (
                <p className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-100 rounded-xl px-3.5 py-2.5 leading-relaxed">
                  현재 임시보호 가정에서 지내며 평생 가족(입양)을 기다리고 있어요.
                </p>
              )}
              <div className={`grid gap-2.5 ${canFoster ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
                {canFoster && (
                  <button
                    type="button"
                    onClick={() => onApply('임시보호')}
                    className="min-h-[48px] px-4 py-2.5 rounded-[11px] font-bold text-sm bg-[#efedf8] text-[#2d3082] hover:brightness-95 transition"
                  >
                    임시보호 신청하기
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onApply('입양')}
                  className="min-h-[48px] px-4 py-2.5 rounded-[11px] font-bold text-sm bg-[#2d3082] text-white hover:brightness-95 transition"
                >
                  입양 신청하기
                </button>
                <button
                  type="button"
                  onClick={() => onApply('상담')}
                  className="min-h-[48px] px-4 py-2.5 rounded-[11px] font-bold text-sm bg-white text-[#24243a] border border-[#d9d7e2] hover:bg-[#faf9f6] transition"
                >
                  {nameYi} 상담 요청하기
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm font-bold text-[#42644a] bg-[#edf1ed] rounded-xl px-4 py-3 text-center">
              새로운 가족을 만난 아이예요
            </p>
          )}
        </section>
      </div>

      {/* Other Animals Strip */}
      {otherAnimals.length > 0 && (
        <section className="mt-12 pt-8 border-t border-[#e8e6ee]">
          <h2 className="text-xl font-extrabold text-[#2d3082] mb-4">다른 친구들도 만나보세요</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {otherAnimals.slice(0, 4).map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onSelectAnimal(a)}
                className="text-left bg-white border border-[#e8e6ee] rounded-[14px] overflow-hidden hover:border-[#2d3082]/40 transition flex flex-col"
              >
                <div className="relative aspect-[4/3] bg-[#efedf8]">
                  {a.photos?.[0] ? (
                    <img
                      src={a.photos[0]}
                      alt={a.name}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#2d3082]/50 font-bold text-sm">
                      {a.name}
                    </div>
                  )}
                  <div className="absolute top-2 left-2">
                    <StatusTag status={a.status} compact />
                  </div>
                </div>
                <div className="p-3">
                  <p className="font-extrabold text-sm text-[#24243a] truncate">{a.name}</p>
                  <p className="text-xs text-[#676877] truncate mt-0.5">
                    {[a.sex, a.age].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Mobile Sticky Bottom CTA Bar */}
      {!isDone && (
        <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-[#e8e6ee] px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="flex gap-2">
            {canFoster && (
              <button
                type="button"
                onClick={() => onApply('임시보호')}
                className="flex-1 min-h-[46px] rounded-[10px] font-bold text-sm bg-[#efedf8] text-[#2d3082]"
              >
                임시보호 신청
              </button>
            )}
            <button
              type="button"
              onClick={() => onApply('입양')}
              className="flex-1 min-h-[46px] rounded-[10px] font-bold text-sm bg-[#2d3082] text-white"
            >
              입양 신청
            </button>
          </div>
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxOpen && activeSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="사진 크게 보기"
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          {photos.length > 1 && (
            <span className="absolute top-4 left-4 text-xs font-semibold text-white/80">
              {photoIdx + 1} / {photos.length}
            </span>
          )}
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="닫기"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/20 text-white flex items-center justify-center hover:bg-white/30"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={activeSrc}
            alt={animal.name}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] object-contain rounded-lg"
          />
          {photos.length > 1 && (
            <>
              <button
                type="button"
                aria-label="이전 사진"
                onClick={(e) => {
                  e.stopPropagation();
                  prevPhoto();
                }}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                aria-label="다음 사진"
                onClick={(e) => {
                  e.stopPropagation();
                  nextPhoto();
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
