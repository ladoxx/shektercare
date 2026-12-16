'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { PawPrint, Eye, EyeOff, LogIn, Smartphone, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { contentApi } from '@/lib/api';

const REMEMBER_KEY = 'remembered_email';

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loginPage, setLoginPage] = useState<{ title?: string; subtitle?: string; logoUrl?: string }>({});
  const [mobileApp, setMobileApp] = useState<{
    version?: string;
    releaseNotes?: string;
    downloadUrl?: string;
    iosUrl?: string;
    showDownloadSection?: boolean;
  } | null>(null);

  // 저장된 이메일 불러오기 (보안상 비밀번호는 저장하지 않음)
  useEffect(() => {
    try {
      // Remove legacy plaintext credentials if present
      localStorage.removeItem('remembered_credentials');
      const savedEmail = localStorage.getItem(REMEMBER_KEY);
      if (savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      }
    } catch {}

    contentApi.getAll().then((data: any) => {
      const item = (data.content || []).find((c: any) => c.section === 'login_page');
      if (item) {
        try { setLoginPage(JSON.parse(item.content || '{}')); } catch {}
      }
    }).catch(() => {});

    api.get('/system/mobile-version').then((res) => {
      if (res.data) setMobileApp(res.data);
    }).catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const user = await login(email, password);
      // 이메일 기억하기 (비밀번호는 저장하지 않음)
      if (rememberMe) {
        localStorage.setItem(REMEMBER_KEY, email.trim());
      } else {
        localStorage.removeItem(REMEMBER_KEY);
      }
      const fromParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('from') : null;
      let safeTarget = '/shelter/dashboard';
      if (fromParam && !fromParam.includes('\\') && (fromParam.startsWith('/shelter') || fromParam.startsWith('/adopt'))) {
        try {
          const parsed = new URL(fromParam, window.location.origin);
          if (parsed.origin === window.location.origin) {
            safeTarget = parsed.pathname + parsed.search;
          }
        } catch {}
      }
      router.push(safeTarget);
      toast.success(`환영합니다, ${user?.name || ''}!`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '로그인에 실패했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const title = loginPage.title || '동물보호 관리 시스템';
  const subtitle = loginPage.subtitle || '로그인하여 보호소를 관리하세요';
  const logoUrl = loginPage.logoUrl;

  return (
    <div className="min-h-screen bg-[#faf9f6] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-korean-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-korean-600/30 overflow-hidden">
            {logoUrl ? (
              <img src={logoUrl} alt="logo" className="w-full h-full object-cover" />
            ) : (
              <PawPrint className="w-8 h-8 text-white" />
            )}
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          <p className="text-gray-500 text-sm mt-1">{subtitle}</p>
        </div>

        {/* Login Form */}
        <div className="bg-white rounded-2xl shadow-xl p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-gray-700 mb-1.5">이메일</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
                placeholder="이메일을 입력하세요"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-gray-700 mb-1.5">비밀번호</label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-4 py-3 text-base sm:text-sm pr-12 focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2.5 text-gray-400 hover:text-gray-600 rounded-lg"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* 이메일 기억하기 */}
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={e => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 accent-korean-600"
              />
              <span className="text-sm text-gray-600">이메일 기억하기</span>
            </label>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-korean-600 hover:bg-korean-700 text-white font-semibold py-3 px-6 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <LogIn className="w-5 h-5" />
              )}
              {isLoading ? '로그인 중...' : '로그인'}
            </button>

            <div className="flex items-center justify-between text-sm pt-1">
              <Link href="/adopt" className="text-gray-500 hover:text-gray-700 hover:underline">
                ← 입양 포털로 이동
              </Link>
              <Link href="/forgot-password" className="text-korean-600 hover:text-korean-700 hover:underline">
                비밀번호를 잊으셨나요?
              </Link>
            </div>
          </form>
        </div>

        {/* CARE 모바일 앱 다운로드 섹션 (최고 관리자가 시스템 관리에서 설정) */}
        {mobileApp?.showDownloadSection !== false && (mobileApp?.downloadUrl || mobileApp?.iosUrl) && (
          <div className="mt-4 bg-white/95 backdrop-blur-sm rounded-2xl shadow-lg border border-white/60 p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#23266d] to-[#14b8a6] text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                <Smartphone className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-gray-900">CARE 모바일 앱 다운로드</p>
                  {mobileApp.version && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                      v{mobileApp.version}
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 truncate mt-0.5">
                  {mobileApp.releaseNotes || '직원 · 관리자 전용 보호소 통합 관리 앱'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {mobileApp.downloadUrl && (
                <a
                  href={mobileApp.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-[140px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2d3082] hover:bg-[#1e2163] text-white text-xs font-bold transition-colors shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  Android 앱 다운로드 (APK)
                </a>
              )}
              {mobileApp.iosUrl && (
                <a
                  href={mobileApp.iosUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-[120px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-bold transition-colors shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  iOS 다운로드
                </a>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
