'use client';

import React, { useEffect, useState } from 'react';
import Header from '@/components/public/Header';
import Footer from '@/components/public/Footer';
import { Phone, Mail, MapPin, Clock, PawPrint, Handshake } from 'lucide-react';
import { contentApi } from '@/lib/api';
import Link from 'next/link';

interface ContactInfo {
  address: string[];
  phone: string[];
  email: string[];
  hours: string[];
}

function parseContactContent(raw: string): ContactInfo {
  const info: ContactInfo = { address: [], phone: [], email: [], hours: [] };
  const lines = raw.split('\n').filter(Boolean);
  lines.forEach(line => {
    const lower = line.toLowerCase();
    const val = line.includes(':') ? line.split(':').slice(1).join(':').trim() : line.trim();
    if (!val) return;
    // address keywords (KO + EN + TR)
    if (lower.includes('주소') || lower.includes('address') || lower.includes('adres')) {
      info.address.push(val);
    // phone keywords (KO + EN + TR)
    } else if (lower.includes('전화') || lower.includes('phone') || lower.includes('tel') || lower.includes('telefon')) {
      info.phone.push(val);
    // email keywords (KO + EN + TR)
    } else if (lower.includes('이메일') || lower.includes('email') || lower.includes('e-mail') || lower.includes('e-posta')) {
      info.email.push(val);
    // hours keywords (KO + EN + TR)
    } else if (lower.includes('운영') || lower.includes('시간') || lower.includes('hour') || lower.includes('çalışma') || lower.includes('saati') || lower.includes('saat')) {
      info.hours.push(val);
    }
  });
  return info;
}

export default function ContactPage() {
  const [contactInfo, setContactInfo] = useState<ContactInfo>({
    address: ['경기도 용인시 수지구 광교중앙로 298, 903호'],
    phone: ['02) 313-8886'],
    email: ['care@animalrights.or.kr'],
    hours: ['평일 09:00 - 18:00'],
  });

  useEffect(() => {
    contentApi.getAll().then((data: any) => {
      const contact = (data.content || []).find((c: any) => c.section === 'contact');
      if (contact?.content) {
        const parsed = parseContactContent(contact.content);
        setContactInfo(prev => ({
          address: parsed.address.length ? parsed.address : prev.address,
          phone: parsed.phone.length ? parsed.phone : prev.phone,
          email: parsed.email.length ? parsed.email : prev.email,
          hours: parsed.hours.length ? parsed.hours : prev.hours,
        }));
      }
    }).catch(() => {});
  }, []);

  const sections = [
    { icon: MapPin, title: '주소', lines: contactInfo.address },
    { icon: Phone, title: '전화번호', lines: contactInfo.phone },
    { icon: Mail, title: '이메일', lines: contactInfo.email },
    { icon: Clock, title: '운영 시간', lines: contactInfo.hours },
  ];

  return (
    <div className="min-h-screen">
      <Header />

      {/* Hero */}
      <section className="relative pt-32 pb-20 bg-gradient-to-br from-primary-600 to-primary-800 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-5xl font-bold text-white mb-6">문의하기</h1>
          <p className="text-primary-100 text-xl">
            궁금한 점, 자원봉사 신청, 후원 문의 등 언제든지 연락주세요.
          </p>
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-20 bg-white" style={{ clipPath: 'ellipse(55% 100% at 50% 100%)' }} />
      </section>

      {/* Contact Info */}
      <section className="py-20 px-4">
        <div className="max-w-4xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-12">
            {sections.map((item, i) => (
              <div key={i} className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow flex items-start gap-4">
                <div className="w-11 h-11 bg-primary-100 rounded-xl flex items-center justify-center flex-shrink-0">
                  <item.icon className="w-5 h-5 text-primary-600" />
                </div>
                <div>
                  <h4 className="font-semibold text-gray-900 mb-1.5">{item.title}</h4>
                  {item.lines.map((line, j) => (
                    <p key={j} className="text-gray-600 text-sm leading-relaxed">{line}</p>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Volunteer CTA */}
          <div className="bg-primary-600 rounded-3xl p-10 text-center text-white">
            <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center mx-auto mb-5">
              <Handshake className="w-7 h-7 text-white" />
            </div>
            <h2 className="text-2xl font-bold mb-3">자원봉사 신청</h2>
            <p className="text-primary-100 mb-6 max-w-md mx-auto leading-relaxed">
              동물들과 함께하고 싶으신가요? 자원봉사자를 항상 환영합니다. 위 연락처로 문의하시면 안내드립니다.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <a href={`mailto:${contactInfo.email[0] || 'info@animalcare.or.kr'}`}
                className="bg-white text-primary-600 font-semibold px-6 py-3 rounded-xl hover:bg-gray-50 transition-colors flex items-center justify-center gap-2">
                <Mail className="w-4 h-4" />
                이메일로 문의
              </a>
              <Link href="/gallery"
                className="border-2 border-white/40 text-white font-semibold px-6 py-3 rounded-xl hover:bg-white/10 transition-colors flex items-center justify-center gap-2">
                <PawPrint className="w-4 h-4" />
                갤러리 보기
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
