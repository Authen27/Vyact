import { type ReactNode, useEffect, useRef, useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, Home, CreditCard, FileText,
  ScrollText, Settings, Sun, Moon, Search, ChevronDown, LogOut,
  HelpCircle, Brain, Menu, X, Activity,
} from 'lucide-react';
import { useAdminStore } from '../store';
import { signOut } from '../lib/auth';
import { canAccessPage, homePath } from '../lib/permissions';
import Brand from './Brand';
import type { AdminRole } from '../types';

const NAV = [
  { to: '/',              page: 'dashboard',     label: 'Dashboard',     icon: LayoutDashboard },
  { to: '/users',         page: 'users',         label: 'Users',         icon: Users },
  { to: '/households',    page: 'households',    label: 'Households',    icon: Home },
  { to: '/subscriptions', page: 'subscriptions', label: 'Subscriptions', icon: CreditCard },
  { to: '/content',       page: 'content',       label: 'Content',       icon: FileText },
  { to: '/audit',         page: 'audit',         label: 'Audit Log',     icon: ScrollText },
  { to: '/health',        page: 'health',        label: 'Health',        icon: Activity },
  { to: '/intelligence',  page: 'intelligence',  label: 'AI Intelligence', icon: Brain },
  { to: '/settings',      page: 'settings',      label: 'Settings',      icon: Settings },
  { to: '/help',          page: 'help',          label: 'Help & Manual', icon: HelpCircle },
];

/** The pages whose list the top box searches, and what it finds there. Elsewhere it did nothing, so it is not shown. */
const SEARCH_HINT: Record<string, string> = {
  users: 'Search people by name or email…',
  households: 'Search households by name…',
  content: 'Search lessons by title, topic or author…',
  audit: 'Search the log…',
};

export default function Layout({ children }: { children: ReactNode }) {
  const role        = useAdminStore(s => s.role);
  const serverRole  = useAdminStore(s => s.serverRole);
  const session     = useAdminStore(s => s.session);
  const setRole     = useAdminStore(s => s.setRole);
  const dark        = useAdminStore(s => s.darkMode);
  const toggleDark  = useAdminStore(s => s.toggleDark);
  const query       = useAdminStore(s => s.query);
  const setQuery    = useAdminStore(s => s.setQuery);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const canSwitchRole = serverRole === 'super';
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const roleMenu = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);

  // The page scrolls inside the shell (v1.7.1), so a new page starts at its top.
  useEffect(() => { page.current?.scrollTo(0, 0); }, [pathname]);
  // Each page's search is its own: words typed for one list must not hide rows in the next.
  useEffect(() => { setQuery(''); }, [pathname, setQuery]);
  const searchHint = SEARCH_HINT[NAV.find(n => n.to === pathname)?.page ?? ''];

  // The role menu closes on Escape or a press anywhere else.
  useEffect(() => {
    if (!roleMenuOpen) return;
    const onPress = (e: PointerEvent) => { if (!roleMenu.current?.contains(e.target as Node)) setRoleMenuOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setRoleMenuOpen(false); };
    document.addEventListener('pointerdown', onPress);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPress); document.removeEventListener('keydown', onKey); };
  }, [roleMenuOpen]);

  /** Preview another tier. If it cannot open this page, go to its first page instead of a 403. */
  function previewRole(next: AdminRole) {
    setRole(next);
    setRoleMenuOpen(false);
    const here = NAV.find(n => n.to === pathname);
    if (here && !canAccessPage(next, here.page)) navigate(homePath(next));
  }

  const navLinks = (onNavigate?: () => void) =>
    NAV.filter(n => canAccessPage(role, n.page)).map(n => (
      <NavLink
        key={n.to}
        to={n.to}
        end={n.to === '/'}
        onClick={onNavigate}
        className={({ isActive }) =>
          `flex items-center gap-3 px-5 py-2.5 text-[0.86rem] font-medium border-l-2 transition ${
            isActive
              ? 'text-accent-text bg-accent/10 border-l-accent'
              : 'text-ink-mid border-l-transparent hover:text-ink hover:bg-sunken'
          }`
        }
      >
        <n.icon size={16} />
        {n.label}
      </NavLink>
    ));

  return (
    // Exactly the window's height: only the page scrolls, so the menu and the buttons under it never move.
    <div className="h-dvh flex overflow-hidden">
      {/* Sidebar */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-surface border-r border-line">
        <div className="px-5 py-5 border-b border-line">
          <Link to="/" aria-label="Vyact Admin, home">
            <Brand sub={`Admin · v${__APP_VERSION__}`} />
          </Link>
        </div>

        <nav className="flex-1 min-h-0 py-3 overflow-y-auto">
          {navLinks()}
        </nav>

        <div className="px-3 py-3 border-t border-line space-y-2">
          <div className="relative" ref={roleMenu}>
            <button
              onClick={() => canSwitchRole && setRoleMenuOpen(o => !o)}
              disabled={!canSwitchRole}
              aria-expanded={canSwitchRole ? roleMenuOpen : undefined}
              className={`w-full flex items-center justify-between px-3 py-2 bg-elev border border-line rounded-md transition ${
                canSwitchRole ? 'hover:bg-sunken cursor-pointer' : 'cursor-not-allowed opacity-80'
              }`}
            >
              <div className="text-left">
                <div className="font-mono text-[0.54rem] tracking-[0.16em] uppercase text-ink-dim">
                  {canSwitchRole ? 'Previewing as' : 'Acting as'}
                </div>
                <div className="text-[0.84rem] font-semibold text-ink capitalize">{role} Admin</div>
              </div>
              {canSwitchRole && <ChevronDown size={14} className="text-ink-dim" />}
            </button>
            {roleMenuOpen && canSwitchRole && (
              <div className="absolute bottom-full mb-1 inset-x-0 bg-surface border border-line2 rounded-md shadow-2 py-1 z-30">
                {(['super','roles','content'] as AdminRole[]).map(r => (
                  <button
                    key={r}
                    onClick={() => previewRole(r)}
                    className={`w-full text-left px-3 py-2 text-[0.84rem] capitalize hover:bg-sunken ${role === r ? 'text-accent-text font-semibold' : 'text-ink'}`}
                  >
                    {r} Admin
                  </button>
                ))}
              </div>
            )}
          </div>
          {session?.user?.email && (
            <div className="px-3 py-1 text-center font-mono text-[0.58rem] tracking-wider text-ink-dim truncate">
              {session.user.email}
            </div>
          )}
          <button onClick={toggleDark} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-line rounded-md text-ink-mid hover:bg-sunken transition font-mono text-[0.62rem] tracking-wider uppercase">
            {dark ? <Sun size={12} /> : <Moon size={12} />} {dark ? 'Light' : 'Dark'} mode
          </button>
          <button onClick={() => signOut()}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-line rounded-md text-ink-dim hover:border-danger hover:text-danger transition font-mono text-[0.62rem] tracking-wider uppercase">
            <LogOut size={12} /> Sign out
          </button>
        </div>
      </aside>

      {/* Mobile nav drawer (below lg) */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileNavOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-64 bg-surface border-r border-line flex flex-col shadow-2">
            <div className="px-5 py-4 border-b border-line flex items-center justify-between">
              <Brand sub={`Admin · v${__APP_VERSION__}`} />
              <button onClick={() => setMobileNavOpen(false)} aria-label="Close menu" className="text-ink-mid hover:text-ink">
                <X size={18} />
              </button>
            </div>
            <nav className="flex-1 py-3 overflow-y-auto">
              {navLinks(() => setMobileNavOpen(false))}
            </nav>
            <div className="px-3 py-3 border-t border-line space-y-2">
              <button onClick={toggleDark} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-line rounded-md text-ink-mid hover:bg-sunken transition font-mono text-[0.62rem] tracking-wider uppercase">
                {dark ? <Sun size={12} /> : <Moon size={12} />} {dark ? 'Light' : 'Dark'} mode
              </button>
              <button onClick={() => signOut()}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-line rounded-md text-ink-dim hover:border-danger hover:text-danger transition font-mono text-[0.62rem] tracking-wider uppercase">
                <LogOut size={12} /> Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="h-14 bg-surface border-b border-line flex items-center justify-between gap-3 px-4 sm:px-5 shrink-0">
          <button
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open menu"
            className="lg:hidden shrink-0 text-ink-mid hover:text-ink p-1 -ml-1"
          >
            <Menu size={20} />
          </button>
          {searchHint ? (
            <div className="relative flex-1 max-w-md">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-dim" />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={searchHint}
                aria-label={searchHint.replace('…', '')}
                className="w-full bg-elev border border-line rounded-md pl-8 pr-3 py-1.5 outline-hidden focus:border-accent text-[0.84rem]"
              />
            </div>
          ) : <div className="flex-1" />}
          <div className="hidden sm:block font-mono text-[0.6rem] tracking-[0.14em] uppercase text-ink-dim">
            {/* Audit 7.4 — environment identity comes from build config, never
                a hardcoded label. VITE_ADMIN_ENV is set per deploy target. */}
            {import.meta.env.VITE_ADMIN_ENV ?? 'production'} · admin
          </div>
        </header>

        <div ref={page} className="flex-1 min-h-0 overflow-y-auto">
          <div className="px-5 lg:px-8 py-6 max-w-[1400px]">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
