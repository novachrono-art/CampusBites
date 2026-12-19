import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Compass, Heart, Home, Search, Store, User } from 'lucide-react';
import { useAuth } from '../../features/auth/AuthContext.jsx';

const DESKTOP_NAV_ITEMS = [
  { to: '/', label: 'Discover', end: true },
  { to: '/explore', label: 'Explore' },
  { to: '/canteens', label: 'Canteens' },
  { to: '/saved', label: 'Saved' },
];

export function AppShell() {
  const { isAuthenticated, user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const hideGuestSignIn = pathname === '/login';

  const mobileTabs = [
    { to: '/', label: 'Discover', icon: Home, end: true },
    { to: '/explore', label: 'Explore', icon: Compass },
    { to: '/canteens', label: 'Canteens', icon: Store },
    { to: '/saved', label: 'Saved', icon: Heart },
    {
      to: isAuthenticated ? '/account' : '/login',
      label: isAuthenticated ? 'Account' : 'Sign in',
      icon: User,
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      {/* Desktop & Mobile single-row top bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-canvas">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 md:h-16 md:px-6">
          {/* Zone 1: Brand wordmark */}
          <NavLink
            to="/"
            className="shrink-0 whitespace-nowrap font-display text-xl font-bold tracking-tight text-primary md:text-2xl"
          >
            CampusBites
          </NavLink>

          {/* Zone 2: Desktop text navigation links */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
            {DESKTOP_NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `shrink-0 whitespace-nowrap text-sm font-medium transition-colors duration-150 ${
                    isActive
                      ? 'text-primary underline decoration-primary decoration-2 underline-offset-8'
                      : 'text-ink-muted hover:text-ink'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: Single primary action (desktop) / quick search trigger (mobile) */}
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={() => navigate('/explore')}
              aria-label="Search dishes and canteens"
              className="flex h-10 w-10 items-center justify-center rounded-md text-ink transition-colors hover:bg-surface-subtle md:hidden"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="hidden md:flex md:items-center">
              {isAuthenticated ? (
                <NavLink
                  to="/account"
                  className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-md border border-border-strong bg-surface px-3.5 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle"
                >
                  <User className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>{user?.name?.split(' ')[0] || 'Account'}</span>
                </NavLink>
              ) : !hideGuestSignIn ? (
                <NavLink
                  to="/login"
                  className="inline-flex min-h-[38px] items-center whitespace-nowrap rounded-md bg-primary px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
                >
                  Sign in
                </NavLink>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-24 pt-6 md:px-6 md:pb-14 md:pt-10"
      >
        <Outlet />
      </main>

      <footer className="hidden border-t border-border bg-canvas md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-6 text-xs text-ink-muted">
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-semibold text-primary">CampusBites</span>
            <span aria-hidden="true">·</span>
            <span>University canteen menus and student ratings</span>
          </div>
          <nav aria-label="Footer navigation" className="flex items-center gap-5">
            <NavLink to="/explore" className="hover:text-ink">
              Explore menus
            </NavLink>
            <NavLink to="/canteens" className="hover:text-ink">
              Canteens
            </NavLink>
            <NavLink to="/saved" className="hover:text-ink">
              Saved
            </NavLink>
          </nav>
        </div>
      </footer>

      {/* Mobile bottom tab bar — 56px top + 64px bottom = 120px (<15% of 844px mobile viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-surface md:hidden"
      >
        <div className="grid h-16 grid-cols-5">
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                    isActive ? 'text-primary' : 'text-ink-muted hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`h-5 w-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`}
                      aria-hidden="true"
                    />
                    <span className="whitespace-nowrap">{tab.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
