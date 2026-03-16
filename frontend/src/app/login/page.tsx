'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { UserRole } from '@/types';
import { PawPrint, Eye, EyeOff, LogIn } from 'lucide-react';
import toast from 'react-hot-toast';

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await login(email, password);
      // Get user from localStorage after login
      const userStr = localStorage.getItem('auth_user');
      const user = userStr ? JSON.parse(userStr) : null;
      if (user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.SHELTER_ADMIN || user?.role === UserRole.SHELTER_MANAGER) {
        router.push('/shelter/dashboard');
      } else {
        router.push('/shelter/dashboard');
      }
      toast.success(`환영합니다, ${user?.name || ''}!`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '로그인에 실패했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const fillDemo = (role: string) => {
    if (role === 'admin') {
      setEmail('admin@example.com');
      setPassword('admin123');
    } else if (role === 'manager1') {
      setEmail('manager1@example.com');
      setPassword('manager123');
    } else {
      setEmail('manager2@example.com');
      setPassword('manager123');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-korean-50 to-korean-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-korean-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-korean-600/30">
            <PawPrint className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">동물보호 관리 시스템</h1>
          <p className="text-gray-500 text-sm mt-1">로그인하여 보호소를 관리하세요</p>
        </div>

        {/* Login Form */}
        <div className="bg-white rounded-2xl shadow-xl p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">이메일</label>
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
                placeholder="admin@example.com"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">비밀번호</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm pr-12 focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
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
          </form>

          {/* Demo Accounts */}
          <div className="mt-6 pt-6 border-t border-gray-100">
            <p className="text-xs text-gray-500 text-center mb-3">데모 계정으로 빠르게 시작하기</p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: '관리자', key: 'admin' },
                { label: '매니저 1', key: 'manager1' },
                { label: '매니저 2', key: 'manager2' },
              ].map(btn => (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => fillDemo(btn.key)}
                  className="text-xs py-2 px-3 border border-gray-200 rounded-lg hover:border-korean-300 hover:text-korean-600 hover:bg-korean-50 transition-colors"
                >
                  {btn.label}
                </button>
              ))}
            </div>
            <div className="mt-3 p-3 bg-gray-50 rounded-xl text-xs text-gray-500">
              <p>관리자: admin@example.com / admin123</p>
              <p>매니저: manager1@example.com / manager123</p>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-gray-500 mt-6">
          <a href="/" className="hover:text-korean-600">← 사이트 홈으로 돌아가기</a>
        </p>
      </div>
    </div>
  );
}
