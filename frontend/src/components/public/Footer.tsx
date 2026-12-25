'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Phone, Mail, Instagram, Facebook, Youtube, BookOpen } from 'lucide-react';
import { contentApi } from '@/lib/api';

export default function Footer() {
  const [footerData, setFooterData] = useState<any>({});
  const [contactData, setContactData] = useState<Record<string, string>>({});

  useEffect(() => {
    contentApi.getAll().then((data: any) => {
      const contents = data.content || [];

      // Footer JSON
      const footerItem = contents.find((c: any) => c.section === 'footer');
      if (footerItem?.content) {
        try { setFooterData(JSON.parse(footerItem.content)); } catch {}
      }

      // Contact fields
      const contactItem = contents.find((c: any) => c.section === 'contact');
      if (contactItem?.content) {
        const parsed: Record<string, string> = {};
        contactItem.content.split('\n').forEach((line: string) => {
          const idx = line.indexOf(':');
          if (idx > -1) parsed[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
        });
        setContactData(parsed);
      }
    }).catch(() => {});
  }, []);

  const orgName = footerData.orgName || '사단법인 동물권단체 케어';
  const description = footerData.description || '언제나 동물들의 편으로 남겠습니다.';
  const copyright = footerData.copyright || `Copyright © ${new Date().getFullYear()} 사단법인 동물권단체 케어. All Rights Reserved.`;
  const registrationNo = footerData.registrationNo || '234-82-00138';
  const representative = footerData.representative || '이찬';

  const socials = [
    { href: footerData.facebook, icon: Facebook, label: 'Facebook' },
    { href: footerData.instagram, icon: Instagram, label: 'Instagram' },
    { href: footerData.youtube, icon: Youtube, label: 'YouTube' },
    { href: footerData.naverBlog, icon: BookOpen, label: 'Naver Blog' },
  ]
    .filter((s) => typeof s.href === 'string' && /^https?:\/\//i.test(s.href.trim()))
    .map((s) => ({ ...s, href: s.href.trim() }));

  return (
    <footer className="bg-gray-900 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Brand */}
          <div>
            <p className="font-bold text-lg text-white mb-2">{orgName}</p>
            <p className="text-gray-400 text-sm leading-relaxed max-w-xs">{description}</p>
            {socials.length > 0 && (
              <div className="flex gap-3 mt-5">
                {socials.map(({ href, icon: Icon, label }) => (
                  <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                    title={label}
                    className="w-9 h-9 bg-gray-800 hover:bg-primary-600 rounded-lg flex items-center justify-center transition-colors">
                    <Icon className="w-4 h-4" />
                  </a>
                ))}
              </div>
            )}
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
              {contactData['전화'] && (
                <li className="flex items-center gap-2 text-gray-400 text-sm">
                  <Phone className="w-4 h-4 text-primary-400 flex-shrink-0" />
                  <span>{contactData['전화']}</span>
                </li>
              )}
              {contactData['이메일'] && (
                <li className="flex items-center gap-2 text-gray-400 text-sm">
                  <Mail className="w-4 h-4 text-primary-400 flex-shrink-0" />
                  <span>{contactData['이메일']}</span>
                </li>
              )}
              {contactData['운영시간'] && (
                <li className="text-gray-500 text-xs mt-2">{contactData['운영시간']}</li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-gray-500 text-sm">{copyright}</p>
          {registrationNo && <p className="text-gray-600 text-xs">고유번호 {registrationNo}</p>}
        </div>
      </div>
    </footer>
  );
}
