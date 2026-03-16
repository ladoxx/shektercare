'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { PawPrint, Phone, Mail, Instagram, Facebook, Youtube } from 'lucide-react';
import { contentApi } from '@/lib/api';

export default function Footer() {
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  useEffect(() => {
    contentApi.getAll().then((data: any) => {
      const contact = data.content?.find((c: any) => c.section === 'contact');
      if (contact?.content) {
        const lines: string[] = contact.content.split('\n');
        lines.forEach((line: string) => {
          if (line.toLowerCase().includes('telefon') || line.includes('전화')) {
            setPhone(line.split(':').slice(1).join(':').trim());
          }
          if (line.toLowerCase().includes('e-posta') || line.toLowerCase().includes('email') || line.includes('이메일')) {
            setEmail(line.split(':').slice(1).join(':').trim());
          }
        });
      }
    }).catch(() => {});
  }, []);

  return (
    <footer className="bg-gray-900 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <img
                src="https://animalrights.or.kr/images/carekorean_white_1.png"
                alt="동물권단체 케어"
                className="h-8 w-auto object-contain"
                onError={e => { e.currentTarget.style.display = 'none'; }}
              />
            </div>
            <p className="text-gray-400 text-sm leading-relaxed max-w-xs">
              언제나 동물들의 편으로 남겠습니다. 사단법인 동물권단체 케어는 동물 구조, 보호, 입양 및 동물권 법안 개정을 위해 활동합니다.
            </p>
            <div className="flex gap-3 mt-5">
              <a href="https://www.facebook.com/CAREanimalKorea" target="_blank" rel="noopener noreferrer"
                className="w-9 h-9 bg-gray-800 hover:bg-primary-600 rounded-lg flex items-center justify-center transition-colors">
                <Facebook className="w-4 h-4" />
              </a>
              <a href="https://www.instagram.com/care_korea_official/" target="_blank" rel="noopener noreferrer"
                className="w-9 h-9 bg-gray-800 hover:bg-primary-600 rounded-lg flex items-center justify-center transition-colors">
                <Instagram className="w-4 h-4" />
              </a>
              <a href="https://www.youtube.com/channel/UC3xG8UBi0oj4NzF5uk2ey-A" target="_blank" rel="noopener noreferrer"
                className="w-9 h-9 bg-gray-800 hover:bg-primary-600 rounded-lg flex items-center justify-center transition-colors">
                <Youtube className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Links */}
          <div>
            <h3 className="font-semibold text-sm mb-4 text-gray-300 uppercase tracking-wider">빠른 링크</h3>
            <ul className="space-y-2">
              {[
                { href: '/', label: '홈' },
                { href: '/about', label: '단체 소개' },
                { href: '/gallery', label: '갤러리' },
                { href: '/contact', label: '문의하기' },
                { href: '/login', label: '관리자 로그인' },
              ].map(link => (
                <li key={link.href}>
                  <Link href={link.href} className="text-gray-400 hover:text-white text-sm transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="font-semibold text-sm mb-4 text-gray-300 uppercase tracking-wider">연락처</h3>
            <ul className="space-y-3">
              {phone && (
                <li className="flex items-center gap-2 text-gray-400 text-sm">
                  <Phone className="w-4 h-4 text-primary-400 flex-shrink-0" />
                  <span>{phone}</span>
                </li>
              )}
              {email && (
                <li className="flex items-center gap-2 text-gray-400 text-sm">
                  <Mail className="w-4 h-4 text-primary-400 flex-shrink-0" />
                  <span>{email}</span>
                </li>
              )}
              {!phone && !email && (
                <li className="text-gray-500 text-sm">연락처 정보는 관리자 패널에서 설정하세요.</li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-gray-500 text-sm">
            &copy; {new Date().getFullYear()} 사단법인 동물권단체 케어. All rights reserved.
          </p>
          <p className="text-gray-600 text-xs">고유번호 234-82-00138 · 대표 이찬</p>
        </div>
      </div>
    </footer>
  );
}
