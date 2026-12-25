import { Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import { Handoff, PageSkeleton } from '@/components/ui/handoff';
import { useFirstLoad } from '@/lib/cloud/useFirstLoad';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { useThemeStore } from '@/store/themeStore';
import { useLanguageStore } from '@/store/languageStore';
import { Outlet, useLocation } from 'react-router-dom';

export function MainLayout() {
  const location = useLocation();
  const { resolvedTheme } = useThemeStore();
  const { isRTL } = useLanguageStore();

  useEffect(() => {
    // Apply theme on mount
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(resolvedTheme);
  }, [resolvedTheme]);

  const firstLoad = useFirstLoad();
  return (
    <div className={`min-h-screen bg-background ${isRTL ? 'rtl' : 'ltr'}`} dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          <Header />
          <main className="flex-1 overflow-auto p-4 md:p-6">
            {/* Re-keyed per page so each page fades in once; nothing animates while you work in it. */}
            <div key={location.pathname} className="mx-auto max-w-7xl page-enter">
              <Handoff ready={!firstLoad} skeleton={<PageSkeleton />}>
                <Suspense fallback={<LoadingPage />}>
                  <Arrive><Outlet /></Arrive>
                </Suspense>
              </Handoff>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}

// A page whose code is still downloading shows a skeleton; when it arrives it fades up in its place.
// The check runs when the page is put on screen (layout effect), after the skeleton has been shown.
let skeletonShownAt = 0;
function LoadingPage() {
  useEffect(() => { skeletonShownAt = Date.now(); }, []);
  return <PageSkeleton />;
}
function Arrive({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (skeletonShownAt && Date.now() - skeletonShownAt < 10_000) ref.current?.classList.add('cm-handoff-in');
    skeletonShownAt = 0;
  }, []);
  return <div ref={ref}>{children}</div>;
}
