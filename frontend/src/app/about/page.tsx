'use client';

import React from 'react';
import Header from '@/components/public/Header';
import Footer from '@/components/public/Footer';
import { Heart, Shield, Users, Star, Award, Target } from 'lucide-react';

export default function AboutPage() {
  return (
    <div className="min-h-screen">
      <Header />

      {/* Hero */}
      <section className="relative pt-32 pb-20 bg-gradient-to-br from-primary-600 to-primary-800 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-5xl font-bold text-white mb-6">단체 소개</h1>
          <p className="text-primary-100 text-xl leading-relaxed">
            2015년부터 버려진 동물들에게 희망을 드리기 위해 노력하고 있습니다.
          </p>
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-20 bg-white" style={{ clipPath: 'ellipse(55% 100% at 50% 100%)' }} />
      </section>

      {/* Story */}
      <section className="py-16 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
            <div>
              <h2 className="text-3xl font-bold text-gray-900 mb-6">우리의 이야기</h2>
              <p className="text-gray-600 leading-relaxed mb-4">
                동물 보호 협회는 2015년 서울에서 뜻있는 사람들이 모여 설립되었습니다. 설립 목적은 길거리를 떠돌거나 버려진 동물들을 위한 체계적인 지원 네트워크를 구축하는 것이었습니다.
              </p>
              <p className="text-gray-600 leading-relaxed mb-4">
                현재 2개의 보호소, 50명 이상의 자원봉사자, 500회 이상의 구조 활동으로 대한민국에서 가장 활발한 동물 보호 단체 중 하나가 되었습니다.
              </p>
              <p className="text-gray-600 leading-relaxed">
                매번 동물을 구조하고 새로운 가정을 찾아드릴 때마다 우리는 다시 힘을 얻고, 이 길을 계속 걸어갈 수 있습니다.
              </p>
            </div>
            <div className="relative">
              <img
                src="https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=600&q=80"
                alt="우리의 이야기"
                className="rounded-2xl shadow-xl w-full object-cover h-80"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Mission & Vision */}
      <section className="py-16 bg-gray-50 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="bg-white rounded-2xl p-8 shadow-sm">
              <div className="w-12 h-12 bg-primary-100 rounded-xl flex items-center justify-center mb-5">
                <Target className="w-6 h-6 text-primary-600" />
              </div>
              <h3 className="text-2xl font-bold text-gray-900 mb-4">우리의 미션</h3>
              <p className="text-gray-600 leading-relaxed">
                모든 동물이 안전하고 건강하며 사랑받는 환경에서 살 수 있도록 합니다. 버려진 동물을 구조하고 치료하여 적합한 가정과 연결함으로써 사회적 인식을 높입니다.
              </p>
            </div>
            <div className="bg-white rounded-2xl p-8 shadow-sm">
              <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center mb-5">
                <Star className="w-6 h-6 text-purple-600" />
              </div>
              <h3 className="text-2xl font-bold text-gray-900 mb-4">우리의 비전</h3>
              <p className="text-gray-600 leading-relaxed">
                사람과 동물이 조화롭게 공존하고, 모든 생명이 존중받는 사회를 만들어 갑니다. 동물 권리 분야에서 전국적으로 모범이 되는 단체를 목표로 합니다.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="py-16 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">우리의 가치</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { icon: Heart, color: 'text-red-500 bg-red-50', title: '사랑', desc: '모든 동물에게 무조건적인 사랑과 따뜻함으로 다가갑니다.' },
              { icon: Shield, color: 'text-blue-500 bg-blue-50', title: '책임', desc: '맡은 모든 동물에 대해 완전한 책임을 집니다.' },
              { icon: Users, color: 'text-green-500 bg-green-50', title: '연대', desc: '자원봉사자와 후원자들과 함께 강력한 네트워크를 구성합니다.' },
              { icon: Award, color: 'text-yellow-500 bg-yellow-50', title: '품질', desc: '돌봄과 입양 과정에서 최고의 기준을 적용합니다.' },
              { icon: Target, color: 'text-purple-500 bg-purple-50', title: '투명성', desc: '모든 활동을 공개적이고 투명하게 운영합니다.' },
              { icon: Star, color: 'text-orange-500 bg-orange-50', title: '지속가능성', desc: '장기적인 해결책을 위해 체계적으로 활동합니다.' },
            ].map((val, i) => (
              <div key={i} className="flex items-start gap-4 p-5 border border-gray-100 rounded-2xl hover:shadow-md transition-shadow">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${val.color.split(' ')[1]}`}>
                  <val.icon className={`w-5 h-5 ${val.color.split(' ')[0]}`} />
                </div>
                <div>
                  <h4 className="font-semibold text-gray-900 mb-1">{val.title}</h4>
                  <p className="text-sm text-gray-500">{val.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="py-16 bg-gray-50 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">우리 팀</h2>
            <p className="text-gray-500 max-w-xl mx-auto">열정적인 자원봉사자와 전문 인력이 동물을 위해 함께 일하고 있습니다.</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {[
              { name: '김지영', role: '수석 수의사', img: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&q=80' },
              { name: '박민준', role: '단체 대표', img: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&q=80' },
              { name: '이수현', role: '케어 코디네이터', img: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&q=80' },
              { name: '최준호', role: '입양 담당자', img: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&q=80' },
            ].map((member, i) => (
              <div key={i} className="text-center">
                <img
                  src={member.img}
                  alt={member.name}
                  className="w-20 h-20 rounded-full object-cover mx-auto mb-3 shadow-md"
                />
                <h4 className="font-semibold text-gray-900 text-sm">{member.name}</h4>
                <p className="text-xs text-gray-500">{member.role}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
