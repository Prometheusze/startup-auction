import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { USER_ASSETS } from '../../types/quiz';

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/participant', label: 'Quiz', end: false },
  { to: '/leaderboard', label: 'Leaderboard', end: false },
  { to: '/rulebook', label: 'Admin Rulebook', end: false },
];

export function TopNav() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#272730] bg-[#09090B]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand logo + wordmark */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 font-display text-base sm:text-xl font-bold tracking-tight text-[#F5F3EF] transition-colors hover:text-[#D4AF37] whitespace-nowrap shrink-0"
        >
          <img
            src={USER_ASSETS.iedcLogo}
            alt="IEDC Innovation & Entrepreneurship Development Center logo"
            className="h-10 w-auto sm:h-11 object-contain brightness-110 shrink-0"
          />
          <span>Startup Auction | E-Summit 2026</span>
        </Link>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[#D4AF37] after:absolute after:inset-x-0 after:-bottom-[21px] after:h-[2px] after:bg-[#D4AF37]'
                    : 'text-[#A1A1AA] hover:text-[#F5F3EF]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/admin"
            onClick={() => setMobileOpen(false)}
            className="hidden sm:inline-flex items-center justify-center rounded-md border border-[#D4AF37]/50 bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E5C158] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37] whitespace-nowrap shrink-0"
          >
            Admin Console
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#272730] text-[#F5F3EF] transition-colors hover:border-[#D4AF37]/50 hover:text-[#D4AF37] md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="border-t border-[#272730] bg-[#121216] px-4 py-4 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#D4AF37]/10 text-[#D4AF37]'
                      : 'text-[#D4D4D8] hover:bg-[#1A1A21] hover:text-[#F5F3EF]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="mt-3 border-t border-[#272730] pt-3">
              <Link
                to="/admin"
                onClick={() => setMobileOpen(false)}
                className="flex w-full items-center justify-center rounded-md bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#09090B] transition-colors hover:bg-[#E5C158]"
              >
                Admin Console
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
