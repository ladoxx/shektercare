'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  HeartHandshake,
  Images,
  PawPrint,
  Share2,
  ShieldCheck,
  X,
  Check,
  Copy,
  Info,
  Landmark,
  Maximize2,
} from 'lucide-react';
import SponsorStatusTag from './SponsorStatusTag';
import RescueVideoEmbed from './RescueVideoEmbed';

export interface SponsorPostItem {
  id: string;
  dogId?: string | null;
  title: string;
  dogName: string;
  species: string;
  sex: string;
  age: string;
  weight: string;
  status: string;
  summary: string;
  rescueStory: string;
  supportPlea: string;
  sponsorUrl: string;
  ownSponsorUrl?: string;
  photos: string[];
  videoUrl: string;
  videoType?: string;
  isVisible: boolean;
  order: number;
  createdAt?: string;
  linkedDog?: { status: string; adopted: boolean; shelterName?: string };
}

export interface SponsorPortalInfo {
  defaultSponsorUrl?: string;
  bankName?: string;
  bankAccount?: string;
  bankHolder?: string;
  bankDepositNote?: string;
}

interface SponsorDetailViewProps {
  post: SponsorPostItem;
  relatedPosts: SponsorPostItem[];
  portalSettings?: SponsorPortalInfo;
  onBack: () => void;
  onSelectPost: (post: SponsorPostItem) => void;
}

const SERIF = { fontFamily: "'Noto Serif KR', Georgia, serif" };

function cleanField(val?: string, fallback = '추정 중'): string {
  if (!val || !val.trim() || val.trim() === '확인 필요') return fallback;
  return val.trim();
}

export default function SponsorDetailView({
  post,
  relatedPosts,
  portalSettings,
  onBack,
  onSelectPost,
}: SponsorDetailViewProps) {
  const [photoIdx, setPhotoIdx] = useState(0);
  const [mediaTab, setMediaTab] = useState<'photo' | 'video'>('photo');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [sponsorModalOpen, setSponsorModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [accountCopied, setAccountCopied] = useState(false);
  const [placeholderNoticeSlot, setPlaceholderNoticeSlot] = useState<
    'hero' | 'closing' | 'aside' | 'mobile' | null
  >(null);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const accountCopiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const effectiveSponsorUrl =
    (post.sponsorUrl && /^https?:\/\//i.test(post.sponsorUrl) ? post.sponsorUrl : '') ||
    (portalSettings?.defaultSponsorUrl && /^https?:\/\//i.test(portalSettings.defaultSponsorUrl)
      ? portalSettings.defaultSponsorUrl
      : 'https://link.inpock.co.kr/carekorea');
  const bankName = portalSettings?.bankName || '하나은행';
  const bankAccount = portalSettings?.bankAccount || '350-910009-45704';
  const bankHolder = portalSettings?.bankHolder || '사단법인 동물권단체케어';
  const bankDepositNote =
    portalSettings?.bankDepositNote || '입금 시 *구조예금* 또는 아이 이름으로 표기해 주세요';

  const photos = Array.isArray(post.photos) ? post.photos.filter(Boolean) : [];
  const currentPhoto = photos[photoIdx] || photos[0] || '';
  const hasVideo = Boolean(post.videoUrl);

  useEffect(() => {
    setPhotoIdx(0);
    setMediaTab('photo');
    setPlaceholderNoticeSlot(null);
    setSponsorModalOpen(false);
  }, [post.id]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      if (accountCopiedTimerRef.current) clearTimeout(accountCopiedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!sponsorModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSponsorModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [sponsorModalOpen]);

  const handleCopyAccount = async () => {
    const text = `${bankName} ${bankAccount} ${bankHolder}`.trim();
    const markCopied = () => {
      setAccountCopied(true);
      if (accountCopiedTimerRef.current) clearTimeout(accountCopiedTimerRef.current);
      accountCopiedTimerRef.current = setTimeout(() => setAccountCopied(false), 2400);
    };
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        markCopied();
        return;
      } catch {}
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      markCopied();
    } catch {}
  };

  // Body scroll lock + keyboard controls + focus management for Lightbox
  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight' && photos.length > 1) {
        setPhotoIdx((i) => (i + 1) % photos.length);
      }
      if (e.key === 'ArrowLeft' && photos.length > 1) {
        setPhotoIdx((i) => (i - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [lightboxOpen, photos.length]);

  // Touch swipe handler for gallery & lightbox
  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || photos.length <= 1) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) setPhotoIdx((i) => (i + 1) % photos.length);
      else setPhotoIdx((i) => (i - 1 + photos.length) % photos.length);
    }
  };

  // Fixed Share: AbortError never triggers fallback; KakaoTalk WebView safe copy
  const handleShare = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${post.dogName} — 대모, 대부가 되어주세요`,
          text: post.summary || post.rescueStory.slice(0, 80),
          url,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = setTimeout(() => setCopied(false), 2400);
        return;
      } catch {
        // fall through to textarea copy for KakaoTalk WebView
      }
    }

    try {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCopied(false), 2400);
    } catch {
      // silent fail rather than intrusive window.prompt
    }
  };

  const handleSponsorClick = (_slot: 'hero' | 'closing' | 'aside' | 'mobile') => {
    setSponsorModalOpen(true);
  };

  const profileRows = [
    { label: '품종', value: cleanField(post.species, '믹스견') },
    { label: '성별', value: cleanField(post.sex, '추정 중') },
    { label: '추정 나이', value: cleanField(post.age, '추정 중') },
    { label: '체중', value: cleanField(post.weight, '추정 중') },
  ];

  const metaLine = [
    cleanField(post.species, ''),
    cleanField(post.sex, ''),
    cleanField(post.age, ''),
    cleanField(post.weight, ''),
  ]
    .filter(Boolean)
    .join(' · ');

  const storyParagraphs = (post.rescueStory || post.summary || '')
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const WarmGratitudeNotice = ({ dark = false, onDismiss }: { dark?: boolean; onDismiss?: () => void }) => (
    <div
      className={`rounded-xl p-4 flex items-start gap-2.5 text-xs leading-relaxed ${
        dark
          ? 'bg-white/10 border border-white/20 text-indigo-100'
          : 'bg-[#faf9f6] border border-[#dcdaf0] text-[#3b3c4d]'
      }`}
    >
      <Info className={`w-4 h-4 flex-shrink-0 mt-0.5 ${dark ? 'text-indigo-200' : 'text-[#2d3082]'}`} />
      <div className="flex-1 space-y-2">
        <p className={`font-bold ${dark ? 'text-white' : 'text-[#24243a]'}`}>
          마음을 내어주셔서 진심으로 감사합니다.
        </p>
        <p className={dark ? 'text-indigo-100/85' : 'text-[#5a5b6e]'}>
          {post.dogName}의 1:1 대모·대부 결연 신청 페이지를 정성껏 준비하고 있습니다.
          오픈 전 먼저 마음을 전하고 싶으시다면 아래로 편하게 연결해 주세요.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <a
            href="https://www.instagram.com/care_korea_official/"
            target="_blank"
            rel="noopener noreferrer"
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${
              dark
                ? 'bg-white text-[#2d3082] hover:bg-indigo-50'
                : 'bg-[#2d3082] text-white hover:bg-[#24266b]'
            }`}
          >
            <span>케어 인스타그램 문의</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            type="button"
            onClick={handleShare}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition-colors ${
              dark
                ? 'border-white/25 text-white hover:bg-white/10'
                : 'border-[#d6d3e6] text-[#2d3082] bg-white hover:bg-[#f4f3fa]'
            }`}
          >
            <Share2 className="w-3 h-3" />
            <span>{copied ? '링크 복사됨' : '이야기 널리 알리기'}</span>
          </button>
        </div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="안내 닫기"
          className="min-w-[44px] min-h-[44px] -m-2.5 flex items-center justify-center text-[#676877] hover:text-[#24243a]"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  return (
    <div className="bg-[#faf9f6] pb-28 md:pb-16">
      {/* Cinematic Dark Media Theater Top Section */}
      <section className="bg-[#121428] text-white bg-[radial-gradient(ellipse_at_top,rgba(45,48,130,0.34)_0%,transparent_70%)]">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 pt-4 pb-8 sm:pt-6 sm:pb-11">
          {/* Top Navigation Bar (44px min touch targets) */}
          <div className="flex items-center justify-between gap-3 mb-5">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white/80 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>전체 이야기로 돌아가기</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-white/20 bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copied ? '링크 복사됨' : '이야기 공유'}</span>
            </button>
          </div>

          {/* Media Theater + Story Title Split */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.75fr] gap-6 lg:gap-9 items-center">
            {/* Interactive Photo / Video Theater */}
            <div className="space-y-3">
              {hasVideo && (
                <div className="inline-flex items-center bg-white/10 p-1 rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => setMediaTab('photo')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                      mediaTab === 'photo' ? 'bg-white text-[#121428]' : 'text-white/75 hover:text-white'
                    }`}
                  >
                    <Images className="w-3.5 h-3.5" />
                    <span>현장 사진 ({photos.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaTab('video')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                      mediaTab === 'video' ? 'bg-white text-[#121428]' : 'text-white/75 hover:text-white'
                    }`}
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>구조 영상 보기</span>
                  </button>
                </div>
              )}

              {mediaTab === 'video' && hasVideo ? (
                <div className="rounded-2xl overflow-hidden border border-white/15 bg-black">
                  <RescueVideoEmbed
                    variant="theater"
                    videoUrl={post.videoUrl}
                    videoType={post.videoType}
                    poster={photos[0]}
                    title={`${post.dogName} 구조 영상`}
                  />
                </div>
              ) : (
                <>
                  <div
                    onTouchStart={handleTouchStart}
                    onTouchEnd={handleTouchEnd}
                    className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[#1a1d38] border border-white/10 select-none"
                  >
                    {currentPhoto ? (
                      <>
                        <img
                          src={currentPhoto}
                          alt={post.dogName}
                          decoding="async"
                          onClick={() => setLightboxOpen(true)}
                          className="w-full h-full object-cover cursor-zoom-in"
                        />
                        <button
                          type="button"
                          onClick={() => setLightboxOpen(true)}
                          aria-label="전체 화면으로 보기"
                          className="absolute top-3 right-3 px-2.5 py-1.5 rounded-lg bg-black/55 hover:bg-black/75 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>크게 보기</span>
                        </button>
                      </>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-white/35 gap-2">
                        <PawPrint className="w-10 h-10" />
                        <span className="text-xs">등록된 사진이 없습니다</span>
                      </div>
                    )}

                    {photos.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)}
                          aria-label="이전 사진"
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/80 transition-colors"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                          aria-label="다음 사진"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/80 transition-colors"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                        <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-black/65 text-white text-[11px] font-semibold">
                          {photoIdx + 1} / {photos.length}
                        </span>
                      </>
                    )}
                  </div>

                  {photos.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {photos.map((src, idx) => (
                        <button
                          key={`${src}-${idx}`}
                          type="button"
                          onClick={() => setPhotoIdx(idx)}
                          aria-label={`${post.dogName} 사진 ${idx + 1} 보기`}
                          className={`w-20 h-14 rounded-lg overflow-hidden flex-shrink-0 border-2 transition-opacity ${
                            idx === photoIdx
                              ? 'border-white opacity-100'
                              : 'border-transparent opacity-55 hover:opacity-90'
                          }`}
                        >
                          <img src={src} alt="" decoding="async" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Editorial Title & Hero CTA */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <SponsorStatusTag status={post.status} onDark />
                {metaLine && <span className="text-xs text-indigo-200/90">{metaLine}</span>}
              </div>

              <h1
                style={SERIF}
                className="text-3xl sm:text-[40px] font-bold text-white tracking-[-0.025em] leading-[1.2] break-keep"
              >
                {post.dogName}
              </h1>

              {post.title && post.title !== post.dogName && (
                <p className="text-base sm:text-lg text-indigo-100 font-medium leading-[1.6] break-keep">
                  {post.title}
                </p>
              )}

              {post.summary && (
                <p className="text-sm text-white/75 leading-[1.8] border-l-2 border-indigo-400/50 pl-4 break-keep">
                  {post.summary}
                </p>
              )}

              <div className="pt-2 hidden md:block space-y-3">
                <button
                  type="button"
                  onClick={() => handleSponsorClick('hero')}
                  className="w-full min-h-[50px] px-6 py-3 rounded-xl bg-white hover:bg-indigo-50 text-[#2d3082] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <HeartHandshake className="w-4 h-4" />
                  <span>{post.dogName}의 대모·대부 되기</span>
                  {post.sponsorUrl && <ExternalLink className="w-3.5 h-3.5 opacity-75" />}
                </button>
                {placeholderNoticeSlot === 'hero' && !post.sponsorUrl && (
                  <WarmGratitudeNotice dark onDismiss={() => setPlaceholderNoticeSlot(null)} />
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Editorial Reading Section */}
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 pt-8 sm:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.75fr] gap-8 lg:gap-10 items-start">
          {/* Left: Magazine Reading Flow */}
          <article className="space-y-7">
            {/* Chapter 01 — Left-aligned header + Serif opening stanza */}
            <section className="bg-white border border-[#e8e6ee] rounded-2xl p-6 sm:p-9 space-y-5">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-bold text-[#2d3082] tracking-[0.12em]">01</span>
                <span className="w-6 h-px bg-[#2d3082]/35" aria-hidden="true" />
                <h2 className="text-base sm:text-lg font-bold text-[#24243a]">이 아이가 걸어온 시간</h2>
              </div>

              <div className="space-y-4 max-w-[64ch] text-[15px] sm:text-[16px] text-[#353647] leading-[1.95] break-keep">
                {storyParagraphs.length > 0 ? (
                  storyParagraphs.map((para, i) => (
                    <p
                      key={i}
                      style={i === 0 ? SERIF : undefined}
                      className={i === 0 ? 'text-[17px] sm:text-[19px] font-semibold text-[#121428] leading-[1.85]' : ''}
                    >
                      {para}
                    </p>
                  ))
                ) : (
                  <p>구조 이야기를 준비 중입니다.</p>
                )}
              </div>

              {photos.length >= 2 && (
                <div className="pt-3 grid grid-cols-2 gap-3">
                  {photos.slice(1, 3).map((src, idx) => (
                    <button
                      key={`${src}-${idx}`}
                      type="button"
                      onClick={() => {
                        setPhotoIdx(idx + 1);
                        setLightboxOpen(true);
                      }}
                      className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#efedf4] border border-[#eceaf3]"
                    >
                      <img
                        src={src}
                        alt={`${post.dogName} 사진 ${idx + 2}`}
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Chapter 02 — Support Plea */}
            {post.supportPlea && (
              <section className="bg-[#f2f1f9] border border-[#dfddf0] rounded-2xl p-6 sm:p-9 space-y-4">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-bold text-[#2d3082] tracking-[0.12em]">02</span>
                  <span className="w-6 h-px bg-[#2d3082]/35" aria-hidden="true" />
                  <h2 className="text-base sm:text-lg font-bold text-[#2d3082]">지금 이 아이에게 필요한 손길</h2>
                </div>
                <blockquote
                  style={SERIF}
                  className="text-base sm:text-lg text-[#24243a] leading-[1.9] whitespace-pre-line break-keep"
                >
                  {post.supportPlea}
                </blockquote>
              </section>
            )}

            {/* Emotional Climax Closing Invitation Box inside Reading Flow */}
            <section className="bg-white border border-[#e4e2ee] border-t-2 border-t-[#2d3082] rounded-2xl p-6 sm:p-8 space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-[#2d3082]">1:1 결연 · 조용한 동행</p>
                <h2 style={SERIF} className="text-xl sm:text-2xl font-bold text-[#24243a] leading-snug break-keep">
                  {post.dogName}의 긴 기다림에, 당신의 이름을 보태주세요
                </h2>
                <p className="text-xs sm:text-sm text-[#5a5b6e] leading-relaxed break-keep">
                  직접 결연이 어렵다면 이 이야기를 주변에 전하는 것만으로도 {post.dogName}에게 큰 힘이 됩니다.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSponsorClick('closing')}
                  className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-[#2d3082] hover:bg-[#24266b] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <HeartHandshake className="w-4 h-4" />
                  <span>{post.dogName}의 대모·대부 되기</span>
                  {post.sponsorUrl && <ExternalLink className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="min-h-[48px] px-5 py-3 rounded-xl border border-[#d6d3e6] hover:border-[#2d3082] bg-[#faf9f6] text-[#2d3082] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Share2 className="w-4 h-4" />}
                  <span>{copied ? '링크가 복사되었습니다' : '이야기 널리 알리기'}</span>
                </button>
              </div>
              {placeholderNoticeSlot === 'closing' && !post.sponsorUrl && (
                <WarmGratitudeNotice onDismiss={() => setPlaceholderNoticeSlot(null)} />
              )}
            </section>

            {/* Chapter 03 — Inline Video (when user stayed on Photo tab) */}
            {hasVideo && mediaTab === 'photo' && (
              <RescueVideoEmbed
                variant="card"
                chapterLabel={post.supportPlea ? '03' : '02'}
                subtitle={`${post.dogName}를 만났던 순간의 기록입니다`}
                videoUrl={post.videoUrl}
                videoType={post.videoType}
                poster={photos[0]}
                title={`${post.dogName} 구조 영상`}
              />
            )}
          </article>

          {/* Right: Sticky Companion Card with CARE Stewardship Promise */}
          <aside className="lg:sticky lg:top-24">
            <div className="bg-white border border-[#e8e6ee] border-t-2 border-t-[#2d3082] rounded-2xl p-6 space-y-5 shadow-[0_12px_36px_-16px_rgba(18,20,40,0.10)]">
              <div className="space-y-1">
                <p className="text-[11px] font-bold text-[#2d3082]">1:1 결연 안내</p>
                <h2 className="text-lg font-bold text-[#24243a] leading-snug break-keep">
                  {post.dogName}의 대모·대부가 되어주세요
                </h2>
              </div>

              <div className="bg-[#faf9f6] border border-[#efedf4] rounded-xl p-4 grid grid-cols-2 gap-y-3 gap-x-4 text-xs">
                {profileRows.map((row) => (
                  <div key={row.label}>
                    <span className="text-[#676877] block mb-0.5">{row.label}</span>
                    <span className="font-bold text-[#24243a]">{row.value}</span>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-[#f7f6fb] border border-[#e8e6f2] p-3.5 flex items-start gap-2.5 text-[11px] text-[#4c4d5e] leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-[#2d3082] flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-[#24243a] mb-0.5">케어의 약속</p>
                  <p className="break-keep">
                    사단법인 동물권단체 케어가 직접 구조하고 돌보는 아이입니다. 결연 후원금은 아이의 치료와 돌봄에 투명하게 사용됩니다.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => handleSponsorClick('aside')}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#2d3082] hover:bg-[#24266b] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <HeartHandshake className="w-4 h-4" />
                  <span>{post.dogName}의 대모·대부 되기</span>
                  {post.sponsorUrl && <ExternalLink className="w-3.5 h-3.5 opacity-80" />}
                </button>

                {placeholderNoticeSlot === 'aside' && !post.sponsorUrl && (
                  <WarmGratitudeNotice onDismiss={() => setPlaceholderNoticeSlot(null)} />
                )}
              </div>
            </div>
          </aside>
        </div>

        {/* Warmer Related Stories */}
        {relatedPosts.length > 0 && (
          <section className="mt-14 pt-10 border-t border-[#e8e6ee]">
            <h2 className="text-base sm:text-lg font-bold text-[#24243a] mb-5">
              아직 이름을 불러줄 사람을 기다리는 다른 아이들
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
              {relatedPosts.slice(0, 4).map((rp) => (
                <button
                  key={rp.id}
                  type="button"
                  onClick={() => onSelectPost(rp)}
                  className="text-left bg-white border border-[#e8e6ee] hover:border-[#2d3082]/45 rounded-2xl overflow-hidden flex flex-col transition-colors"
                >
                  <div className="aspect-[4/3] bg-[#efedf4]">
                    {rp.photos[0] ? (
                      <img src={rp.photos[0]} alt={rp.dogName} decoding="async" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#9899aa]">
                        <PawPrint className="w-6 h-6 opacity-40" />
                      </div>
                    )}
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col">
                    <p className="text-sm font-bold text-[#24243a] truncate">{rp.dogName}</p>
                    <p className="text-[11px] text-[#2d3082] font-semibold mt-0.5 truncate">{rp.status}</p>
                    <p className="text-[11px] text-[#676877] mt-1.5 line-clamp-2 leading-relaxed break-keep">
                      {rp.title || rp.summary}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Mobile Sticky Bottom CTA + Warm Gratitude Notice */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-[#e8e6ee] px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] space-y-2.5">
        {placeholderNoticeSlot === 'mobile' && !post.sponsorUrl && (
          <WarmGratitudeNotice onDismiss={() => setPlaceholderNoticeSlot(null)} />
        )}
        <button
          type="button"
          onClick={() => handleSponsorClick('mobile')}
          className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#2d3082] hover:bg-[#24266b] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
        >
          <HeartHandshake className="w-4 h-4" />
          <span>{post.dogName}의 대모·대부 되기</span>
          {post.sponsorUrl && <ExternalLink className="w-3.5 h-3.5 opacity-80" />}
        </button>
      </div>

      {/* Accessible Fullscreen Lightbox with Touch Swipe, Scroll Lock & Safe-Area Close */}
      {lightboxOpen && currentPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${post.dogName} 사진 크게 보기`}
          onClick={() => setLightboxOpen(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="fixed inset-0 z-50 bg-black/92 flex items-center justify-center p-4 overscroll-contain"
        >
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="닫기"
            className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPhotoIdx((i) => (i - 1 + photos.length) % photos.length);
                }}
                aria-label="이전 사진"
                className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 transition-colors"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPhotoIdx((i) => (i + 1) % photos.length);
                }}
                aria-label="다음 사진"
                className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 transition-colors"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
              <span className="absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/60 text-white text-xs font-semibold">
                {photoIdx + 1} / {photos.length}
              </span>
            </>
          )}

          <img
            src={currentPhoto}
            alt={post.dogName}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85dvh] object-contain rounded-lg select-none"
          />
        </div>
      )}

      {/* Official CARE Sponsorship Modal (정기후원 링크 + 일시후원 구조예금 계좌) */}
      {sponsorModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${post.dogName} 대모·대부 후원 안내`}
          onClick={() => setSponsorModalOpen(false)}
          className="fixed inset-0 z-50 bg-[#121428]/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto border border-[#e4e2ee]"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-[#121428] via-[#1f235c] to-[#2d3082] px-5 py-5 text-white flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-200">
                  <HeartHandshake className="w-3.5 h-3.5" />
                  케어 구조견과의 대모·대부 결연
                </span>
                <h3 style={SERIF} className="text-lg sm:text-xl font-bold leading-snug">
                  {post.dogName}와 함께해 주세요
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSponsorModalOpen(false)}
                aria-label="닫기"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white flex-shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <p className="text-xs sm:text-[13px] text-[#555669] leading-relaxed break-keep">
                정기후원(대모·대부 결연) 또는 일시후원(구조예금 계좌이체) 중 편하신 방법으로{' '}
                <strong className="text-[#24243a]">{post.dogName}</strong>의 치료와 돌봄을 응원하실 수 있습니다.
              </p>

              {/* Option 1: Regular Sponsorship Link */}
              {effectiveSponsorUrl && (
                <div className="rounded-2xl border border-[#dcdaf0] bg-[#f8f7fc] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#2d3082]">
                      <HeartHandshake className="w-4 h-4" />
                      정기후원자 되기
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2d3082] text-white">
                      추천
                    </span>
                  </div>
                  <p className="text-xs text-[#555669] leading-relaxed break-keep">
                    케어 공식 통합 링크를 통해 매월 따뜻한 대모·대부 정기후원에 참여하실 수 있습니다.
                  </p>
                  <a
                    href={effectiveSponsorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[46px] rounded-xl bg-[#2d3082] hover:bg-[#232668] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
                  >
                    <span>정기후원 신청 페이지로 이동</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              )}

              {/* Option 2: One-time Bank Account Transfer */}
              {bankAccount && (
                <div className="rounded-2xl border border-[#e6e4ee] bg-[#faf9f6] p-4 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#24243a]">
                    <Landmark className="w-4 h-4 text-[#2d3082]" />
                    <span>일시후원 (구조예금 계좌이체)</span>
                  </div>

                  <div className="bg-white rounded-xl border border-[#e6e4ee] p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#2d3082]">{bankName}</span>
                      <span className="text-[11px] text-[#676877]">{bankHolder}</span>
                    </div>
                    <p className="text-base sm:text-lg font-extrabold text-[#121428] tracking-tight tabular-nums select-all">
                      {bankAccount}
                    </p>
                  </div>

                  <p className="text-[11.5px] text-[#4c4d5e] leading-relaxed bg-indigo-50/70 border border-indigo-100 rounded-xl px-3 py-2 break-keep">
                    💡 {bankDepositNote} <span className="font-bold text-[#2d3082]">({post.dogName})</span>
                  </p>

                  <button
                    type="button"
                    onClick={handleCopyAccount}
                    className="w-full min-h-[44px] rounded-xl bg-white hover:bg-[#f4f3fa] border border-[#2d3082]/35 text-[#2d3082] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {accountCopied ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span className="text-emerald-700">계좌번호가 복사되었습니다</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>계좌번호 복사하기</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-[#7a7b8c]">
                <span>사단법인 동물권단체 케어 공식 후원 계좌</span>
                <button
                  type="button"
                  onClick={handleShare}
                  className="font-bold text-[#2d3082] hover:underline inline-flex items-center gap-1"
                >
                  <Share2 className="w-3 h-3" />
                  <span>{copied ? '링크 복사됨' : '이야기 공유'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
