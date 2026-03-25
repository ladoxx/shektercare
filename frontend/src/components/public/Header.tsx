'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, PawPrint } from 'lucide-react';
import { cn } from '@/lib/utils';
import { contentApi } from '@/lib/api';

export default function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [headerData, setHeaderData] = useState<any>({ orgName: '동물권단체 케어' });
  const pathname = usePathname();

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);

    contentApi.getAll().then((data: any) => {
      const item = data.content?.find((c: any) => c.section === 'header');
      if (item?.content) {
        try { setHeaderData(JSON.parse(item.content)); } catch {}
      }
    }).catch(() => {});

    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const orgName = headerData.orgName || '동물권단체 케어';
  const logoUrl = headerData.logoUrl || 'https://animalrights.or.kr/images/logo.png';

  const navLinks = [
    { href: '/', label: '홈' },
    { href: '/about', label: '단체 소개' },
    { href: '/gallery', label: '갤러리' },
    { href: '/contact', label: '문의하기' },
    { href: '/volunteer', label: '자원봉사' },
  ];

  return (
    <header className={cn(
      'fixed top-0 left-0 right-0 z-40 transition-all duration-300',
      isScrolled ? 'bg-white/95 backdrop-blur-md shadow-sm' : 'bg-transparent'
    )}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2 group">
            <img
              src={logoUrl}
              alt={orgName}
              className="h-9 w-auto object-contain group-hover:scale-105 transition-transform"
              onError={e => {
                const t = e.currentTarget;
                t.style.display = 'none';
                const next = t.nextElementSibling as HTMLElement;
                if (next) next.style.display = 'flex';
              }}
            />
            <div className="w-9 h-9 bg-primary-600 rounded-xl items-center justify-center shadow-md hidden">
              <PawPrint className="w-5 h-5 text-white" />
            </div>
            <span className={cn('font-bold text-lg transition-colors', isScrolled ? 'text-gray-900' : 'text-white')}>
              {orgName}
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6">
            {navLinks.map(link => (
              <Link key={link.href} href={link.href} className={cn(
                'text-sm font-medium transition-colors hover:text-primary-500',
                pathname === link.href
                  ? (isScrolled ? 'text-primary-600' : 'text-white font-semibold')
                  : (isScrolled ? 'text-gray-700' : 'text-white/90 hover:text-white')
              )}>
                {link.label}
              </Link>
            ))}
            <Link href="/login" className="ml-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors">
              로그인
            </Link>
          </nav>

          <button className="md:hidden p-2 rounded-lg" onClick={() => setIsMenuOpen(!isMenuOpen)}>
            {isMenuOpen
              ? <X className={cn('w-6 h-6', isScrolled ? 'text-gray-700' : 'text-white')} />
              : <Menu className={cn('w-6 h-6', isScrolled ? 'text-gray-700' : 'text-white')} />
            }
          </button>
        </div>
      </div>

      {isMenuOpen && (
        <div className="md:hidden bg-white border-t border-gray-100 shadow-lg">
          <div className="px-4 py-3 space-y-1">
            {navLinks.map(link => (
              <Link key={link.href} href={link.href}
                className="block py-2 px-3 text-sm text-gray-700 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                onClick={() => setIsMenuOpen(false)}>
                {link.label}
              </Link>
            ))}
            <Link href="/login"
              className="block w-full text-center mt-2 bg-primary-600 text-white text-sm font-medium px-4 py-2.5 rounded-lg"
              onClick={() => setIsMenuOpen(false)}>
              로그인
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
