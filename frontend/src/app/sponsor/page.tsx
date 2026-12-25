'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  HeartHandshake,
  Images,
  Landmark,
  Menu,
  Pause,
  PawPrint,
  Play,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { sponsorPortalApi } from '@/lib/api';
import SponsorDetailView, { SponsorPostItem } from '@/components/public/sponsor/SponsorDetailView';
import ApplicationModal, { PublicModalMode } from '@/components/public/adopt/ApplicationModal';

const SERIF = { fontFamily: "'Noto Serif KR', Georgia, serif" };

interface PortalSettings {
  defaultSponsorUrl: string;
  bankName: string;
  bankAccount: string;
  bankHolder: string;
  bankDepositNote: string;
  heroHeadline: string;
  heroDescription: string;
}

const DEFAULT_SETTINGS: PortalSettings = {
  defaultSponsorUrl: 'https://link.inpock.co.kr/carekorea',
  bankName: '하나은행',
  bankAccount: '350-910009-45704',
  bankHolder: '사단법인 동물권단체케어',
  bankDepositNote: '입금 시 *구조예금* 또는 아이 이름으로 표기해 주세요',
  heroHeadline: '구조는 끝이 아니라, 긴 기다림의 시작입니다',
  heroDescription:
    '차가운 철장과 어두운 현장에서 가까스로 목숨을 건졌지만, 아픈 몸과 깊은 상처 때문에 쉽게 가족을 만나지 못하는 아이들이 있습니다.\n당장 집으로 데려오지 못하더라도, 평생의 가족을 만나는 그날까지 한 사람의 이름으로 곁을 지켜주는 대모, 대부가 되어주세요.',
};

const SPONSOR_FAQ = [
  {
    q: '집으로 데려오지 못해도 대모·대부가 될 수 있나요?',
    a: '네. 당장 입양이나 임시보호가 어려운 분들도 한 아이의 1:1 대모·대부가 되어 치료와 돌봄을 함께 지켜주실 수 있습니다.',
  },
  {
    q: '후원금은 어디에 사용되나요?',
    a: '결연 후원금은 아이의 병원 치료, 약품·영양 관리, 그리고 보호소에서 안전하게 회복할 수 있는 환경을 지키는 데 투명하게 사용됩니다.',
  },
  {
    q: '평생 동안 계속해야 하나요? 사정이 생기면 어쩌죠?',
    a: '부담 갖지 않으셔도 됩니다. 아이가 평생 가족을 만나 입양되거나, 대모·대부님의 개인 사정이 생기면 언제든 편하게 조정하실 수 있습니다.',
  },
  {
    q: '직접 결연이 어려운데 도울 수 있는 다른 방법이 있나요?',
    a: '마음이 닿는 아이의 이야기를 카카오톡이나 SNS로 한 번 공유해 주시는 것만으로도, 그 아이가 가족과 대모·대부를 만날 기회가 훨씬 넓어집니다.',
  },
];

function cleanMeta(p: SponsorPostItem): string {
  return [p.species, p.sex, p.age, p.weight]
    .map((v) => (v && v.trim() !== '확인 필요' ? v.trim() : ''))
    .filter(Boolean)
    .join(' · ');
}

export default function SponsorPortalPage() {
  const [posts, setPosts] = useState<SponsorPostItem[]>([]);
  const [settings, setSettings] = useState<PortalSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFoundNotice, setNotFoundNotice] = useState(false);

  const [activePost, setActivePost] = useState<SponsorPostItem | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [legalModalMode, setLegalModalMode] = useState<PublicModalMode | null>(null);
  const [visibleCardCount, setVisibleCardCount] = useState(12);
  const [accountCopied, setAccountCopied] = useState(false);
  const accountCopiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (accountCopiedTimerRef.current) clearTimeout(accountCopiedTimerRef.current);
    };
  }, []);

  const handleCopyBank = async () => {
    const text = `${settings.bankName} ${settings.bankAccount} ${settings.bankHolder}`.trim();
    const mark = () => {
      setAccountCopied(true);
      if (accountCopiedTimerRef.current) clearTimeout(accountCopiedTimerRef.current);
      accountCopiedTimerRef.current = setTimeout(() => setAccountCopied(false), 2400);
    };
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        mark();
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
      mark();
    } catch {}
  };

  // Hero 20s ambient video controls (respects prefers-reduced-motion)
  const heroVideoRef = useRef<HTMLVideoElement>(null);
  const [heroPlaying, setHeroPlaying] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const savedScrollYRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    if (mq.matches) {
      setHeroPlaying(false);
      heroVideoRef.current?.pause();
    }
  }, []);

  const toggleHeroPlay = () => {
    const v = heroVideoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().then(() => setHeroPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setHeroPlaying(false);
    }
  };

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await sponsorPortalApi.getPublicPosts();
      const list: SponsorPostItem[] = Array.isArray(res?.posts) ? res.posts : [];
      setPosts(list);
      if (res?.settings) {
        setSettings({
          defaultSponsorUrl: res.settings.defaultSponsorUrl || DEFAULT_SETTINGS.defaultSponsorUrl,
          bankName: res.settings.bankName || DEFAULT_SETTINGS.bankName,
          bankAccount: res.settings.bankAccount || DEFAULT_SETTINGS.bankAccount,
          bankHolder: res.settings.bankHolder || DEFAULT_SETTINGS.bankHolder,
          bankDepositNote: res.settings.bankDepositNote || DEFAULT_SETTINGS.bankDepositNote,
          heroHeadline: res.settings.heroHeadline || DEFAULT_SETTINGS.heroHeadline,
          heroDescription: res.settings.heroDescription || DEFAULT_SETTINGS.heroDescription,
        });
      }

      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const pid = params.get('post');
        if (pid) {
          const found = list.find((p) => p.id === pid);
          if (found) {
            setActivePost(found);
            setNotFoundNotice(false);
          } else {
            setNotFoundNotice(true);
          }
        }
      }
    } catch {
      setError('이야기를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const pid = params.get('post');
      if (!pid) {
        setActivePost(null);
      } else {
        setActivePost(posts.find((p) => p.id === pid) || null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [posts]);

  const openDetail = (post: SponsorPostItem) => {
    setNotFoundNotice(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('post', post.id);
      if (activePost) {
        window.history.replaceState(window.history.state || {}, '', url.toString());
      } else {
        savedScrollYRef.current = window.scrollY;
        window.history.pushState({ fromList: true }, '', url.toString());
      }
      window.scrollTo({ top: 0 });
    }
    setActivePost(post);
  };

  const closeDetail = () => {
    if (!activePost) return;
    setActivePost(null);
    if (typeof window !== 'undefined') {
      if (window.history.state?.fromList) {
        window.history.back();
      } else {
        const url = new URL(window.location.href);
        url.searchParams.delete('post');
        window.history.replaceState({}, '', url.toString());
      }
      const targetY = savedScrollYRef.current;
      requestAnimationFrame(() => window.scrollTo({ top: targetY }));
    }
  };

  const relatedPosts = useMemo(() => {
    if (!activePost) return [];
    return posts.filter((p) => p.id !== activePost.id).slice(0, 4);
  }, [posts, activePost]);

  const leadStory = posts.length > 0 ? posts[0] : null;
  const topPair = posts.slice(1, 3);
  const allRestPosts = posts.slice(3);
  const visibleRestPosts = allRestPosts.slice(0, visibleCardCount);
  const remainingCount = Math.max(0, allRestPosts.length - visibleRestPosts.length);

  const heroStanzas = settings.heroDescription
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="min-h-screen bg-[#faf9f6] text-[#24243a] flex flex-col">
      {/* Independent CARE 대모·대부 Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#e8e6ee]">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-h-[40px] flex-shrink-0">
            <Link href="/" aria-label="CARE 메인 홈으로 이동" className="flex items-center">
              <img
                src="/care-logo.png"
                alt="케어"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="h-6 sm:h-7 w-auto"
              />
            </Link>
            <span className="h-4 w-px bg-[#dcd9e8]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                closeDetail();
              }}
              className="text-xs sm:text-sm font-bold text-[#2d3082]"
            >
              대모 · 대부
            </button>
          </div>

          <nav aria-label="주요 메뉴" className="hidden md:flex items-center gap-6 h-full">
            <Link
              href="/"
              className="text-sm font-semibold text-[#5a5b6e] hover:text-[#2d3082] transition-colors whitespace-nowrap"
            >
              케어 홈
            </Link>
            <Link
              href="/adopt"
              className="text-sm font-semibold text-[#5a5b6e] hover:text-[#2d3082] transition-colors whitespace-nowrap"
            >
              입양·임시보호
            </Link>
            <span className="h-4 w-px bg-[#e4e2ee]" aria-hidden="true" />
            <a
              href="https://animalrights.or.kr/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#5a5b6e] hover:text-[#2d3082] transition-colors whitespace-nowrap"
            >
              <span>공식 홈페이지</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-75" />
            </a>
          </nav>

          <div className="flex md:hidden items-center">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? '메뉴 닫기' : '메뉴 열기'}
              aria-expanded={mobileMenuOpen}
              className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-[#24243a] hover:bg-[#f6f5fa] transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#efedf5] bg-white shadow-sm">
            <nav className="px-4 py-3 space-y-1">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3.5 py-2.5 rounded-xl text-sm font-bold text-[#3c3d52] hover:bg-[#faf9fc]"
              >
                케어 메인 홈
              </Link>
              <Link
                href="/adopt"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3.5 py-2.5 rounded-xl text-sm font-bold text-[#3c3d52] hover:bg-[#faf9fc]"
              >
                입양·임시보호
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  closeDetail();
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-bold bg-[#f4f3fa] text-[#2d3082]"
              >
                대모·대부 되기
              </button>
              <div className="pt-2 mt-2 border-t border-[#f0eef5]">
                <a
                  href="https://animalrights.or.kr/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#2d3082] hover:bg-[#f4f3fa] flex items-center justify-between"
                >
                  <span>동물권단체 케어 공식 홈페이지</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </nav>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {notFoundNotice && !activePost && (
          <div className="bg-[#f9ecea] border-b border-[#e8ccc8] text-[#8f332a]">
            <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs font-semibold">
              <span>요청하신 이야기를 찾을 수 없거나 비공개로 전환되었습니다. 아래에서 다른 아이들의 이야기를 만나보세요.</span>
              <button
                type="button"
                onClick={() => setNotFoundNotice(false)}
                aria-label="닫기"
                className="p-1 hover:opacity-75"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {activePost ? (
          <SponsorDetailView
            post={activePost}
            relatedPosts={relatedPosts}
            portalSettings={settings}
            onBack={closeDetail}
            onSelectPost={openDetail}
          />
        ) : (
          <>
            {/* DOCUMENTARY PREMIERE HERO (Frameless 20s CARE Film + Atmospheric Radial Glow) */}
            <section className="bg-[#121428] text-white bg-[radial-gradient(ellipse_at_top,rgba(45,48,130,0.38)_0%,transparent_68%)]">
              <div className="max-w-[1060px] mx-auto px-4 sm:px-6 pt-7 pb-10 sm:pt-11 sm:pb-14 space-y-7 sm:space-y-8">
                {/* 20s Documentary Video — Clean Ambient Frame (No Harsh OS Scrubber) */}
                <div className="relative aspect-video max-h-[52dvh] sm:max-h-none w-full rounded-2xl overflow-hidden bg-black ring-1 ring-white/15 shadow-[0_32px_80px_-20px_rgba(0,0,0,0.75)]">
                  <video
                    ref={heroVideoRef}
                    suppressHydrationWarning
                    autoPlay={!reducedMotion}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    width={1280}
                    height={720}
                    poster="/sponsor/sponsor-hero-poster.jpg"
                    onPlay={() => setHeroPlaying(true)}
                    onPause={() => setHeroPlaying(false)}
                    aria-label="케어 구조견과의 대모·대부 결연 소개 영상"
                    className="w-full h-full object-cover block bg-black"
                  >
                    <source src="/sponsor/sponsor-hero.mp4" type="video/mp4" />
                  </video>

                  {/* Calm Bottom-Right Play / Pause Pill */}
                  <button
                    type="button"
                    onClick={toggleHeroPlay}
                    aria-label={heroPlaying ? '영상 일시정지' : '영상 재생'}
                    className="absolute bottom-3 right-3 min-h-[40px] px-3.5 py-2 rounded-full bg-[#121428]/75 hover:bg-[#121428]/90 backdrop-blur-md border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    {heroPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>일시정지</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>영상 재생</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Two-Stanza Heartfelt Korean Copy */}
                <div className="max-w-[640px] mx-auto text-center space-y-4 px-1">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-indigo-200">
                    <HeartHandshake className="w-4 h-4 text-indigo-300" />
                    <span>케어 구조견과의 대모·대부 결연 · 20초의 기록</span>
                  </div>

                  <h1
                    style={SERIF}
                    className="text-[26px] sm:text-[38px] lg:text-[42px] font-bold text-white tracking-[-0.03em] leading-[1.28] text-balance break-keep"
                  >
                    {settings.heroHeadline}
                  </h1>

                  <div className="space-y-2.5 text-[13.5px] sm:text-[15.5px] text-white/80 leading-[1.9] break-keep">
                    {heroStanzas.map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                  </div>

                  {/* Luminous Rescue Promise Callout */}
                  <div className="pt-3 sm:pt-4">
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#2d3082]/65 via-[#3f44ab]/45 to-[#2d3082]/65 backdrop-blur-md border border-indigo-200/30 shadow-[0_16px_44px_-8px_rgba(45,48,130,0.65)] px-5 py-5 sm:px-8 sm:py-6">
                      {/* Top Luminous Hairline */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-indigo-200/80 to-transparent"
                      />
                      {/* Soft Ambient Center Glow */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-56 h-24 rounded-full bg-indigo-300/20 blur-2xl"
                      />

                      <div className="relative space-y-2">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[10.5px] sm:text-[11px] font-bold tracking-[0.14em] uppercase text-indigo-100">
                          <span className="relative flex w-2 h-2">
                            <span className="absolute inset-0 rounded-full bg-indigo-200 animate-urgent-dot" />
                            <span className="relative inline-flex rounded-full w-2 h-2 bg-white" />
                          </span>
                          <span>CARE RESCUE PROMISE</span>
                        </div>

                        <p
                          style={SERIF}
                          className="text-[17px] sm:text-[21px] font-bold text-white leading-[1.55] tracking-[-0.02em] break-keep"
                        >
                          케어가 아이들을 만나러 갑니다.
                          <br />
                          <span className="bg-gradient-to-r from-white via-indigo-100 to-sky-200 bg-clip-text text-transparent">
                            반드시 구조할 수 있도록 함께해 주세요.
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Quiet Scroll Cue into Stories */}
                  <div className="pt-2 flex justify-center" aria-hidden="true">
                    <span className="w-px h-7 bg-gradient-to-b from-white/40 to-transparent" />
                  </div>
                </div>
              </div>
            </section>

            {/* MAIN DOCUMENTARY MAGAZINE BODY */}
            <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12 sm:space-y-16">
              {loading ? (
                <div className="py-16 text-center text-sm text-[#676877]">이야기를 불러오는 중...</div>
              ) : error ? (
                <div className="bg-white border border-[#e8e6ee] rounded-2xl p-10 text-center space-y-3">
                  <p className="text-sm text-[#4c4d5e]">{error}</p>
                  <button
                    type="button"
                    onClick={fetchPosts}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2d3082] text-white text-xs font-bold"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> 다시 시도
                  </button>
                </div>
              ) : posts.length === 0 ? (
                <div className="bg-white border border-[#e8e6ee] rounded-2xl p-12 text-center space-y-3">
                  <PawPrint className="w-8 h-8 text-[#9899aa] mx-auto opacity-50" />
                  <p className="text-sm font-bold text-[#24243a]">아직 공개된 결연 이야기가 준비 중입니다.</p>
                </div>
              ) : (
                <>
                  {/* TOP 1: LEAD FEATURED ISSUE STORY */}
                  {leadStory && (
                    <section className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#a33c32] mb-0.5">
                            URGENT SPOTLIGHT · TOP 3
                          </p>
                          <h2 style={SERIF} className="text-lg sm:text-xl font-bold text-[#1f2136]">
                            지금 가장 손길이 필요한 아이들
                          </h2>
                        </div>
                        <span className="text-xs text-[#676877]">케어 활동가가 전하는 기록</span>
                      </div>

                      <article
                        style={{ '--stagger': 0 } as React.CSSProperties}
                        className="sponsor-card-enter group relative bg-white border border-[#e4e2ee] hover:border-[#2d3082]/45 shadow-[0_10px_30px_rgba(18,20,40,0.07)] hover:shadow-[0_22px_48px_rgba(45,48,130,0.16)] hover:-translate-y-1 transition-all duration-300 ease-out rounded-2xl overflow-hidden flex flex-col"
                      >
                        <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr]">
                          {/* Left: Full-Bleed Photo + 2px Contact Strip */}
                          <div className="bg-[#121428] flex flex-col">
                            <div className="relative aspect-[16/10] w-full overflow-hidden flex-1">
                              {leadStory.photos[0] ? (
                                <img
                                  src={leadStory.photos[0]}
                                  alt={leadStory.dogName}
                                  fetchPriority="high"
                                  decoding="async"
                                  className="w-full h-full object-cover group-hover:scale-[1.06] transition-transform duration-700 ease-out"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-white/30">
                                  <PawPrint className="w-10 h-10" />
                                </div>
                              )}
                              <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-out bg-gradient-to-r from-transparent via-white/20 to-transparent skew-x-[-20deg]"
                              />
                              <span
                                className={`absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold text-white shadow-md backdrop-blur-md ${
                                  leadStory.status === '긴급 구조 · 치료' ? 'bg-[#a33c32]/95' : 'bg-[#2d3082]/95'
                                }`}
                              >
                                {leadStory.status === '긴급 구조 · 치료' && (
                                  <span className="relative flex w-1.5 h-1.5 flex-shrink-0">
                                    <span className="absolute inset-0 rounded-full bg-white animate-urgent-dot" />
                                    <span className="relative inline-flex rounded-full w-1.5 h-1.5 bg-white" />
                                  </span>
                                )}
                                <span>{leadStory.status}</span>
                              </span>
                              {(() => {
                                const leadVideoCount =
                                  (leadStory.videos?.filter(Boolean).length || 0) ||
                                  (leadStory.videoUrl ? 1 : 0);
                                if (leadVideoCount === 0 && leadStory.photos.length <= 1) return null;
                                return (
                                  <span className="absolute bottom-3.5 left-3.5 px-3 py-1 rounded-full bg-[#121428]/80 backdrop-blur-md border border-white/15 text-white text-[11px] font-bold inline-flex items-center gap-1.5">
                                    {leadVideoCount > 0 && <Play className="w-3 h-3 fill-current" />}
                                    <span>
                                      {[
                                        leadVideoCount > 0
                                          ? leadVideoCount > 1
                                            ? `구조 영상 ${leadVideoCount}`
                                            : '구조 영상'
                                          : '',
                                        leadStory.photos.length > 1 ? `사진 ${leadStory.photos.length}` : '',
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </span>
                                  </span>
                                );
                              })()}
                            </div>

                            {leadStory.photos.length > 1 && (
                              <div className="grid grid-cols-3 gap-[2px] bg-white pt-[2px]">
                                {leadStory.photos.slice(1, 4).map((src, i) => (
                                  <div key={`${src}-${i}`} className="aspect-[16/10] overflow-hidden bg-[#efedf4]">
                                    <img
                                      src={src}
                                      alt=""
                                      loading="lazy"
                                      decoding="async"
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Right: Generous Editorial Reading Preview */}
                          <div className="p-6 sm:p-9 lg:p-10 flex flex-col justify-between">
                            <div className="space-y-4">
                              <div>
                                <h3
                                  style={SERIF}
                                  className="text-2xl sm:text-[32px] font-bold text-[#24243a] group-hover:text-[#2d3082] transition-colors tracking-[-0.025em]"
                                >
                                  <a
                                    href={`/sponsor?post=${encodeURIComponent(leadStory.id)}`}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      openDetail(leadStory);
                                    }}
                                    className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:underline"
                                  >
                                    {leadStory.dogName}
                                  </a>
                                </h3>
                                {cleanMeta(leadStory) && (
                                  <p className="text-xs text-[#676877] mt-1">{cleanMeta(leadStory)}</p>
                                )}
                              </div>

                              {leadStory.title && leadStory.title !== leadStory.dogName && (
                                <p className="text-[15px] sm:text-base font-bold text-[#2d3082] leading-snug break-keep">
                                  {leadStory.title}
                                </p>
                              )}

                              <p className="text-sm text-[#4c4d5e] leading-[1.85] line-clamp-4 break-keep">
                                {leadStory.rescueStory || leadStory.summary}
                              </p>

                              {leadStory.supportPlea && (
                                <p className="text-xs sm:text-[13px] text-[#3b3c4d] bg-[#faf9f6] border-l-2 border-[#2d3082] pl-3.5 py-2.5 leading-relaxed line-clamp-2 break-keep">
                                  {leadStory.supportPlea}
                                </p>
                              )}
                            </div>

                            <div className="mt-7 pt-4 border-t border-[#f0eef5] flex items-center justify-between">
                              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2d3082]">
                                <span>전체 이야기와 사진·영상 보기</span>
                                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-300" />
                              </span>
                            </div>
                          </div>
                        </div>

                        <div
                          aria-hidden="true"
                          className="h-[3px] w-full bg-gradient-to-r from-[#2d3082] via-indigo-400 to-[#2d3082] scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-500 ease-out"
                        />
                      </article>
                    </section>
                  )}

                  {/* TOP 2 & 3: LARGE 2-COLUMN FEATURED PAIR */}
                  {topPair.length > 0 && (
                    <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {topPair.map((post, idx) => {
                        const isUrgent = post.status === '긴급 구조 · 치료';
                        const videoCount =
                          (post.videos?.filter(Boolean).length || 0) || (post.videoUrl ? 1 : 0);
                        const mediaLabel = [
                          videoCount > 0 ? (videoCount > 1 ? `영상 ${videoCount}` : '영상') : '',
                          post.photos.length > 1 ? `사진 ${post.photos.length}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ');

                        return (
                          <article
                            key={post.id}
                            style={{ '--stagger': idx + 1 } as React.CSSProperties}
                            className="sponsor-card-enter group relative bg-white border border-[#e6e4ee] hover:border-[#2d3082]/45 shadow-[0_8px_24px_rgba(18,20,40,0.06)] hover:shadow-[0_20px_42px_rgba(45,48,130,0.16)] hover:-translate-y-1.5 active:scale-[0.985] transition-all duration-300 ease-out rounded-2xl overflow-hidden flex flex-col"
                          >
                            <div className="relative aspect-[16/10] bg-[#121428] overflow-hidden">
                              {post.photos[0] ? (
                                <img
                                  src={post.photos[0]}
                                  alt={post.dogName}
                                  loading="eager"
                                  decoding="async"
                                  className="w-full h-full object-cover group-hover:scale-[1.07] transition-transform duration-700 ease-out"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-white/30">
                                  <PawPrint className="w-9 h-9" />
                                </div>
                              )}
                              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                              <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-out bg-gradient-to-r from-transparent via-white/25 to-transparent skew-x-[-20deg]"
                              />
                              <span
                                className={`absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold text-white shadow-md backdrop-blur-md ${
                                  isUrgent ? 'bg-[#a33c32]/95' : 'bg-[#2d3082]/95'
                                }`}
                              >
                                {isUrgent && (
                                  <span className="relative flex w-1.5 h-1.5 flex-shrink-0">
                                    <span className="absolute inset-0 rounded-full bg-white animate-urgent-dot" />
                                    <span className="relative inline-flex rounded-full w-1.5 h-1.5 bg-white" />
                                  </span>
                                )}
                                <span>{post.status}</span>
                              </span>
                              {mediaLabel && (
                                <span className="absolute top-3.5 right-3.5 px-2.5 py-1 rounded-full bg-[#121428]/70 backdrop-blur-md text-white text-[11px] font-semibold">
                                  {mediaLabel}
                                </span>
                              )}
                              <div className="absolute bottom-3.5 left-4 right-4 text-white">
                                <h3 style={SERIF} className="text-2xl font-bold tracking-[-0.02em]">
                                  <a
                                    href={`/sponsor?post=${encodeURIComponent(post.id)}`}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      openDetail(post);
                                    }}
                                    className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:underline"
                                  >
                                    {post.dogName}
                                  </a>
                                </h3>
                                {cleanMeta(post) && (
                                  <p className="text-xs text-white/80 mt-0.5">{cleanMeta(post)}</p>
                                )}
                              </div>
                            </div>

                            <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
                              <div className="space-y-2">
                                {post.title && post.title !== post.dogName && (
                                  <p className="text-sm sm:text-[15px] font-bold text-[#24243a] group-hover:text-[#2d3082] transition-colors leading-snug break-keep">
                                    {post.title}
                                  </p>
                                )}
                                <p className="text-xs sm:text-sm text-[#5a5b6e] line-clamp-3 leading-[1.75] break-keep">
                                  {post.rescueStory || post.summary}
                                </p>
                              </div>

                              <div className="pt-3 border-t border-[#f0eef5] flex items-center justify-between gap-3">
                                <span className="text-xs font-bold text-[#2d3082] inline-flex items-center gap-1">
                                  <span>이야기 읽기</span>
                                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform duration-300" />
                                </span>
                                {post.photos.length > 1 && (
                                  <div className="flex items-center gap-1.5">
                                    {post.photos.slice(1, 4).map((thumb, i) => (
                                      <img
                                        key={`${thumb}-${i}`}
                                        src={thumb}
                                        alt=""
                                        loading="lazy"
                                        decoding="async"
                                        className="w-9 h-6 rounded-[4px] object-cover ring-1 ring-[#e4e2ee]"
                                      />
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div
                              aria-hidden="true"
                              className="h-[3px] w-full bg-gradient-to-r from-[#2d3082] via-indigo-400 to-[#2d3082] scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-500 ease-out"
                            />
                          </article>
                        );
                      })}
                    </section>
                  )}

                  {/* REMAINING DOGS: 2-COLUMN MOBILE / 3-COLUMN DESKTOP ANIMATED SHOWCASE GRID */}
                  {visibleRestPosts.length > 0 && (
                    <section className="space-y-5 sm:space-y-6">
                      <div className="flex items-end justify-between gap-3 flex-wrap">
                        <div>
                          <p className="text-[11px] sm:text-xs font-bold tracking-[0.14em] uppercase text-[#2d3082] mb-1">
                            CARE RESCUE STORIES
                          </p>
                          <h2
                            style={SERIF}
                            className="text-xl sm:text-2xl font-bold text-[#1f2136] tracking-[-0.02em]"
                          >
                            아직 이름을 불러줄 사람을 기다리는 다른 아이들
                          </h2>
                        </div>
                        <span className="text-xs text-[#676877]">카드를 눌러 구조 이야기와 영상을 확인하세요</span>
                      </div>

                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-6">
                        {visibleRestPosts.map((post, idx) => {
                          const isUrgent = post.status === '긴급 구조 · 치료';
                          const videoCount =
                            (post.videos?.filter(Boolean).length || 0) || (post.videoUrl ? 1 : 0);
                          return (
                            <article
                              key={post.id}
                              style={{ '--stagger': idx % 12 } as React.CSSProperties}
                              className="sponsor-card-enter group relative bg-white rounded-2xl border border-[#e4e2ee] hover:border-[#2d3082]/45 shadow-[0_8px_24px_rgba(18,20,40,0.06)] hover:shadow-[0_20px_42px_rgba(45,48,130,0.16)] hover:-translate-y-1.5 active:scale-[0.985] transition-all duration-300 ease-out overflow-hidden flex flex-col"
                            >
                              {/* Photo Container with Zoom + Glossy Light Sheen */}
                              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#121428]">
                                {post.photos[0] ? (
                                  <img
                                    src={post.photos[0]}
                                    alt={post.dogName}
                                    loading="lazy"
                                    decoding="async"
                                    className="w-full h-full object-cover group-hover:scale-[1.08] transition-transform duration-700 ease-out"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-white/30">
                                    <PawPrint className="w-9 h-9" />
                                  </div>
                                )}

                                {/* Soft Bottom Gradient */}
                                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#121428]/55 via-transparent to-black/15 opacity-80 group-hover:opacity-95 transition-opacity duration-300" />

                                {/* Animated Diagonal Gloss Sheen on Hover */}
                                <div
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-out bg-gradient-to-r from-transparent via-white/25 to-transparent skew-x-[-20deg]"
                                />

                                {/* Top-Left Status Badge */}
                                <span
                                  className={`absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-bold text-white shadow-md backdrop-blur-md ${
                                    isUrgent ? 'bg-[#a33c32]/95' : 'bg-[#2d3082]/95'
                                  }`}
                                >
                                  {isUrgent && (
                                    <span className="relative flex w-1.5 h-1.5 flex-shrink-0">
                                      <span className="absolute inset-0 rounded-full bg-white animate-urgent-dot" />
                                      <span className="relative inline-flex rounded-full w-1.5 h-1.5 bg-white" />
                                    </span>
                                  )}
                                  <span className="truncate">{post.status}</span>
                                </span>

                                {/* Bottom Media Pills (Video / Multi-photo) */}
                                {(videoCount > 0 || post.photos.length > 1) && (
                                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5">
                                    {videoCount > 0 ? (
                                      <span className="px-2 py-0.5 rounded-full bg-[#121428]/80 backdrop-blur-md border border-white/15 text-white text-[10px] font-bold inline-flex items-center gap-1 shadow-sm">
                                        <Play className="w-2.5 h-2.5 fill-current" />
                                        <span>{videoCount > 1 ? `영상 ${videoCount}` : '영상'}</span>
                                      </span>
                                    ) : (
                                      <span />
                                    )}
                                    {post.photos.length > 1 && (
                                      <span className="px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-md text-white/95 text-[10px] font-semibold inline-flex items-center gap-1">
                                        <Images className="w-2.5 h-2.5" />
                                        <span>{post.photos.length}</span>
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Crisp White Card Body */}
                              <div className="p-3.5 sm:p-5 flex-1 flex flex-col justify-between gap-2.5">
                                <div className="space-y-1.5">
                                  <div className="flex items-baseline justify-between gap-1.5">
                                    <h3 className="text-[15px] sm:text-lg font-extrabold text-[#1f2136] group-hover:text-[#2d3082] transition-colors truncate">
                                      <a
                                        href={`/sponsor?post=${encodeURIComponent(post.id)}`}
                                        onClick={(e) => {
                                          e.preventDefault();
                                          openDetail(post);
                                        }}
                                        className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:underline"
                                      >
                                        {post.dogName}
                                      </a>
                                    </h3>
                                    {post.age && post.age.trim() !== '확인 필요' && (
                                      <span className="hidden sm:inline text-[11px] text-[#7a7b8c] font-medium flex-shrink-0">
                                        {post.age}
                                      </span>
                                    )}
                                  </div>

                                  <p className="text-[11px] sm:text-xs font-bold text-[#2d3082] truncate">
                                    {post.status}
                                  </p>

                                  <p className="text-xs sm:text-[13px] text-[#555669] line-clamp-2 leading-[1.6] break-keep">
                                    {post.summary || post.rescueStory}
                                  </p>
                                </div>

                                {/* Subtle Animated Action Row */}
                                <div className="pt-2.5 border-t border-[#f0eef5] flex items-center justify-between text-[11px] sm:text-xs font-bold text-[#2d3082]">
                                  <span>이야기 보기</span>
                                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform duration-300" />
                                </div>
                              </div>

                              {/* Animated Bottom Brand Accent Bar */}
                              <div
                                aria-hidden="true"
                                className="h-[3px] w-full bg-gradient-to-r from-[#2d3082] via-indigo-400 to-[#2d3082] scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-500 ease-out"
                              />
                            </article>
                          );
                        })}
                      </div>

                      {remainingCount > 0 && (
                        <div className="pt-3 text-center">
                          <button
                            type="button"
                            onClick={() => setVisibleCardCount((c) => c + 12)}
                            className="px-6 py-3 rounded-full bg-white border border-[#d6d3e6] hover:border-[#2d3082] hover:bg-[#2d3082] hover:text-white text-sm font-bold text-[#2d3082] shadow-sm transition-all duration-300"
                          >
                            더 많은 아이들 이야기 보기 (남은 {remainingCount}마리)
                          </button>
                        </div>
                      )}
                    </section>
                  )}

                  {/* 3-PILLAR EMPATHY GUIDE */}
                  <section className="border-y border-[#2d3082]/15 py-11 sm:py-14 space-y-8">
                    <div className="max-w-[680px] mx-auto text-center space-y-2.5">
                      <p className="text-xs font-bold text-[#2d3082] tracking-[0.1em]">
                        1:1 대모·대부, 이렇게 함께합니다
                      </p>
                      <h2
                        style={SERIF}
                        className="text-xl sm:text-[26px] font-bold text-[#24243a] leading-[1.45] text-balance break-keep"
                      >
                        당신의 이름이, 이 아이가 사람을 다시 믿는 이유가 됩니다
                      </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-7">
                      <div className="bg-white/75 border border-[#e6e4ee] rounded-2xl p-5 sm:p-6 space-y-2">
                        <p className="text-xs font-bold text-[#2d3082]">01 · 부담 없는 시작</p>
                        <h3 className="text-sm sm:text-base font-bold text-[#24243a]">
                          집으로 데려오지 못해도 괜찮아요
                        </h3>
                        <p className="text-xs sm:text-[13px] text-[#5a5b6e] leading-[1.8] break-keep">
                          당장 입양이나 임시보호가 어렵더라도, 한 아이의 이름으로 곁을 지키는 가장 따뜻한 방법입니다.
                        </p>
                      </div>

                      <div className="bg-white/75 border border-[#e6e4ee] rounded-2xl p-5 sm:p-6 space-y-2">
                        <p className="text-xs font-bold text-[#2d3082]">02 · 투명한 돌봄</p>
                        <h3 className="text-sm sm:text-base font-bold text-[#24243a]">
                          아이의 치료와 회복에 쓰입니다
                        </h3>
                        <p className="text-xs sm:text-[13px] text-[#5a5b6e] leading-[1.8] break-keep">
                          결연 후원금은 아이의 병원 치료, 약품·영양 관리, 안전한 보호 환경을 유지하는 데 사용됩니다.
                        </p>
                      </div>

                      <div className="bg-white/75 border border-[#e6e4ee] rounded-2xl p-5 sm:p-6 space-y-2">
                        <p className="text-xs font-bold text-[#2d3082]">03 · 가족을 만날 때까지</p>
                        <h3 className="text-sm sm:text-base font-bold text-[#24243a]">
                          언제든 편하게 조정할 수 있어요
                        </h3>
                        <p className="text-xs sm:text-[13px] text-[#5a5b6e] leading-[1.8] break-keep">
                          아이가 평생 가족을 만나거나 건강을 되찾을 때까지 함께하며, 사정이 생기면 언제든 변경할 수 있습니다.
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* OFFICIAL CARE SPONSORSHIP & BANK ACCOUNT SECTION */}
                  <section className="rounded-3xl bg-gradient-to-br from-[#121428] via-[#1c2052] to-[#2d3082] text-white p-6 sm:p-9 shadow-xl border border-white/10">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                      <div className="lg:col-span-5 space-y-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-200">
                          <HeartHandshake className="w-4 h-4" />
                          <span>구조예금통을 채워주세요</span>
                        </span>
                        <h2 style={SERIF} className="text-xl sm:text-2xl font-bold leading-snug break-keep">
                          케어가 아이들을 만나러 갑니다.
                          <br />
                          반드시 구조할 수 있도록 함께해 주세요.
                        </h2>
                        <p className="text-xs sm:text-sm text-indigo-100/80 leading-relaxed break-keep">
                          정기후원(대모·대부 결연) 또는 일시후원으로 위태로운 현장의 아이들에게 내일을 선물할 수 있습니다.
                        </p>
                      </div>

                      <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* One-Time Bank Transfer */}
                        <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-4 sm:p-5 flex flex-col justify-between space-y-3">
                          <div className="space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-200">
                              <Landmark className="w-4 h-4" />
                              <span>일시후원 (구조예금)</span>
                            </div>
                            <div>
                              <p className="text-xs text-white/75">
                                {settings.bankName} · {settings.bankHolder}
                              </p>
                              <p className="text-base sm:text-lg font-extrabold tracking-tight tabular-nums mt-0.5 select-all">
                                {settings.bankAccount}
                              </p>
                            </div>
                            <p className="text-[11px] text-indigo-100/85 leading-relaxed break-keep">
                              {settings.bankDepositNote}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleCopyBank}
                            className="w-full min-h-[42px] rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            {accountCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-300" />
                                <span className="text-emerald-200">계좌번호 복사됨</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>계좌번호 복사</span>
                              </>
                            )}
                          </button>
                        </div>

                        {/* Regular Sponsorship Link */}
                        <div className="rounded-2xl bg-white text-[#1f2136] p-4 sm:p-5 flex flex-col justify-between space-y-3 shadow-md">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#2d3082]">
                                <HeartHandshake className="w-4 h-4" />
                                <span>정기후원자 되기</span>
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2d3082]/10 text-[#2d3082]">
                                공식 링크
                              </span>
                            </div>
                            <p className="text-xs text-[#555669] leading-relaxed break-keep">
                              케어 공식 통합 링크에서 매월 정기적인 대모·대부 후원으로 아이들의 곁을 지켜주세요.
                            </p>
                          </div>
                          <a
                            href={settings.defaultSponsorUrl || 'https://link.inpock.co.kr/carekorea'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full min-h-[42px] rounded-xl bg-[#2d3082] hover:bg-[#232668] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <span>정기후원자 되기</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* CALM EDITORIAL Q&A BLOCK */}
                  <section className="bg-white border border-[#e6e4ee] rounded-2xl p-6 sm:p-9 space-y-6">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-[#2d3082]" />
                      <h2 className="text-base sm:text-lg font-bold text-[#24243a]">
                        대모·대부 결연, 자주 묻는 질문
                      </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                      {SPONSOR_FAQ.map((item, idx) => (
                        <div key={idx} className="space-y-1.5">
                          <h3 className="text-sm font-bold text-[#24243a] break-keep">Q. {item.q}</h3>
                          <p className="text-xs sm:text-[13px] text-[#5a5b6e] leading-[1.8] break-keep">
                            {item.a}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}
            </div>

            {/* Reciprocal Empathy Bridge to /adopt */}
            <section className="bg-white border-t border-[#e8e6ee]">
              <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-8 sm:py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#2d3082]">평생의 집을 열어주실 수 있다면</p>
                  <p className="text-sm sm:text-base font-bold text-[#24243a] break-keep">
                    입양과 임시보호로 새로운 가족을 기다리는 아이들도 만나보세요
                  </p>
                </div>
                <Link
                  href="/adopt"
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl border border-[#2d3082] text-[#2d3082] hover:bg-[#f4f3fa] text-xs sm:text-sm font-bold whitespace-nowrap transition-colors"
                >
                  <span>입양·임시보호 보러가기</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Symmetric CARE Footer (Extra Bottom Padding on Mobile Detail View so Sticky CTA Never Covers Links) */}
      <footer
        className={`bg-[#2d3082] text-white pt-10 text-xs sm:text-sm mt-auto ${
          activePost ? 'pb-28 md:pb-10' : 'pb-10'
        }`}
      >
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="space-y-3">
              <img
                src="/care-logo.png"
                alt="케어"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="w-20 h-auto brightness-0 invert"
              />
              <p className="text-white/90 leading-relaxed">
                사단법인 동물권단체 케어 · 케어 구조견과의 대모·대부 결연
                <br />
                구조된 아이들의 내일을 함께 지켜주세요.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-white/90">
              <Link href="/" className="hover:text-white transition">
                케어 홈
              </Link>
              <Link href="/adopt" className="hover:text-white transition">
                입양·임시보호
              </Link>
              <Link
                href="/sponsor"
                onClick={(e) => {
                  if (activePost) {
                    e.preventDefault();
                    closeDetail();
                  }
                }}
                className="font-bold text-white underline underline-offset-4"
              >
                대모·대부 되기
              </Link>
              <a
                href="https://animalrights.or.kr/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-white transition"
              >
                <span>공식 홈페이지</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>
              <div className="flex items-center gap-2">
                <a
                  href="https://www.instagram.com/care_korea_official/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white font-semibold transition"
                >
                  Instagram
                </a>
                <a
                  href="https://www.youtube.com/@thefromcare"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white font-semibold transition"
                >
                  YouTube
                </a>
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-white/70">
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => setLegalModalMode('privacy')} className="hover:text-white">
                개인정보처리방침
              </button>
              <span>·</span>
              <button type="button" onClick={() => setLegalModalMode('terms')} className="hover:text-white">
                이용약관
              </button>
              <span>·</span>
              <button type="button" onClick={() => setLegalModalMode('email-refusal')} className="hover:text-white">
                이메일무단수집거부
              </button>
            </div>
            <div className="flex items-center gap-3">
              <span>© CARE. All rights reserved.</span>
              <Link href="/login" className="text-white/55 hover:text-white transition-colors">
                관리자 로그인
              </Link>
            </div>
          </div>
        </div>
      </footer>

      {legalModalMode && (
        <ApplicationModal
          mode={legalModalMode}
          activeAnimal={null}
          onClose={() => setLegalModalMode(null)}
          onSwitchMode={(m) => setLegalModalMode(m)}
        />
      )}
    </div>
  );
}
