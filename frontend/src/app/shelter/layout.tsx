'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { usePermissions } from '@/hooks/usePermission';
import { UserRole } from '@/types';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard, Building2, PawPrint, Users, BarChart3,
  Globe, LogOut, Menu, X, ChevronRight, PawPrintIcon, Heart, Stethoscope, HandHeart, ShieldCheck,
} from 'lucide-react';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import OnboardingModal from '@/components/shelter/OnboardingModal';
import { contentApi } from '@/lib/api';

interface NavItem {
  href: string;
  label: string;
  icon: any;
  adminOnly?: boolean;
  roles?: string[];       // 특정 역할만 보이는 메뉴
  permission?: string;    // 이 권한이 있어야 보이는 메뉴 (STAFF가 아닌 역할에 적용)
}

const navItems: NavItem[] = [
  { href: '/shelter/dashboard', label: '대시보드', icon: LayoutDashboard },
  { href: '/shelter/shelters', label: '보호소 관리', icon: Building2, permission: 'cage_view' },
  { href: '/shelter/dogs', label: '강아지 관리', icon: PawPrint, permission: 'dog_view' },
  { href: '/shelter/hospital', label: '병원 관리', icon: Stethoscope, permission: 'hospital_view' },
  { href: '/shelter/adoption', label: '입양 관리', icon: HandHeart, permission: 'adoption_view' },
  { href: '/shelter/volunteers', label: '자원봉사 신청', icon: Heart },
  { href: '/shelter/users', label: '사용자 관리', icon: Users, roles: ['SUPER_ADMIN', 'SHELTER_ADMIN', 'SHELTER_MANAGER'] },
  { href: '/shelter/permissions', label: '권한 관리', icon: ShieldCheck, roles: ['SUPER_ADMIN'] },
  { href: '/shelter/reports', label: '보고서', icon: BarChart3, permission: 'report_excel' },
];

export default function ShelterLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, isAuthenticated, logout, refreshPermissions } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [appSettings, setAppSettings] = useState<any>({});

  // Must be called unconditionally — before any early return
  const staffPerms = usePermissions(['dog_view', 'cage_view', 'cage_transfer', 'cage_status_change', 'hospital_view', 'adoption_view', 'report_excel', 'report_system', 'user_view']);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  // Re-fetch permissions on route change and window focus so DB updates are reflected immediately
  useEffect(() => {
    if (isAuthenticated) refreshPermissions();
  }, [pathname]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const handleFocus = () => refreshPermissions();
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [isAuthenticated]);

  useEffect(() => {
    contentApi.getAll().then((data: any) => {
      const raw = (data.content || []).find((c: any) => c.section === 'app_settings');
      if (raw) {
        try { setAppSettings(JSON.parse(raw.content || '{}')); } catch {}
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    document.title = appSettings.siteTitle || '동물권단체 케어';
  }, [appSettings.siteTitle]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" text="로딩 중..." />
      </div>
    );
  }

  if (!isAuthenticated) return null;

  const isAdmin = user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.SHELTER_ADMIN;
  const isStaff = user?.role === UserRole.STAFF;

  // For STAFF: base pages always allowed, plus permission-gated pages
  const staffAllowedHrefs = ['/shelter/dashboard', '/shelter/dogs'];
  if (isStaff && (staffPerms.cage_view || staffPerms.cage_transfer || staffPerms.cage_status_change)) {
    staffAllowedHrefs.push('/shelter/shelters');
  }
  if (isStaff && staffPerms.hospital_view) staffAllowedHrefs.push('/shelter/hospital');
  if (isStaff && staffPerms.adoption_view) staffAllowedHrefs.push('/shelter/adoption');
  if (isStaff && (staffPerms.report_excel || staffPerms.report_system)) staffAllowedHrefs.push('/shelter/reports');

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  return (
    <div className="h-screen bg-gray-50 flex overflow-hidden">
      {user && <OnboardingModal userId={user.id} />}
      {/* Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-20 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={cn(
        'fixed top-0 left-0 h-full w-64 bg-gray-900 text-white z-30 transition-transform duration-300',
        'lg:translate-x-0 lg:static lg:h-screen lg:flex lg:flex-col',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      )}>
        {/* Logo */}
        <div className="flex items-center gap-3 px-6 py-5 border-b border-gray-700/50">
          <div className="w-9 h-9 bg-korean-500 rounded-xl flex items-center justify-center overflow-hidden flex-shrink-0">
            {appSettings.sidebarLogoUrl ? (
              <img src={appSettings.sidebarLogoUrl} alt="logo" className="w-full h-full object-cover" />
            ) : (
              <PawPrintIcon className="w-5 h-5 text-white" />
            )}
          </div>
          <div>
            <p className="font-bold text-sm">{appSettings.sidebarTitle || '보호소 관리'}</p>
            <p className="text-xs text-gray-400">{appSettings.orgShortName || 'Animal Org'}</p>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="ml-auto lg:hidden text-gray-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map(item => {
            if (item.adminOnly && !isAdmin) return null;
            if (item.roles && !item.roles.includes(user?.role || '')) return null;
            if (isStaff && !staffAllowedHrefs.includes(item.href)) return null;
            // For non-STAFF and non-Admin: hide menu if a required permission is not granted
            if (!isStaff && !isAdmin && item.permission && !staffPerms[item.permission as keyof typeof staffPerms]) return null;
            const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all text-sm font-medium',
                  isActive
                    ? 'bg-korean-600 text-white'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                )}
              >
                <item.icon className="w-4.5 h-4.5 flex-shrink-0" />
                {item.label}
                {isActive && <ChevronRight className="w-3.5 h-3.5 ml-auto" />}
              </Link>
            );
          })}

          {isAdmin && (
            <Link
              href="/admin"
              onClick={() => setSidebarOpen(false)}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all text-sm font-medium text-gray-400 hover:text-white hover:bg-gray-800"
            >
              <Globe className="w-4.5 h-4.5 flex-shrink-0" />
              사이트 관리
            </Link>
          )}
        </nav>

        {/* User */}
        <div className="px-4 py-4 border-t border-gray-700/50">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 bg-korean-600 rounded-full flex items-center justify-center text-sm font-bold">
              {user?.name?.[0] || '?'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{user?.name}</p>
              <p className="text-xs text-gray-400 truncate">{user?.email}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-400 hover:text-red-400 hover:bg-gray-800 rounded-xl transition-colors"
          >
            <LogOut className="w-4 h-4" />
            로그아웃
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TopBar */}
        <header className="bg-white border-b border-gray-200 px-4 py-3 flex items-center gap-3 sticky top-0 z-10">
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-gray-700 hidden lg:block">
              {navItems.find(n => pathname === n.href || pathname.startsWith(n.href + '/'))?.label || '보호소 관리'}
            </h2>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <div className="w-8 h-8 bg-korean-100 rounded-full flex items-center justify-center text-korean-700 font-bold text-xs">
              {user?.name?.[0] || '?'}
            </div>
            <span className="hidden sm:block text-gray-700 font-medium">{user?.name}</span>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-auto p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
