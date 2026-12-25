import React, { useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  CalendarClock,
  Users,
  ClipboardCheck,
  Award,
  Wallet,
  BarChart3,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Building2,
  ShieldCheck,
} from 'lucide-react';
import { useAcademyStore } from '@/store/useAcademyStore';
import { Logo } from '@/components/ui/Logo';
import { can, ROLE_LIST, ROLE_META_MAP } from '@/lib/permissions';
import { cn, formatDateTime } from '@/lib/utils';
import type { ModuleKey } from '@/types/models';

interface NavItem {
  to: string;
  label: string;
  module: ModuleKey;
  icon: React.ComponentType<{ className?: string }>;
  group: 'Core' | 'Operations' | 'Insights';
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', module: 'dashboard', icon: LayoutDashboard, group: 'Core' },
  { to: '/courses', label: 'Courses & Curriculum', module: 'courses', icon: BookOpen, group: 'Core' },
  { to: '/batches', label: 'Batches & Sessions', module: 'batches', icon: CalendarClock, group: 'Core' },
  { to: '/students', label: 'Students & Enrolment', module: 'students', icon: Users, group: 'Operations' },
  { to: '/attendance', label: 'Attendance & Progress', module: 'attendance', icon: ClipboardCheck, group: 'Operations' },
  { to: '/assessments', label: 'Assessment & Certificates', module: 'assessments', icon: Award, group: 'Operations' },
  { to: '/fees', label: 'Fees & Instructor Accounts', module: 'fees', icon: Wallet, group: 'Operations' },
  { to: '/reports', label: 'Reports & Analytics', module: 'reports', icon: BarChart3, group: 'Insights' },
  { to: '/settings', label: 'Settings', module: 'settings', icon: Settings, group: 'Insights' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    settings,
    branches,
    courses,
    batches,
    students,
    assessments,
    feeReceipts,
    notifications,
    setActiveRole,
    setActiveBranch,
    toggleTheme,
    setSidebarCollapsed,
    markNotificationRead,
    markAllNotificationsRead,
  } = useAcademyStore();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const role = settings.activeRole;
  const roleMeta = ROLE_META_MAP[role];
  const collapsed = settings.sidebarCollapsed;
  const unreadCount = notifications.filter((n) => !n.read).length;

  const visibleNav = NAV_ITEMS.filter((item) => can(role, item.module, 'view'));

  const currentTitle = useMemo(() => {
    const match = NAV_ITEMS.find((n) =>
      n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to),
    );
    return match?.label ?? 'Dashboard';
  }, [location.pathname]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ label: string; sub: string; path: string; type: string }> = [];
    courses
      .filter((c) => !c.archived && (c.name.toLowerCase().includes(q) || c.refId.toLowerCase().includes(q)))
      .slice(0, 3)
      .forEach((c) => results.push({ label: c.name, sub: `${c.refId} · ${c.version}`, path: '/courses', type: 'Course' }));
    batches
      .filter((b) => !b.archived && (b.name.toLowerCase().includes(q) || b.refId.toLowerCase().includes(q)))
      .slice(0, 3)
      .forEach((b) => results.push({ label: b.name, sub: `${b.refId} · ${b.status}`, path: '/batches', type: 'Batch' }));
    students
      .filter(
        (s) =>
          !s.archived &&
          (s.fullName.toLowerCase().includes(q) ||
            s.studentAlias.toLowerCase().includes(q) ||
            s.refId.toLowerCase().includes(q)),
      )
      .slice(0, 4)
      .forEach((s) => results.push({ label: s.fullName, sub: `${s.refId} · ${s.city}`, path: '/students', type: 'Student' }));
    assessments
      .filter(
        (a) =>
          !a.archived &&
          (a.refId.toLowerCase().includes(q) || (a.certificateId ?? '').toLowerCase().includes(q)),
      )
      .slice(0, 2)
      .forEach((a) =>
        results.push({ label: a.certificateId ?? a.refId, sub: a.testName, path: '/assessments', type: 'Assessment' }),
      );
    feeReceipts
      .filter((r) => !r.archived && r.refId.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((r) => results.push({ label: r.refId, sub: `Status: ${r.status}`, path: '/fees', type: 'Receipt' }));
    return results.slice(0, 10);
  }, [searchQuery, courses, batches, students, assessments, feeReceipts]);

  const groups: Array<'Core' | 'Operations' | 'Insights'> = ['Core', 'Operations', 'Insights'];

  const sidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="flex items-center justify-between px-4 h-16 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Logo compact={collapsed && !isMobile} />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="text-sm font-extrabold tracking-tight text-brand-700 dark:text-brand-300 truncate">
                {settings.profile.instituteName}
              </div>
              <div className="text-[10px] font-medium text-teal-600 dark:text-teal-400 truncate">
                Cohort & Training OS
              </div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!collapsed)}
            className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
        {groups.map((group) => {
          const items = visibleNav.filter((i) => i.group === group);
          if (!items.length) return null;
          return (
            <div key={group}>
              {(!collapsed || isMobile) && (
                <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setMobileOpen(false)}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                          isActive
                            ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white',
                          collapsed && !isMobile && 'justify-center px-2',
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
        {(!collapsed || isMobile) ? (
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
              Local Browser Demo
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
              Fictional data only. Powered by{' '}
              <a
                href="https://www.legendaryone.in"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Legendary One
              </a>
            </p>
          </div>
        ) : (
          <div className="flex justify-center" title="Powered by Legendary One (Demo Mode)">
            <ShieldCheck className="h-4 w-4 text-teal-600" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'no-print hidden lg:block shrink-0 transition-[width] duration-200 sticky top-0 h-screen',
          collapsed ? 'w-[68px]' : 'w-[252px]',
        )}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-[264px] max-w-[85vw] h-full z-10">{sidebarContent(true)}</div>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="no-print sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="lg:hidden rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Breadcrumb */}
          <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <span className="font-semibold text-brand-700 dark:text-brand-300">LEO SkillAcademy</span>
            <span>/</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">{currentTitle}</span>
          </div>

          {/* Global search */}
          <div className="relative flex-1 max-w-md ml-auto lg:ml-6">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search courses, batches, students, certificates..."
              aria-label="Global search"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            {searchFocused && searchQuery.trim() && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-elevated overflow-hidden z-40">
                {searchResults.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-slate-500">No matching records found.</div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                    {searchResults.map((res, idx) => (
                      <li key={`${res.type}-${idx}`}>
                        <button
                          type="button"
                          onMouseDown={() => {
                            navigate(res.path);
                            setSearchQuery('');
                          }}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-brand-50/70 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {res.label}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">{res.sub}</div>
                          </div>
                          <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {res.type}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Right controls */}
          <div className="flex items-center gap-2 ml-auto">
            {/* Branch selector */}
            <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 bg-white dark:bg-slate-800">
              <Building2 className="h-3.5 w-3.5 text-teal-600" />
              <select
                value={settings.activeBranchId}
                onChange={(e) => setActiveBranch(e.target.value)}
                aria-label="Active branch filter"
                className="text-xs font-medium bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.city} ({b.code})
                  </option>
                ))}
              </select>
            </div>

            {/* Role switcher */}
            <div className="flex items-center gap-1.5 rounded-lg border border-brand-200 dark:border-brand-800 px-2 py-1 bg-brand-50/70 dark:bg-brand-900/30">
              <select
                value={role}
                onChange={(e) => setActiveRole(e.target.value as typeof role)}
                aria-label="Simulated demo role switcher"
                title="Frontend-only demo role switcher"
                className="text-xs font-semibold bg-transparent text-brand-800 dark:text-brand-200 focus:outline-none cursor-pointer"
              >
                {ROLE_LIST.map((r) => (
                  <option key={r.key} value={r.key} className="text-slate-900 bg-white">
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="relative rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 h-4 min-w-[16px] px-1 rounded-full bg-rose-600 text-[10px] font-bold text-white flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-elevated z-40 overflow-hidden">
                    <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800">
                      <span className="text-xs font-bold">Notifications</span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-[11px] font-semibold text-brand-600 hover:underline"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            markNotificationRead(n.id);
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          className={cn(
                            'w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/70',
                            !n.read && 'bg-brand-50/40 dark:bg-brand-950/30',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {n.title}
                            </span>
                            {!n.read && <span className="h-2 w-2 rounded-full bg-brand-600 shrink-0" />}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {n.message}
                          </p>
                          <div className="text-[10px] text-slate-400 mt-1">{formatDateTime(n.timestamp)}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* User avatar */}
            <div
              className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-700"
              title={`${roleMeta.actorName} (${roleMeta.label}) — Simulated Demo Session`}
            >
              <div className="h-8 w-8 rounded-full bg-gradient-to-br from-brand-600 to-teal-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {roleMeta.actorName
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')}
              </div>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">{children}</main>

        {/* Footer */}
        <footer className="no-print border-t border-slate-200 dark:border-slate-800 px-4 lg:px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div>
            <span className="font-semibold text-slate-700 dark:text-slate-300">LEO SkillAcademy</span> · Demo Mode (Frontend-only, LocalStorage persistence, fictional data)
          </div>
          <div>
            Powered by{' '}
            <a
              href="https://www.legendaryone.in"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              Legendary One
            </a>{' '}
            · Where Innovation Meets Excellence
          </div>
        </footer>
      </div>
    </div>
  );
}
