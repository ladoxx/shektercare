'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Header from '@/components/public/Header';
import Footer from '@/components/public/Footer';
import { contentApi } from '@/lib/api';
import { WebsiteContent, GalleryImage } from '@/types';
import { Heart, Users, PawPrint, Shield, ChevronRight, Star, Handshake } from 'lucide-react';

export default function HomePage() {
  const [heroContent, setHeroContent] = useState<WebsiteContent | null>(null);
  const [aboutContent, setAboutContent] = useState<WebsiteContent | null>(null);
  const [statsContent, setStatsContent] = useState<WebsiteContent | null>(null);
  const [ctaContent, setCtaContent] = useState<WebsiteContent | null>(null);
  const [gallery, setGallery] = useState<GalleryImage[]>([]);
  const [contentLoaded, setContentLoaded] = useState(false);

  useEffect(() => {
    contentApi.getAll()
      .then((data: any) => {
        const list: WebsiteContent[] = data.content || [];
        setHeroContent(list.find(c => c.section === 'hero') || null);
        setAboutContent(list.find(c => c.section === 'about') || null);
        setStatsContent(list.find(c => c.section === 'stats') || null);
        setCtaContent(list.find(c => c.section === 'cta') || null);
        setGallery((data.gallery || []).slice(0, 6));
      })
      .catch(console.error)
      .finally(() => setContentLoaded(true));
  }, []);

  // Parse stats from DB content (format: "500+|구조된 동물\n100+|입양 완료\n50+|자원봉사자\n8+|활동 연수")
  const defaultStats = [
    { icon: PawPrint, value: '500+', label: '구조된 동물' },
    { icon: Heart, value: '100+', label: '입양 완료' },
    { icon: Users, value: '50+', label: '자원봉사자' },
    { icon: Shield, value: '8+', label: '활동 연수' },
  ];
  const parsedStats = statsContent?.content
    ? statsContent.content.split('\n').filter(Boolean).map(line => {
        const [value, label] = line.split('|');
        return { value: value?.trim(), label: label?.trim() };
      }).filter(s => s.value && s.label)
    : null;

  return (
    <div className="min-h-screen">
      <Header />

      {/* Hero */}
      <section className="relative min-h-screen flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0">
          <img
            src={heroContent?.imageUrl || 'https://animalrights.or.kr/images/main-middle-1-1.jpg'}
            alt="Hero"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/45 to-black/70" />
        </div>
        <div className="relative z-10 text-center px-4 max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-sm text-white rounded-full px-4 py-2 text-sm mb-6">
            <PawPrint className="w-4 h-4" />
            <span>동물 보호 협회</span>
          </div>
          <h1 className={`text-5xl md:text-7xl font-bold text-white mb-6 leading-tight transition-opacity duration-300 ${contentLoaded ? 'opacity-100' : 'opacity-0'}`}>
            {heroContent?.title || '언제나 동물들의 편으로 남겠습니다'}
          </h1>
          <p className={`text-xl md:text-2xl text-white/85 mb-10 max-w-2xl mx-auto leading-relaxed transition-opacity duration-300 ${contentLoaded ? 'opacity-100' : 'opacity-0'}`}>
            {heroContent?.content || '동물권단체 케어는 버려지고 학대받는 동물들을 구조하고 보호하며, 모든 동물이 존중받는 세상을 만들기 위해 활동합니다.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/contact"
              className="bg-primary-600 hover:bg-primary-700 text-white font-semibold px-8 py-4 rounded-xl transition-all hover:scale-105 shadow-lg shadow-primary-600/30 flex items-center justify-center gap-2">
              <Handshake className="w-5 h-5" />
              자원봉사 신청
            </Link>
            <Link href="/gallery"
              className="bg-white/15 hover:bg-white/25 text-white font-semibold px-8 py-4 rounded-xl backdrop-blur-sm border border-white/30 transition-all hover:scale-105 flex items-center justify-center gap-2">
              갤러리 보기
              <ChevronRight className="w-5 h-5" />
            </Link>
          </div>
        </div>
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
          <div className="w-6 h-10 border-2 border-white/40 rounded-full flex items-start justify-center p-1">
            <div className="w-1.5 h-3 bg-white/70 rounded-full animate-bounce" />
          </div>
        </div>
      </section>

      {/* Stats Bar */}
      <section className="bg-primary-600 text-white py-10">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {(parsedStats || defaultStats).map((stat, i) => {
              const Icon = defaultStats[i]?.icon || PawPrint;
              return (
                <div key={i} className="text-center">
                  <Icon className="w-8 h-8 mx-auto mb-2 text-primary-200" />
                  <div className="text-3xl font-bold mb-1">{stat.value}</div>
                  <div className="text-primary-200 text-sm">{stat.label}</div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* About */}
      <section className="py-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
            <div>
              <div className="text-primary-600 font-semibold text-sm uppercase tracking-wider mb-3">단체 소개</div>
              <h2 className="text-4xl font-bold text-gray-900 mb-6">
                {aboutContent?.title || '동물권단체 케어 소개'}
              </h2>
              <p className="text-gray-600 leading-relaxed mb-6">
                {aboutContent?.content || '사단법인 동물권단체 케어는 동물 구조 및 보호, 입양, 동물권 법안 개정 캠페인을 통해 모든 동물이 존중받는 사회를 만들어 가고 있습니다. 전문 연구원 12명, 패널리스트 11명, 자문위원 33명이 함께합니다.'}
              </p>
              <div className="grid grid-cols-2 gap-4 mb-6">
                {[
                  { icon: Shield, title: '안전한 보호', desc: '24시간 전문 케어' },
                  { icon: Heart, title: '사랑 가득', desc: '모든 동물에게 평등한 관심' },
                  { icon: Users, title: '전문 팀', desc: '수의사 및 전문 봉사자' },
                  { icon: Star, title: '투명한 운영', desc: '공개적인 입양 절차' },
                ].map((item, i) => (
                  <div key={i} className="flex items-start gap-3 p-3 bg-gray-50 rounded-xl">
                    <div className="w-8 h-8 bg-primary-100 rounded-lg flex items-center justify-center flex-shrink-0">
                      <item.icon className="w-4 h-4 text-primary-600" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{item.title}</p>
                      <p className="text-xs text-gray-500">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
              <Link href="/about" className="inline-flex items-center gap-2 text-primary-600 font-semibold hover:gap-3 transition-all">
                더 알아보기 <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="relative">
              <div className="aspect-square rounded-3xl overflow-hidden shadow-2xl">
                <img
                  src={aboutContent?.imageUrl || 'https://animalrights.or.kr/images/main-middle-2-1.jpg'}
                  alt="단체 소개"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="absolute -bottom-6 -left-6 bg-white rounded-2xl shadow-xl p-4 flex items-center gap-3">
                <div className="w-12 h-12 bg-primary-100 rounded-xl flex items-center justify-center">
                  <PawPrint className="w-6 h-6 text-primary-600" />
                </div>
                <div>
                  <p className="font-bold text-gray-900 text-lg">2015</p>
                  <p className="text-xs text-gray-500">설립 연도</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Mission */}
      <section className="py-16 bg-gray-50 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">우리의 미션</h2>
            <p className="text-gray-500 max-w-xl mx-auto">모든 동물이 사랑받는 가정을 찾을 수 있도록 세 가지 핵심 분야에서 활동합니다.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { icon: Shield, title: '구조', desc: '위험에 처한 동물을 구조하여 안전한 환경에 보호합니다. 모든 동물의 기본 필요를 충족시킵니다.', color: 'bg-blue-500' },
              { icon: Heart, title: '치료 및 보호', desc: '수의사 검진, 예방접종, 중성화 수술 및 정기 케어로 건강하게 지냅니다.', color: 'bg-primary-500' },
              { icon: Handshake, title: '봉사 및 입양', desc: '자원봉사 프로그램 운영과 함께 동물들에게 최적의 새 가족을 찾아드립니다.', color: 'bg-purple-500' },
            ].map((card, i) => (
              <div key={i} className="bg-white rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow">
                <div className={`w-12 h-12 ${card.color} rounded-xl flex items-center justify-center mb-4`}>
                  <card.icon className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-3">{card.title}</h3>
                <p className="text-gray-500 leading-relaxed text-sm">{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Gallery Preview */}
      {gallery.length > 0 && (
        <section className="py-16 px-4">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h2 className="text-3xl font-bold text-gray-900">갤러리</h2>
                <p className="text-gray-500 text-sm mt-1">소중한 순간들</p>
              </div>
              <Link href="/gallery" className="text-primary-600 font-semibold flex items-center gap-1 hover:gap-2 transition-all">
                전체 보기 <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {gallery.map((img, i) => (
                <div key={img.id} className={`relative overflow-hidden rounded-2xl ${i === 0 ? 'row-span-2' : ''}`}>
                  <img
                    src={img.url}
                    alt={img.caption || ''}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                    style={{ height: i === 0 ? '320px' : '150px' }}
                  />
                  {img.caption && (
                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 p-3">
                      <p className="text-white text-xs">{img.caption}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="py-16 bg-primary-600 px-4">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
            {ctaContent?.title || '함께 변화를 만들어요'}
          </h2>
          <p className="text-primary-100 text-lg mb-8">
            {ctaContent?.content || '자원봉사, 후원, 입양을 통해 동물들에게 새로운 희망을 선물하세요.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/contact"
              className="bg-white text-primary-600 font-semibold px-8 py-4 rounded-xl hover:bg-gray-50 transition-colors flex items-center justify-center gap-2">
              <Handshake className="w-5 h-5" />
              자원봉사 신청
            </Link>
            <Link href="/gallery"
              className="border-2 border-white/40 text-white font-semibold px-8 py-4 rounded-xl hover:bg-white/10 transition-colors flex items-center justify-center gap-2">
              <PawPrint className="w-5 h-5" />
              갤러리 보기
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
