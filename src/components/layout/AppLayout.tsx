import { Outlet, useLocation } from 'react-router-dom';
import { Suspense } from 'react';
import { PageSkeleton } from '../ui/PageSkeleton';
import { RouteErrorBoundary } from '../ui/RouteErrorBoundary';
import { Sidebar } from './Sidebar';
import { MobileNav } from './MobileNav';

interface AppLayoutProps {
  onSignOut: () => void;
  userName: string;
}

export function AppLayout({ onSignOut, userName }: AppLayoutProps) {
  const location = useLocation();

  return (
    <div className="app-shell flex h-[100dvh] min-w-0 overflow-hidden">
      <Sidebar onSignOut={onSignOut} userName={userName} />
      <main className="min-h-0 min-w-0 flex-1 overflow-hidden md:py-4 md:pr-4">
        <div className="h-full min-h-0 min-w-0 max-w-full overflow-x-hidden overflow-y-auto overscroll-y-contain bg-white md:rounded-[24px] md:shadow-[0_1px_2px_rgba(16,24,40,0.04),0_18px_48px_rgba(16,24,40,0.08)] mobile-content-pad">
          <RouteErrorBoundary key={location.pathname}>
            <Suspense fallback={<PageSkeleton />}>
              <div className="page-enter min-w-0 max-w-full"><Outlet /></div>
            </Suspense>
          </RouteErrorBoundary>
        </div>
      </main>
      <MobileNav />
    </div>
  );
}
