import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { useLanguageStore } from '@/store/languageStore';
import type { UserRole } from '@/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import {
  LayoutDashboard,
  BookOpen,
  FileText,
  MessageSquare,
  Newspaper,
  Users,
  Mail,
  Landmark,
  DatabaseBackup,
  CalendarDays,
  ListTodo,
  GraduationCap,
  School,
  Settings,
  UserCircle,
  Menu,
  ChevronLeft,
  ChevronRight,
  Bell,
  Layers, Trophy, Library, Coins
} from 'lucide-react';

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  roles: UserRole[];
}

type Section = 'ops' | 'edu' | 'more';
/** Sidebar order: Dashboard, then Operations & Finance, then Education & Curriculum, then everything else. */
const SECTION_OF: Record<string, Section> = {
  '/admin/finance': 'ops', '/schools': 'ops', '/groups': 'ops', '/users': 'ops', '/admin/email': 'ops',
  '/schedule': 'edu', '/tasks': 'edu', '/admin/curriculum': 'edu', '/tracks': 'edu', '/assignments': 'edu',
  '/submissions': 'edu', '/achievements': 'edu', '/admin/points': 'edu',
};
const ORDER = [
  '/dashboard',
  '/admin/finance', '/schools', '/groups', '/users', '/admin/email',
  '/schedule', '/tasks', '/admin/curriculum', '/tracks', '/assignments', '/submissions', '/achievements', '/admin/points',
  '/news', '/chat', '/notifications', '/admin/backup', '/profile', '/settings',
];

export function Sidebar() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const { isRTL } = useLanguageStore();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const ALL: UserRole[] = ['student', 'teacher', 'school_admin', 'admin'];
  const navItems: NavItem[] = [
    {
      label: t('navigation.dashboard'),
      href: '/dashboard',
      icon: LayoutDashboard,
      roles: ALL
    },
    {
      label: t('navigation.schedule'),
      href: '/schedule',
      icon: CalendarDays,
      roles: ['teacher', 'student']
    },
    {
      label: t('navigation.tasks'),
      href: '/tasks',
      icon: ListTodo,
      roles: ['teacher', 'student']
    },
    {
      label: t('navigation.assignments'),
      href: '/assignments',
      icon: BookOpen,
      roles: ['student', 'teacher', 'school_admin', 'admin']
    },
    {
      label: t('navigation.submissions'),
      href: '/submissions',
      icon: FileText,
      roles: ['student', 'teacher', 'admin']
    },
    {
      label: t('navigation.tracks'),
      href: '/tracks',
      icon: Layers,
      roles: ALL
    },
    {
      label: t('navigation.achievements'),
      href: '/achievements',
      icon: Trophy,
      roles: ALL
    },
    {
      label: t('navigation.curriculum'),
      href: '/admin/curriculum',
      icon: Library,
      roles: ['admin']
    },
    {
      label: t('navigation.pointsAdmin'),
      href: '/admin/points',
      icon: Coins,
      roles: ['admin']
    },
    {
      label: t('navigation.chat'),
      href: '/chat',
      icon: MessageSquare,
      roles: ['student', 'teacher']
    },
    {
      label: t('navigation.news'),
      href: '/news',
      icon: Newspaper,
      roles: ALL
    },
    {
      label: t('navigation.users'),
      href: '/users',
      icon: Users,
      roles: ['admin']
    },
    {
      label: t('navigation.finance'),
      href: '/admin/finance',
      icon: Landmark,
      roles: ['admin']
    },
    {
      label: t('navigation.backup'),
      href: '/admin/backup',
      icon: DatabaseBackup,
      roles: ['admin']
    },
    {
      label: t('navigation.emailBuilder'),
      href: '/admin/email',
      icon: Mail,
      roles: ['admin']
    },
    {
      label: t('navigation.groups'),
      href: '/groups',
      icon: GraduationCap,
      roles: ['teacher', 'school_admin', 'admin']
    },
    {
      label: user?.role === 'school_admin' ? t('navigation.mySchool') : t('navigation.schools'),
      href: '/schools',
      icon: School,
      roles: ['admin', 'school_admin']
    },
    {
      label: t('navigation.notifications'),
      href: '/notifications',
      icon: Bell,
      roles: ALL
    },
    {
      label: t('navigation.profile'),
      href: '/profile',
      icon: UserCircle,
      roles: ALL
    },
    {
      label: t('navigation.settings'),
      href: '/settings',
      icon: Settings,
      roles: ALL
    }
  ];

  const filteredNavItems = navItems
    .filter(item => user?.role && item.roles.includes(user.role))
    .sort((a, b) => ORDER.indexOf(a.href) - ORDER.indexOf(b.href));
  const groups: { key: Section | 'top'; items: NavItem[] }[] = [
    { key: 'top' as const, items: filteredNavItems.filter(i => i.href === '/dashboard') },
    ...(['ops', 'edu', 'more'] as Section[]).map(key => ({
      key, items: filteredNavItems.filter(i => i.href !== '/dashboard' && (SECTION_OF[i.href] ?? 'more') === key),
    })),
  ].filter(g => g.items.length);

  // A render function, not a component: a component defined in here would be re-created on every
  // render, remounting the list and throwing away its scroll position each time you navigate.
  const renderContent = () => (
    <div className="flex flex-col h-full min-h-0">
      {/* Logo */}
      <div className="flex items-center justify-between h-16 px-4 border-b shrink-0">
        <div className={cn("flex items-center gap-3", isCollapsed && "justify-center")}>
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary/70">
            <span className="text-lg font-bold text-primary-foreground">C</span>
          </div>
          {!isCollapsed && (
            <div className="flex flex-col">
              <span className="text-lg font-bold leading-tight">{t('app.name')}</span>
              <span className="text-xs text-muted-foreground">{t('app.tagline')}</span>
            </div>
          )}
        </div>
        {!isCollapsed && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsCollapsed(true)}
            className="hidden lg:flex"
          >
            {isRTL ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </Button>
        )}
      </div>

      {/* Navigation: scrolls on its own when the list is taller than the screen */}
      <ScrollArea className="flex-1 min-h-0">
        <nav className="px-2 py-4" aria-label={t('navigation.main')}>
          {groups.map((g, gi) => (
            <div key={g.key} className={cn(gi > 0 && 'mt-4')}>
              {g.key !== 'top' && (isCollapsed
                ? <div className="mx-3 mb-2 border-t" aria-hidden />
                : <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">{t(`navigation.section.${g.key}`)}</p>)}
              <div className="space-y-1">
                {g.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = location.pathname === item.href || location.pathname.startsWith(`${item.href}/`);
                  return (
                    <NavLink
                      key={item.href}
                      to={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground",
                        isCollapsed && "justify-center px-2"
                      )}
                      title={isCollapsed ? item.label : undefined}
                    >
                      <Icon className={cn("w-5 h-5 flex-shrink-0", isActive && "text-primary-foreground")} />
                      {!isCollapsed && <span>{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </ScrollArea>

      {/* Collapse button at bottom */}
      {isCollapsed && (
        <div className="p-4 border-t shrink-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsCollapsed(false)}
            className="w-full"
          >
            {isRTL ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Mobile Sidebar */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetTrigger asChild className="lg:hidden">
          <Button variant="ghost" size="icon" className="lg:hidden">
            <Menu className="w-5 h-5" />
          </Button>
        </SheetTrigger>
        <SheetContent side={isRTL ? 'right' : 'left'} className="w-72 p-0">
          {renderContent()}
        </SheetContent>
      </Sheet>

      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col h-full min-h-0 border-e bg-card transition-all duration-300",
          isCollapsed ? "w-20" : "w-72"
        )}
      >
        {renderContent()}
      </aside>
    </>
  );
}
