'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { adoptPortalApi } from '@/lib/api';
import { FAQ_ITEMS, FaqCategory } from '@/lib/adoptConfig';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ExternalLink, Images, Lock, Menu, Search, X } from 'lucide-react';
import toast from 'react-hot-toast';
import AnimalDetailView, {
  PublicAnimal,
  StatusTag,
} from '@/components/public/adopt/AnimalDetailView';
import ApplicationModal, { PublicModalMode } from '@/components/public/adopt/ApplicationModal';
import ProcessSection from '@/components/public/adopt/ProcessSection';
import AdoptChatbot from '@/components/public/adopt/AdoptChatbot';
import Reveal from '@/components/ui/Reveal';

type FilterType = 'all' | 'foster' | 'adopt' | 'urgent' | 'dog' | 'cat';

const ANIMALS_PER_PAGE = 16;

export default function CareAdoptPublicPage() {
  const [animals, setAnimals] = useState<PublicAnimal[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [filter, setFilter] = useState<FilterType>('all');
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [processTab, setProcessTab] = useState<'입양' | '임시보호'>('입양');
  const [faqCategory, setFaqCategory] = useState<'전체' | FaqCategory>('전체');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Detail & modal state
  const [activeAnimal, setActiveAnimal] = useState<PublicAnimal | null>(null);
  const activeAnimalRef = useRef<PublicAnimal | null>(null);
  activeAnimalRef.current = activeAnimal;
  const [modalMode, setModalMode] = useState<PublicModalMode>(null);
  const savedScrollY = useRef<number>(0);

  const openModal = useCallback((mode: PublicModalMode, targetAnimal?: PublicAnimal | null) => {
    const target = targetAnimal ?? activeAnimalRef.current;
    if (target?.status === '입양 완료' && (mode === '입양' || mode === '임시보호' || mode === '상담')) {
      setActiveAnimal(null);
      toast('이미 입양 완료된 아이여서 일반 신청서로 열었습니다.');
    } else if (target?.status === '임시보호 중' && mode === '임시보호') {
      toast.error('현재 임시보호 중인 아이입니다. 입양 신청 또는 상담을 이용해 주세요.');
      return;
    }
    setModalMode(mode);
  }, []);

  // Animated Hero carousel state (cycles through all animals)
  const [heroIdx, setHeroIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  // Header scroll & active section state
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeNav, setActiveNav] = useState<'animals' | 'process' | 'faq'>('animals');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 12);
      const faqEl = document.getElementById('faq');
      const processEl = document.getElementById('process');
      const offset = 160;
      if (faqEl && faqEl.getBoundingClientRect().top <= offset) {
        setActiveNav('faq');
      } else if (processEl && processEl.getBoundingClientRect().top <= offset) {
        setActiveNav('process');
      } else {
        setActiveNav('animals');
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const fetchAnimals = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await adoptPortalApi.getPublicAnimals();
      const list: PublicAnimal[] = res.animals || [];
      setAnimals(list);

      if (typeof window !== 'undefined') {
        const idParam = new URLSearchParams(window.location.search).get('animal');
        if (idParam) {
          const found = list.find((x) => x.id === idParam);
          if (found) {
            setActiveAnimal(found);
          } else {
            try {
              const r = await adoptPortalApi.getPublicAnimal(idParam);
              if (r.animal) setActiveAnimal(r.animal);
            } catch {
              toast.error('요청하신 동물 프로필을 찾을 수 없습니다.');
            }
          }
        }
      }
    } catch {
      setLoadError(true);
      toast.error('동물 목록을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnimals();
  }, [fetchAnimals]);

  // Browser back/forward support
  useEffect(() => {
    const onPopState = () => {
      const idParam = new URLSearchParams(window.location.search).get('animal');
      if (!idParam) {
        setActiveAnimal(null);
      } else {
        const found = animals.find((x) => x.id === idParam);
        if (found) {
          setActiveAnimal(found);
        } else {
          adoptPortalApi
            .getPublicAnimal(idParam)
            .then((r) => {
              if (r.animal) setActiveAnimal(r.animal);
            })
            .catch(() => setActiveAnimal(null));
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [animals]);

  // Hero carousel list: urgent first, animals with photos prioritized, includes all animals
  const heroSlides = useMemo(() => {
    return [...animals].sort((a, b) => {
      const aPhoto = a.photos?.length ? 0 : 1;
      const bPhoto = b.photos?.length ? 0 : 1;
      if (aPhoto !== bPhoto) return aPhoto - bPhoto;
      const aUrg = a.status === '긴급 임시보호' ? 0 : 1;
      const bUrg = b.status === '긴급 임시보호' ? 0 : 1;
      return aUrg - bUrg;
    });
  }, [animals]);

  const heroAnimal = heroSlides.length > 0 ? heroSlides[heroIdx % heroSlides.length] : null;

  // Auto-advance Hero carousel every 4.5s
  useEffect(() => {
    if (heroSlides.length <= 1 || heroPaused || activeAnimal || modalMode) return;
    const timer = setInterval(() => {
      setHeroIdx((i) => (i + 1) % heroSlides.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [heroSlides.length, heroPaused, activeAnimal, modalMode]);

  const nextHero = () => {
    if (heroSlides.length <= 1) return;
    setHeroIdx((i) => (i + 1) % heroSlides.length);
  };

  const prevHero = () => {
    if (heroSlides.length <= 1) return;
    setHeroIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length);
  };

  const counts = useMemo(() => {
    const dog = animals.filter((a) => a.species === '강아지').length;
    const cat = animals.filter((a) => a.species === '고양이').length;
    const urgent = animals.filter((a) => a.status === '긴급 임시보호').length;
    const foster = animals.filter((a) =>
      ['긴급 임시보호', '임시보호 모집', '임시보호·입양 모집'].includes(a.status)
    ).length;
    const adopt = animals.filter((a) =>
      ['입양 모집', '임시보호·입양 모집', '임시보호 중'].includes(a.status)
    ).length;
    return { all: animals.length, foster, adopt, urgent, dog, cat };
  }, [animals]);

  const filteredAnimals = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = animals.filter((a) => {
      if (filter === 'dog' && a.species !== '강아지') return false;
      if (filter === 'cat' && a.species !== '고양이') return false;
      if (filter === 'urgent' && a.status !== '긴급 임시보호') return false;
      if (
        filter === 'foster' &&
        !['긴급 임시보호', '임시보호 모집', '임시보호·입양 모집'].includes(a.status)
      ) {
        return false;
      }
      if (
        filter === 'adopt' &&
        !['입양 모집', '임시보호·입양 모집', '임시보호 중'].includes(a.status)
      ) {
        return false;
      }
      if (q) {
        const hay = [a.name, a.lead, a.traits, a.story].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // Sort urgent animals first
    return [...list].sort((a, b) => {
      const aUrg = a.status === '긴급 임시보호' ? 0 : 1;
      const bUrg = b.status === '긴급 임시보호' ? 0 : 1;
      return aUrg - bUrg;
    });
  }, [animals, filter, search]);

  // Reset to page 1 whenever filter or search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [filter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredAnimals.length / ANIMALS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedAnimals = useMemo(() => {
    const start = (safePage - 1) * ANIMALS_PER_PAGE;
    return filteredAnimals.slice(start, start + ANIMALS_PER_PAGE);
  }, [filteredAnimals, safePage]);

  const goToPage = (page: number) => {
    const next = Math.max(1, Math.min(totalPages, page));
    if (next === safePage) return;
    setCurrentPage(next);
    if (typeof window !== 'undefined') {
      document.getElementById('animals')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const paginationItems = useMemo<(number | 'ellipsis')[]>(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | 'ellipsis')[] = [1];
    if (safePage > 3) pages.push('ellipsis');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let p = start; p <= end; p++) pages.push(p);
    if (safePage < totalPages - 2) pages.push('ellipsis');
    pages.push(totalPages);
    return pages;
  }, [totalPages, safePage]);

  const openDetail = (animal: PublicAnimal) => {
    if (typeof window !== 'undefined' && !activeAnimal) {
      savedScrollY.current = window.scrollY;
    }
    activeAnimalRef.current = animal;
    setActiveAnimal(animal);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('animal', animal.id);
      url.hash = '';
      window.history.pushState({ animalId: animal.id }, '', url.toString());
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeDetail = () => {
    if (!activeAnimal) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setActiveAnimal(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('animal');
      window.history.pushState({}, '', url.toString());
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedScrollY.current, behavior: 'instant' as ScrollBehavior });
      });
    }
  };

  const navigateToSection = (sectionId: string) => {
    if (activeAnimal) {
      setActiveAnimal(null);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('animal');
        window.history.pushState({}, '', url.toString());
      }
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const jumpToFilter = (target: FilterType) => {
    setFilter(target);
    setSearch('');
    navigateToSection('animals');
  };

  return (
    <div className="min-h-screen bg-white text-[#24243a]">
      {/* Clean Single-Row Sticky Header */}
      <header
        className={`sticky top-0 z-30 transition-all duration-300 ${
          isScrolled
            ? 'bg-white/95 backdrop-blur-md shadow-sm border-b border-[#e8e6ee]'
            : 'bg-white border-b border-[#f0eef5]'
        }`}
      >
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
          {/* Independent Brand: CARE ADOPT (logo returns to / hub) */}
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
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                closeDetail();
              }}
              className="text-xs sm:text-sm font-extrabold tracking-[0.14em] text-[#2d3082]"
            >
              ADOPT
            </button>
          </div>

          {/* Desktop Page-Local Nav + External */}
          <nav aria-label="주요 메뉴" className="hidden md:flex items-center gap-6 h-full">
            {(
              [
                { id: 'animals', label: '가족 찾기' },
                { id: 'process', label: '절차 안내' },
                { id: 'faq', label: 'FAQ' },
              ] as const
            ).map((item) => {
              const isActive = !activeAnimal && activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveNav(item.id);
                    navigateToSection(item.id);
                  }}
                  className={`relative h-full inline-flex items-center text-sm font-bold transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-[#2d3082]'
                      : 'text-[#5a5b6e] hover:text-[#2d3082]'
                  }`}
                >
                  {item.label}
                  <span
                    className={`absolute bottom-0 left-0 right-0 h-[2.5px] rounded-full bg-[#2d3082] transition-opacity ${
                      isActive ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </button>
              );
            })}

            <span className="h-4 w-px bg-[#e4e2ee]" aria-hidden="true" />

            <Link
              href="/sponsor"
              className="text-sm font-bold text-[#5a5b6e] hover:text-[#2d3082] transition-colors whitespace-nowrap"
            >
              대모·대부 되기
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

          {/* Mobile Hamburger Only (Single Clean Row — Zero Second Bar) */}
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

        {/* Mobile Slide-Down Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#efedf5] bg-white shadow-lg">
            <nav aria-label="모바일 메뉴" className="px-4 py-3 space-y-1">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3.5 py-2.5 rounded-xl text-sm font-bold text-[#3c3d52] hover:bg-[#faf9fc]"
              >
                케어 메인 홈
              </Link>
              {(
                [
                  { id: 'animals', label: '가족 찾기' },
                  { id: 'process', label: '절차 안내' },
                  { id: 'faq', label: 'FAQ' },
                ] as const
              ).map((item) => {
                const isActive = !activeAnimal && activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                      navigateToSection(item.id);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-bold flex items-center justify-between transition-colors ${
                      isActive
                        ? 'bg-[#f4f3fa] text-[#2d3082]'
                        : 'text-[#3c3d52] hover:bg-[#faf9fc]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[#2d3082]" />}
                  </button>
                );
              })}

              <div className="pt-2 mt-2 border-t border-[#f0eef5] space-y-1">
                <Link
                  href="/sponsor"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm font-bold text-[#2d3082] hover:bg-[#f4f3fa] flex items-center justify-between transition-colors"
                >
                  <span>대모, 대부가 되어주세요</span>
                  <span>→</span>
                </Link>
                <a
                  href="https://animalrights.or.kr/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#2d3082] hover:bg-[#f4f3fa] flex items-center justify-between transition-colors"
                >
                  <span>동물권단체 케어 공식 홈페이지</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </nav>
          </div>
        )}
      </header>

      {/* Emergency Banner (only when urgent animals exist and on main list view) */}
      {!activeAnimal && counts.urgent > 0 && (
        <div className="bg-[#fae9e5] border-b border-[#f0cfc8]">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
            <p className="font-bold text-[#a33c32] flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#a33c32] animate-pulse flex-shrink-0" />
              <span>긴급 임시보호가 필요한 아이가 {counts.urgent}마리 있어요.</span>
            </p>
            <button
              type="button"
              onClick={() => jumpToFilter('urgent')}
              className="font-extrabold text-[#a33c32] underline underline-offset-4 whitespace-nowrap flex-shrink-0"
            >
              바로 보기 →
            </button>
          </div>
        </div>
      )}

      {/* Detail View vs Main View */}
      {activeAnimal ? (
        <AnimalDetailView
          animal={activeAnimal}
          otherAnimals={animals.filter((a) => a.id !== activeAnimal.id)}
          onBack={closeDetail}
          onSelectAnimal={openDetail}
          onApply={(t) => openModal(t, activeAnimal)}
        />
      ) : (
        <main>
          {/* Hero Section */}
          <section className="bg-[#faf9f6] border-b border-[#e8e6ee] overflow-hidden">
            <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-9 sm:py-14 grid grid-cols-1 md:grid-cols-2 gap-7 sm:gap-8 items-center">
              <div className="space-y-4 sm:space-y-5 animate-fade-in-up">
                <p className="text-xs font-extrabold tracking-[0.15em] text-[#2d3082]">
                  CARE ADOPT · 구조에서 가족으로
                </p>
                <h1 className="text-3xl sm:text-5xl font-extrabold text-[#2d3082] tracking-[-0.03em] leading-[1.18]">
                  구조된 아이들에게
                  <br />
                  따뜻한 내일을 선물해요
                </h1>
                <p className="text-sm sm:text-base text-[#5a5b6e] leading-relaxed max-w-md">
                  동물권단체 케어가 구조하고 돌보는 아이들이 평생 가족과 임시보호자를
                  기다리고 있습니다.
                </p>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => navigateToSection('animals')}
                    className="min-h-[48px] px-6 py-3 rounded-[11px] bg-[#2d3082] text-white font-bold text-sm hover:brightness-95 active:scale-[0.98] transition shadow-sm"
                  >
                    가족을 기다리는 아이들 →
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToSection('process')}
                    className="min-h-[48px] px-5 py-3 rounded-[11px] bg-white text-[#2d3082] border border-[#2d3082]/30 font-bold text-sm hover:bg-[#efedf8]/50 active:scale-[0.98] transition"
                  >
                    입양·임보 절차 보기
                  </button>
                </div>
              </div>

              {/* Animated Auto-Sliding Hero Carousel (All Animals) */}
              <div
                className="relative animate-fade-in-up"
                style={{ animationDelay: '0.1s' }}
                onMouseEnter={() => setHeroPaused(true)}
                onMouseLeave={() => setHeroPaused(false)}
                onTouchStart={(e) => {
                  setHeroPaused(true);
                  touchStartX.current = e.touches[0].clientX;
                }}
                onTouchEnd={(e) => {
                  if (touchStartX.current !== null) {
                    const dx = e.changedTouches[0].clientX - touchStartX.current;
                    if (dx > 40) prevHero();
                    else if (dx < -40) nextHero();
                  }
                  touchStartX.current = null;
                  setHeroPaused(false);
                }}
              >
                {loading ? (
                  <div className="aspect-[4/3] rounded-[24px] animate-shimmer" />
                ) : heroAnimal ? (
                  <div className="group relative aspect-[4/3] rounded-[24px] overflow-hidden bg-[#efedf8] shadow-lg">
                    {/* Crossfading slides */}
                    {heroSlides.map((slide, idx) => {
                      const isCurrent = idx === heroIdx % heroSlides.length;
                      return (
                        <button
                          key={slide.id}
                          type="button"
                          onClick={() => openDetail(slide)}
                          aria-hidden={!isCurrent}
                          tabIndex={isCurrent ? 0 : -1}
                          className={`absolute inset-0 w-full h-full text-left transition-opacity duration-700 ease-out ${
                            isCurrent ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                          }`}
                        >
                          {slide.photos?.[0] && !brokenImages[slide.id] ? (
                            <img
                              src={slide.photos[0]}
                              alt={slide.name}
                              loading={isCurrent ? 'eager' : 'lazy'}
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [slide.id]: true }))
                              }
                              className={`w-full h-full object-cover ${
                                isCurrent ? 'animate-hero-zoom' : ''
                              }`}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#2d3082] font-bold text-lg">
                              {slide.name}
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                          <div className="absolute top-3.5 left-3.5">
                            <StatusTag status={slide.status} />
                          </div>
                          <div className="absolute bottom-5 left-4 right-4 text-white flex items-end justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xl sm:text-2xl font-extrabold truncate drop-shadow-sm">
                                {slide.name}
                              </p>
                              <p className="text-xs text-white/90 mt-0.5 truncate">
                                {[slide.sex, slide.age, slide.weight].filter(Boolean).join(' · ')}
                              </p>
                            </div>
                            <span className="px-3.5 py-1.5 rounded-full bg-white/95 text-[#2d3082] text-xs font-extrabold whitespace-nowrap shadow-sm">
                              프로필 보기 →
                            </span>
                          </div>
                        </button>
                      );
                    })}

                    {/* Slide Counter & Prev/Next Controls */}
                    {heroSlides.length > 1 && (
                      <>
                        <span className="absolute top-3.5 right-3.5 z-20 px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-sm text-white text-[11px] font-bold">
                          {(heroIdx % heroSlides.length) + 1} / {heroSlides.length}
                        </span>
                        <button
                          type="button"
                          aria-label="이전 아이"
                          onClick={(e) => {
                            e.stopPropagation();
                            prevHero();
                          }}
                          className="hidden sm:flex opacity-0 group-hover:opacity-100 absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#24243a] shadow items-center justify-center transition-all"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          aria-label="다음 아이"
                          onClick={(e) => {
                            e.stopPropagation();
                            nextHero();
                          }}
                          className="hidden sm:flex opacity-0 group-hover:opacity-100 absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#24243a] shadow items-center justify-center transition-all"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>

                        {/* Animated Slide Progress Bar */}
                        <div className="absolute bottom-0 inset-x-0 h-1 bg-white/25 z-20">
                          <div
                            key={`${heroIdx}-${heroPaused}`}
                            className={`h-full bg-white ${
                              heroPaused ? 'w-full opacity-50' : 'animate-slide-progress'
                            }`}
                          />
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="aspect-[4/3] rounded-[24px] bg-[#efedf8] flex items-center justify-center text-sm font-bold text-[#2d3082]">
                    새로운 가족을 기다립니다.
                  </div>
                )}
              </div>
            </div>

            {/* Unified Clickable Trust & Stats Bar */}
            <div className="max-w-[1120px] mx-auto px-4 sm:px-6 pb-8">
              <div className="bg-white border border-[#e8e6ee] rounded-2xl shadow-[0_4px_20px_rgba(45,48,130,0.05)] grid grid-cols-3 divide-x divide-[#e8e6ee] overflow-hidden">
                <button
                  type="button"
                  onClick={() => jumpToFilter('all')}
                  className="p-3.5 sm:p-4 text-center hover:bg-[#faf9f6] transition"
                >
                  <p className="text-xl sm:text-2xl font-extrabold text-[#2d3082]">{counts.all}</p>
                  <p className="text-[11px] sm:text-xs text-[#676877] mt-0.5 font-semibold whitespace-nowrap">
                    기다리는 아이
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => jumpToFilter('foster')}
                  className="p-3.5 sm:p-4 text-center hover:bg-[#faf9f6] transition"
                >
                  <p className="text-xl sm:text-2xl font-extrabold text-[#a33c32]">
                    {counts.foster}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#676877] mt-0.5 font-semibold whitespace-nowrap">
                    임시보호 모집
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => jumpToFilter('adopt')}
                  className="p-3.5 sm:p-4 text-center hover:bg-[#faf9f6] transition"
                >
                  <p className="text-xl sm:text-2xl font-extrabold text-[#42644a]">
                    {counts.adopt}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#676877] mt-0.5 font-semibold whitespace-nowrap">
                    입양 가능
                  </p>
                </button>
              </div>
            </div>
          </section>

          {/* Sleek Marquee Transition Strip (Desktop/Tablet with soft edge fade) */}
          {heroSlides.length > 2 && (
            <div className="hidden sm:block bg-white border-b border-[#e8e6ee] py-3.5 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
              <div className="animate-marquee gap-3 px-4">
                {[...heroSlides, ...heroSlides].map((a, idx) => (
                  <button
                    key={`${a.id}-${idx}`}
                    type="button"
                    onClick={() => openDetail(a)}
                    className="flex items-center gap-2.5 pr-3.5 pl-1.5 py-1.5 rounded-full bg-[#faf9f6] border border-[#e8e6ee] hover:border-[#2d3082]/40 hover:bg-white hover:-translate-y-0.5 transition flex-shrink-0"
                  >
                    {a.photos?.[0] && !brokenImages[a.id] ? (
                      <img
                        src={a.photos[0]}
                        alt={a.name}
                        loading="lazy"
                        className="w-9 h-9 rounded-full object-cover flex-shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-[#efedf8] text-[#2d3082] text-xs font-bold flex items-center justify-center flex-shrink-0">
                        {a.name.slice(0, 2)}
                      </div>
                    )}
                    <div className="text-left">
                      <p className="text-xs font-extrabold text-[#24243a] leading-tight">
                        {a.name}
                      </p>
                      <p className="text-[10px] text-[#676877] leading-tight mt-0.5">
                        {a.status === '긴급 임시보호'
                          ? '긴급 임보'
                          : a.status === '임시보호 중'
                          ? '임보 중 · 입양가능'
                          : a.species}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Animals Listing Section */}
          <section
            id="animals"
            className="max-w-[1120px] mx-auto px-4 sm:px-6 py-12 sm:py-16 scroll-mt-20"
          >
            <div className="mb-6">
              <p className="text-xs font-extrabold tracking-[0.15em] text-[#2d3082] mb-2">
                MEET OUR FRIENDS
              </p>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-[#2d3082] tracking-[-0.03em]">
                가족을 기다리는 아이들
              </h2>
            </div>

            {/* Filter Pills (Aligned Grid on Mobile, Flex Row on Desktop — ZERO Orphans/Scroll) + Search */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-wrap gap-2">
                {(
                  [
                    { key: 'all', label: '전체', count: counts.all },
                    { key: 'foster', label: '임시보호 모집', count: counts.foster },
                    { key: 'adopt', label: '입양 가능', count: counts.adopt },
                    { key: 'urgent', label: '긴급 임보', count: counts.urgent },
                    { key: 'dog', label: '강아지', count: counts.dog },
                    { key: 'cat', label: '고양이', count: counts.cat },
                  ] as const
                ).map((tabItem) => (
                  <button
                    key={tabItem.key}
                    type="button"
                    onClick={() => setFilter(tabItem.key)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold border transition flex items-center justify-center gap-1.5 ${
                      filter === tabItem.key
                        ? 'bg-[#2d3082] text-white border-[#2d3082] shadow-sm'
                        : tabItem.key === 'urgent' && counts.urgent > 0
                        ? 'bg-[#fae9e5]/60 text-[#a33c32] border-[#f0cfc8] hover:bg-[#fae9e5]'
                        : 'bg-[#faf9f6] text-[#24243a] border-[#e8e6ee] hover:bg-[#efedf8]/60'
                    }`}
                  >
                    <span className="truncate">{tabItem.label}</span>
                    <span
                      className={`text-[11px] px-1.5 py-0.5 rounded-full flex-shrink-0 ${
                        filter === tabItem.key
                          ? 'bg-white/20 text-white'
                          : 'bg-white text-[#2d3082]'
                      }`}
                    >
                      {tabItem.count}
                    </span>
                  </button>
                ))}
              </div>

              <div className="relative sm:w-64 flex-shrink-0">
                <Search className="w-4 h-4 text-[#676877] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="이름·성격·이야기로 검색"
                  className="w-full min-h-[42px] pl-9 pr-9 py-2 border border-[#d9d7e2] rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#2d3082]/30"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="검색어 지우기"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#676877] hover:text-[#24243a]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Loading Skeletons / Error Retry / Empty / Grid */}
            {loading ? (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-5">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="rounded-[16px] border border-[#e8e6ee] overflow-hidden bg-white"
                  >
                    <div className="aspect-[4/3] animate-shimmer" />
                    <div className="p-4 space-y-2.5">
                      <div className="h-5 w-1/2 rounded animate-shimmer" />
                      <div className="h-3.5 w-3/4 rounded animate-shimmer" />
                      <div className="h-3.5 w-2/3 rounded animate-shimmer" />
                    </div>
                  </div>
                ))}
              </div>
            ) : loadError ? (
              <div className="py-14 text-center border border-[#e8e6ee] rounded-[18px] bg-[#faf9f6] space-y-3">
                <p className="text-sm text-[#676877]">
                  동물 목록을 불러오는 중 문제가 발생했습니다.
                </p>
                <button
                  type="button"
                  onClick={fetchAnimals}
                  className="min-h-[44px] px-5 py-2 rounded-[10px] bg-[#2d3082] text-white text-sm font-bold"
                >
                  다시 시도
                </button>
              </div>
            ) : filteredAnimals.length === 0 ? (
              <div className="py-14 text-center border border-[#e8e6ee] rounded-[18px] bg-[#faf9f6] space-y-3">
                <p className="text-sm text-[#676877]">
                  해당 조건에 맞는 등록 동물이 아직 없어요.
                </p>
                {(filter !== 'all' || search) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilter('all');
                      setSearch('');
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-[10px] bg-white border border-[#2d3082] text-[#2d3082] text-xs font-bold"
                  >
                    전체 아이들 보기
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
                  {paginatedAnimals.map((animal, idx) => {
                    const isDone = animal.status === '입양 완료';
                    return (
                      <Reveal key={animal.id} delay={Math.min((idx % 8) * 45, 270)} className="h-full">
                      <button
                        type="button"
                        onClick={() => openDetail(animal)}
                        className={`group w-full h-full text-left bg-white border border-[#e8e6ee] rounded-[18px] overflow-hidden hover:border-[#2d3082]/30 hover:-translate-y-1.5 hover:shadow-[0_14px_30px_rgba(45,48,130,0.10)] transition-all duration-300 flex flex-col ${
                          isDone ? 'opacity-75 grayscale-[20%]' : ''
                        }`}
                      >
                        <div className="relative aspect-square sm:aspect-[4/3.5] bg-[#efedf8] overflow-hidden">
                          {animal.photos?.[0] && !brokenImages[animal.id] ? (
                            <img
                              src={animal.photos[0]}
                              alt={animal.name}
                              loading="lazy"
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [animal.id]: true }))
                              }
                              className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#2d3082]/50 font-bold">
                              {animal.name}
                            </div>
                          )}
                          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-1">
                            <StatusTag status={animal.status} compact />
                          </div>
                          {animal.photos?.length > 1 && (
                            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-sm text-white text-[10px] font-bold">
                              <Images className="w-3 h-3" /> {animal.photos.length}
                            </span>
                          )}
                        </div>

                        <div className="p-3.5 sm:p-4 flex-1 flex flex-col">
                          <div className="flex items-center justify-between gap-1">
                            <h3 className="text-base sm:text-lg font-extrabold text-[#24243a] truncate">
                              {animal.name}
                            </h3>
                            <span className="hidden sm:inline text-[#2d3082] opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all text-sm font-bold">
                              →
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-[#676877] mt-0.5 truncate">
                            {[animal.sex, animal.age, animal.weight].filter(Boolean).join(' · ')}
                          </p>
                          {animal.lead && (
                            <p className="text-xs sm:text-sm text-[#5a5b6e] mt-1.5 line-clamp-2 leading-snug">
                              {animal.lead}
                            </p>
                          )}
                        </div>
                      </button>
                      </Reveal>
                    );
                  })}
                </div>

                {totalPages > 1 && (
                  <nav
                    aria-label="동물 목록 페이지 이동"
                    className="mt-8 sm:mt-10 flex flex-col items-center gap-3"
                  >
                    <div className="flex items-center gap-1.5 flex-wrap justify-center">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => goToPage(safePage - 1)}
                        aria-label="이전 페이지"
                        className="min-w-[40px] h-10 px-3 rounded-xl border border-[#e8e6ee] bg-white text-xs sm:text-sm font-bold text-[#24243a] hover:bg-[#efedf8]/60 disabled:opacity-35 disabled:hover:bg-white inline-flex items-center justify-center gap-1 transition"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span className="hidden sm:inline">이전</span>
                      </button>

                      {paginationItems.map((item, idx) =>
                        item === 'ellipsis' ? (
                          <span
                            key={`e-${idx}`}
                            className="w-8 h-10 inline-flex items-center justify-center text-xs text-[#676877]"
                          >
                            …
                          </span>
                        ) : (
                          <button
                            key={item}
                            type="button"
                            onClick={() => goToPage(item)}
                            aria-current={item === safePage ? 'page' : undefined}
                            className={`min-w-[40px] h-10 px-3 rounded-xl text-sm font-bold transition ${
                              item === safePage
                                ? 'bg-[#2d3082] text-white shadow-sm'
                                : 'border border-[#e8e6ee] bg-white text-[#24243a] hover:bg-[#efedf8]/60'
                            }`}
                          >
                            {item}
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => goToPage(safePage + 1)}
                        aria-label="다음 페이지"
                        className="min-w-[40px] h-10 px-3 rounded-xl border border-[#e8e6ee] bg-white text-xs sm:text-sm font-bold text-[#24243a] hover:bg-[#efedf8]/60 disabled:opacity-35 disabled:hover:bg-white inline-flex items-center justify-center gap-1 transition"
                      >
                        <span className="hidden sm:inline">다음</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-xs text-[#676877]">
                      총 <strong className="text-[#24243a]">{filteredAnimals.length}</strong>마리 중{' '}
                      {(safePage - 1) * ANIMALS_PER_PAGE + 1}–
                      {Math.min(safePage * ANIMALS_PER_PAGE, filteredAnimals.length)}번째 표시 ({safePage} / {totalPages}페이지)
                    </p>
                  </nav>
                )}
              </>
            )}
          </section>

          {/* Trust Promise + Comparison + 3-Phase Connected Journey */}
          <ProcessSection
            processTab={processTab}
            onChangeTab={setProcessTab}
            onSelectFilter={(target) => jumpToFilter(target)}
            onOpenConsult={() => setModalMode('상담')}
          />

          {/* 2-Column Sticky Categorized FAQ Section */}
          <section
            id="faq"
            className="max-w-[1120px] mx-auto px-4 sm:px-6 py-12 sm:py-16 scroll-mt-20"
          >
            <div className="grid grid-cols-1 lg:grid-cols-[0.38fr_0.62fr] gap-8 lg:gap-12 items-start">
              <div className="lg:sticky lg:top-24 space-y-4">
                <div>
                  <p className="text-xs font-extrabold tracking-[0.15em] text-[#2d3082] mb-2">
                    WE ARE HERE FOR YOU
                  </p>
                  <h2 className="text-2xl sm:text-4xl font-extrabold text-[#2d3082] tracking-[-0.03em]">
                    궁금한 점이 있나요?
                  </h2>
                </div>
                <div className="rounded-2xl bg-[#faf9f6] border border-[#e8e6ee] p-5 space-y-3.5">
                  <div>
                    <p className="text-sm font-extrabold text-[#24243a]">
                      아직 망설여지시나요?
                    </p>
                    <p className="text-xs sm:text-sm text-[#676877] mt-1 leading-relaxed">
                      입양이나 임시보호가 처음이어도 괜찮아요. 부담 없이 담당 활동가와 먼저
                      이야기를 나눠보세요.
                    </p>
                  </div>
                  <p className="text-[11px] font-semibold text-[#2d3082] bg-[#efedf8]/70 px-3 py-1.5 rounded-lg inline-block">
                    ⏱ 평균 회신 시간: 영업일 2~5일
                  </p>
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setModalMode('상담')}
                      className="w-full min-h-[46px] px-5 py-2.5 rounded-[11px] font-bold text-sm bg-[#2d3082] text-white hover:brightness-95 transition"
                    >
                      담당자 상담 요청하기
                    </button>
                    <a
                      href="https://www.instagram.com/care_korea_official/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[42px] px-4 py-2 rounded-[11px] font-bold text-xs sm:text-sm bg-white border border-[#d9d7e2] text-[#24243a] hover:bg-[#efedf8]/40 transition flex items-center justify-center"
                    >
                      인스타그램 DM 문의 ↗
                    </a>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                {/* Unified Segmented Category Bar (2x2 on Mobile, 4-col on Desktop) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 bg-[#efedf8]/70 p-1 rounded-xl">
                  {(['전체', '입양', '임시보호', '절차 · 적응'] as const).map((cat) => {
                    const active = faqCategory === cat;
                    const catCount =
                      cat === '전체'
                        ? FAQ_ITEMS.length
                        : FAQ_ITEMS.filter((x) => x.category === cat).length;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setFaqCategory(cat);
                          setOpenFaqIdx(0);
                        }}
                        className={`min-h-[38px] px-2.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 ${
                          active
                            ? 'bg-white text-[#2d3082] shadow-sm'
                            : 'text-[#5a5b6e] hover:text-[#2d3082]'
                        }`}
                      >
                        <span className="truncate">{cat}</span>
                        <span
                          className={`text-[11px] px-1.5 py-0.5 rounded-full flex-shrink-0 ${
                            active
                              ? 'bg-[#efedf8] text-[#2d3082]'
                              : 'bg-white/70 text-[#676877]'
                          }`}
                        >
                          {catCount}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Controlled Accordion List (First item open by default) */}
                <div className="space-y-2.5">
                  {FAQ_ITEMS.filter(
                    (item) => faqCategory === '전체' || item.category === faqCategory
                  ).map((item, i) => {
                    const isOpen = openFaqIdx === i;
                    return (
                      <div
                        key={`${faqCategory}-${item.q}`}
                        className={`rounded-2xl border transition-all ${
                          isOpen
                            ? 'bg-[#faf9f6] border-[#dcdaf0] border-l-4 border-l-[#2d3082] shadow-sm'
                            : 'bg-white border-[#e8e6ee] hover:border-[#dcdaf0]'
                        }`}
                      >
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpenFaqIdx(isOpen ? null : i)}
                          className="w-full text-left p-4 sm:p-5 flex items-center justify-between gap-3"
                        >
                          <span className="flex items-start sm:items-center gap-2.5 min-w-0">
                            <span className="w-6 h-6 rounded-full bg-[#efedf8] text-[#2d3082] text-xs font-extrabold flex items-center justify-center flex-shrink-0 mt-0.5 sm:mt-0">
                              Q
                            </span>
                            <span className="min-w-0">
                              <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#efedf8]/80 text-[#2d3082] mr-2 align-middle">
                                {item.category}
                              </span>
                              <span className="font-bold text-sm sm:text-base text-[#24243a] align-middle">
                                {item.q}
                              </span>
                            </span>
                          </span>
                          <span
                            className={`text-[#2d3082] text-xl leading-none transition-transform flex-shrink-0 ${
                              isOpen ? 'rotate-45' : ''
                            }`}
                          >
                            +
                          </span>
                        </button>
                        {isOpen && (
                          <div className="px-4 sm:px-5 pb-4 sm:pb-5 pl-[50px] sm:pl-[56px] text-[#5a5b6e] text-xs sm:text-sm leading-relaxed">
                            {item.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* Empathy Bridge to /sponsor (대모·대부 되기) */}
      {!activeAnimal && (
        <section className="bg-[#faf9f6] border-t border-[#e8e6ee]">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-8 sm:py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold text-[#2d3082]">당장 입양이나 임시보호가 어렵다면</p>
              <p className="text-sm sm:text-base font-bold text-[#24243a] break-keep">
                구조된 아이가 평생 가족을 만날 때까지 1:1 대모·대부로 곁을 지켜줄 수 있어요
              </p>
            </div>
            <Link
              href="/sponsor"
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2d3082] hover:bg-[#24266b] text-white text-xs sm:text-sm font-bold whitespace-nowrap transition-colors"
            >
              <span>대모, 대부가 되어주세요</span>
              <span>→</span>
            </Link>
          </div>
        </section>
      )}

      {/* Trust & Privacy Footer */}
      <footer className="bg-[#2d3082] text-white py-10 text-xs sm:text-sm">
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
                사단법인 동물권단체 케어 · CARE ADOPT
                <br />
                구조에서 가족으로.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-white/90">
              <button
                type="button"
                onClick={() => navigateToSection('animals')}
                className="hover:text-white transition"
              >
                가족 찾기
              </button>
              <button
                type="button"
                onClick={() => navigateToSection('process')}
                className="hover:text-white transition"
              >
                절차 안내
              </button>
              <button
                type="button"
                onClick={() => navigateToSection('faq')}
                className="hover:text-white transition"
              >
                FAQ
              </button>
              <Link
                href="/sponsor"
                className="font-semibold hover:text-white transition"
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
                  aria-label="케어 공식 인스타그램"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white font-semibold transition"
                >
                  <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                  </svg>
                  <span>Instagram</span>
                </a>
                <a
                  href="https://youtube.com/@thefromcare?si=vnFMGS1Onfrk_Aat"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="케어 공식 유튜브"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white font-semibold transition"
                >
                  <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                  </svg>
                  <span>YouTube</span>
                </a>
              </div>
            </div>
          </div>

          {/* Legal Links & Korean Statutory Notice Bar */}
          <div className="pt-5 border-t border-white/15 space-y-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <button
                type="button"
                onClick={() => setModalMode('privacy')}
                className="font-extrabold text-white underline underline-offset-4 hover:opacity-90 whitespace-nowrap"
              >
                개인정보처리방침
              </button>
              <span className="text-white/30" aria-hidden="true">|</span>
              <button
                type="button"
                onClick={() => setModalMode('terms')}
                className="text-white/85 hover:text-white transition whitespace-nowrap"
              >
                이용약관
              </button>
              <span className="text-white/30" aria-hidden="true">|</span>
              <button
                type="button"
                onClick={() => setModalMode('email-refusal')}
                className="text-white/85 hover:text-white transition whitespace-nowrap"
              >
                이메일무단수집거부
              </button>
            </div>

            <div className="space-y-1 text-[11px] sm:text-xs text-white/70 leading-relaxed">
              <p>
                사단법인 동물권단체 케어 · 본 사이트는 케어 입양·임시보호 전용 포털이며, 입양 명예회원 가입비는 전액 케어의 구조·치료·보호 활동에 투명하게 사용됩니다.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p suppressHydrationWarning className="text-white/55">
                  © {new Date().getFullYear()} CARE (사단법인 동물권단체 케어). All rights reserved.
                </p>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1 text-[11px] text-white/55 hover:text-white transition whitespace-nowrap"
                >
                  <Lock className="w-3 h-3" />
                  <span>관리자 로그인</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* Interactive CARE Adoption & Foster Chatbot */}
      <AdoptChatbot
        animals={animals}
        activeAnimal={activeAnimal}
        onOpenModal={openModal}
        onSelectAnimal={openDetail}
        onJumpToUrgent={() => jumpToFilter('urgent')}
      />

      {/* Unified Application / Consult / Help / Privacy Modal */}
      <ApplicationModal
        mode={modalMode}
        activeAnimal={activeAnimal}
        onClose={() => setModalMode(null)}
        onSwitchMode={(next) => setModalMode(next)}
      />
    </div>
  );
}
