'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { usePermissions } from '@/hooks/usePermission';
import { UserRole } from '@/types';
import { cn, getRoleText } from '@/lib/utils';
import {
  LayoutDashboard,
  Building2,
  PawPrint,
  Users,
  BarChart3,
  LogOut,
  Menu,
  X,
  ChevronRight,
  PawPrintIcon,
  Stethoscope,
  HandHeart,
  ShieldCheck,
  Settings,
  UserCircle,
  Globe,
  ExternalLink,
  Smartphone,
  Download,
} from 'lucide-react';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import OnboardingModal from '@/components/shelter/OnboardingModal';
import api, { contentApi } from '@/lib/api';

interface NavItem {
  href: string;
  label: string;
  icon: any;
  group: 'ops' | 'adopt' | 'admin';
  adminOnly?: boolean;
  roles?: string[];
  permission?: string;
}

const NAV_GROUPS: { key: 'ops' | 'adopt' | 'admin'; title: string }[] = [
  { key: 'ops', title: '보호소 운영' },
  { key: 'adopt', title: '입양 · 포털' },
  { key: 'admin', title: '관리 · 설정' },
];

const navItems: NavItem[] = [
  { href: '/shelter/dashboard', label: '대시보드', icon: LayoutDashboard, group: 'ops' },
  { href: '/shelter/shelters', label: '보호소 관리', icon: Building2, group: 'ops', permission: 'cage_view' },
  { href: '/shelter/dogs', label: '강아지 관리', icon: PawPrint, group: 'ops', permission: 'dog_view' },
  { href: '/shelter/hospital', label: '병원 관리', icon: Stethoscope, group: 'ops', permission: 'hospital_view' },
  { href: '/shelter/adoption', label: '입양 관리', icon: HandHeart, group: 'adopt', permission: 'adoption_view' },
  { href: '/shelter/adopt-portal', label: '입양 포털 관리', icon: Globe, group: 'adopt', permission: 'adopt_portal_view' },
  { href: '/shelter/users', label: '사용자 관리', icon: Users, group: 'admin', roles: ['SUPER_ADMIN', 'SHELTER_ADMIN', 'SHELTER_MANAGER'] },
  { href: '/shelter/permissions', label: '권한 관리', icon: ShieldCheck, group: 'admin', roles: ['SUPER_ADMIN'] },
  { href: '/shelter/reports', label: '보고서', icon: BarChart3, group: 'admin', permission: 'report_excel' },
  { href: '/shelter/system', label: '시스템 관리', icon: Settings, group: 'admin', roles: ['SUPER_ADMIN', 'SHELTER_ADMIN'] },
  { href: '/shelter/profile', label: '내 프로필', icon: UserCircle, group: 'admin' },
];

export default function ShelterLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, isAuthenticated, logout, refreshPermissions } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [appSettings, setAppSettings] = useState<any>({});
  const [mobileApp, setMobileApp] = useState<{
    version?: string;
    downloadUrl?: string;
    iosUrl?: string;
    showDownloadSection?: boolean;
  } | null>(null);

  // Must be called unconditionally — before any early return
  const staffPerms = usePermissions([
    'dog_view',
    'cage_view',
    'cage_transfer',
    'cage_status_change',
    'hospital_view',
    'adoption_view',
    'adopt_portal_view',
    'report_excel',
    'report_system',
    'user_view',
  ]);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  // Re-fetch permissions at most once every 60s instead of every click/focus
  const lastPermFetchRef = React.useRef<number>(Date.now());
  useEffect(() => {
    if (!isAuthenticated) return;
    const now = Date.now();
    if (now - lastPermFetchRef.current > 60_000) {
      lastPermFetchRef.current = now;
      refreshPermissions();
    }
  }, [pathname, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const handleFocus = () => {
      const now = Date.now();
      if (now - lastPermFetchRef.current > 60_000) {
        lastPermFetchRef.current = now;
        refreshPermissions();
      }
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [isAuthenticated]);

  useEffect(() => {
    contentApi
      .getAll()
      .then((data: any) => {
        const raw = (data.content || []).find((c: any) => c.section === 'app_settings');
        if (raw) {
          try {
            setAppSettings(JSON.parse(raw.content || '{}'));
          } catch {}
        }
      })
      .catch(() => {});

    api
      .get('/system/mobile-version')
      .then((res) => {
        if (res.data) setMobileApp(res.data);
      })
      .catch(() => {});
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
  const staffAllowedHrefs = ['/shelter/dashboard', '/shelter/dogs', '/shelter/profile'];
  if (isStaff && (staffPerms.cage_view || staffPerms.cage_transfer || staffPerms.cage_status_change)) {
    staffAllowedHrefs.push('/shelter/shelters');
  }
  if (isStaff && staffPerms.hospital_view) staffAllowedHrefs.push('/shelter/hospital');
  if (isStaff && staffPerms.adoption_view) staffAllowedHrefs.push('/shelter/adoption');
  if (isStaff && staffPerms.adopt_portal_view) staffAllowedHrefs.push('/shelter/adopt-portal');
  if (isStaff && (staffPerms.report_excel || staffPerms.report_system)) staffAllowedHrefs.push('/shelter/reports');

  const isItemVisible = (item: NavItem) => {
    if (item.adminOnly && !isAdmin) return false;
    if (item.roles && !item.roles.includes(user?.role || '')) return false;
    if (isStaff && !staffAllowedHrefs.includes(item.href)) return false;
    if (!isStaff && !isAdmin && item.permission && !staffPerms[item.permission as keyof typeof staffPerms]) {
      return false;
    }
    return true;
  };

  const activeNavItem = navItems.find(
    (n) => pathname === n.href || pathname.startsWith(n.href + '/')
  );

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  return (
    <div className="h-screen bg-[#faf9f6] flex overflow-hidden" style={{ height: '100dvh' }}>
      {user && <OnboardingModal userId={user.id} />}

      {/* Mobile Backdrop Overlay */}
      <div
        onClick={() => setSidebarOpen(false)}
        className={cn(
          'fixed inset-0 bg-[#121336]/60 backdrop-blur-sm z-20 lg:hidden transition-opacity duration-300',
          sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        )}
      />

      {/* Premium Layered Gradient Sidebar */}
      <aside
        className={cn(
          'fixed top-0 left-0 h-full w-[272px] text-white z-30 transition-transform duration-300 ease-out flex flex-col overflow-hidden',
          'bg-gradient-to-b from-[#1e2163] via-[#2b2e83] to-[#1a1c52]',
          'border-r border-white/10 shadow-[8px_0_32px_rgba(18,19,54,0.32)]',
          'lg:translate-x-0 lg:static lg:h-screen lg:shadow-none',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Decorative Ambient Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full bg-indigo-400/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-12 -left-20 w-48 h-48 rounded-full bg-purple-400/15 blur-3xl"
        />

        {/* Brand Header */}
        <div className="relative px-5 pt-5 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-white/25 to-white/5 ring-1 ring-white/25 shadow-lg flex items-center justify-center overflow-hidden flex-shrink-0">
              {appSettings.sidebarLogoUrl ? (
                <img
                  src={appSettings.sidebarLogoUrl}
                  alt="logo"
                  className="w-full h-full object-cover"
                />
              ) : (
                <PawPrintIcon className="w-5 h-5 text-white drop-shadow" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-[15px] tracking-tight text-white truncate">
                {appSettings.sidebarTitle || '보호소 관리'}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
                <p className="text-[11px] font-semibold tracking-[0.08em] text-indigo-200/85 truncate">
                  {appSettings.orgShortName || 'CARE ADOPT'}
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="메뉴 닫기"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white/85 hover:text-white flex items-center justify-center transition-colors flex-shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Quick Public Portal Shortcut */}
          <a
            href="/adopt"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3.5 w-full px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white/90 hover:text-white flex items-center justify-between transition-all group"
          >
            <span className="flex items-center gap-2">
              <Globe className="w-3.5 h-3.5 text-indigo-200" />
              <span>공개 입양 포털 보기</span>
            </span>
            <ExternalLink className="w-3.5 h-3.5 text-indigo-200/80 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </a>
        </div>

        {/* Grouped Navigation */}
        <nav className="relative flex-1 px-3 py-3.5 space-y-4 overflow-y-auto">
          {NAV_GROUPS.map((group) => {
            const visibleItems = navItems.filter(
              (item) => item.group === group.key && isItemVisible(item)
            );
            if (visibleItems.length === 0) return null;

            return (
              <div key={group.key} className="space-y-1">
                <p className="px-3 pb-1 text-[10px] font-bold tracking-[0.14em] text-indigo-200/60 uppercase">
                  {group.title}
                </p>
                {visibleItems.map((item) => {
                  const isActive =
                    pathname === item.href || pathname.startsWith(item.href + '/');
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className={cn(
                        'group relative flex items-center gap-3 px-2.5 py-2 rounded-xl transition-all duration-200 text-sm',
                        isActive
                          ? 'bg-white text-[#23266e] font-bold shadow-[0_8px_20px_-6px_rgba(0,0,0,0.38)]'
                          : 'text-white/80 font-medium hover:text-white hover:bg-white/10 hover:translate-x-0.5'
                      )}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-[#2d3082]"
                        />
                      )}
                      <span
                        className={cn(
                          'w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors',
                          isActive
                            ? 'bg-[#2d3082]/10 text-[#2d3082]'
                            : 'bg-white/10 text-indigo-100/90 group-hover:bg-white/15 group-hover:text-white'
                        )}
                      >
                        <item.icon className="w-4 h-4" />
                      </span>
                      <span className="truncate flex-1">{item.label}</span>
                      {isActive && (
                        <ChevronRight className="w-4 h-4 text-[#2d3082]/70 flex-shrink-0" />
                      )}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Frosted User Profile Card */}
        <div className="relative p-3 border-t border-white/10">
          <div className="rounded-2xl bg-white/10 border border-white/15 p-3 backdrop-blur-sm space-y-2.5">
            <Link
              href="/shelter/profile"
              onClick={() => setSidebarOpen(false)}
              className="flex items-center gap-2.5 group"
            >
              <div className="relative flex-shrink-0">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-300 to-purple-400 text-[#1e2163] flex items-center justify-center text-sm font-extrabold shadow-sm">
                  {user?.name?.[0] || '?'}
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#252873]" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-bold text-white truncate group-hover:text-indigo-100">
                    {user?.name}
                  </p>
                  {user?.role && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white/15 text-indigo-100 whitespace-nowrap flex-shrink-0">
                      {getRoleText(user.role)}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-indigo-200/75 truncate">{user?.email}</p>
              </div>
            </Link>

            {mobileApp?.showDownloadSection !== false && (mobileApp?.downloadUrl || mobileApp?.iosUrl) && (
              <a
                href={mobileApp.downloadUrl || mobileApp.iosUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-teal-100 hover:text-white bg-teal-500/20 hover:bg-teal-500/35 border border-teal-400/25 rounded-xl transition-all"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>모바일 앱 다운로드</span>
                {mobileApp.version && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/15 text-white">
                    v{mobileApp.version}
                  </span>
                )}
              </a>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white/85 hover:text-rose-100 bg-white/10 hover:bg-rose-500/30 border border-white/10 hover:border-rose-400/30 rounded-xl transition-all"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>로그아웃</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TopBar */}
        <header className="bg-white/95 backdrop-blur-sm border-b border-[#e8e6ee] px-3 sm:px-4 py-2.5 sm:py-3 flex items-center gap-3 sticky top-0 z-10 flex-shrink-0">
          <button
            type="button"
            aria-label="메뉴 열기"
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden w-10 h-10 rounded-xl bg-[#f3f2fa] hover:bg-[#e7e5f7] text-[#2d3082] flex items-center justify-center transition-colors flex-shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-0 flex items-center gap-2">
            {activeNavItem && (
              <span className="hidden sm:inline-flex w-7 h-7 rounded-lg bg-[#2d3082]/10 text-[#2d3082] items-center justify-center flex-shrink-0">
                <activeNavItem.icon className="w-4 h-4" />
              </span>
            )}
            <h2 className="text-sm sm:text-base font-bold text-gray-900 truncate">
              {activeNavItem?.label || '보호소 관리'}
            </h2>
          </div>
          <Link
            href="/shelter/profile"
            className="flex items-center gap-2 text-sm hover:opacity-80 transition-opacity flex-shrink-0"
          >
            <div className="w-8 h-8 bg-[#2d3082]/10 rounded-full flex items-center justify-center text-[#2d3082] font-bold text-xs">
              {user?.name?.[0] || '?'}
            </div>
            <span className="hidden sm:block text-gray-700 font-semibold">{user?.name}</span>
          </Link>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-auto p-3 sm:p-4 md:p-6">
          <div key={pathname} className="animate-page-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
