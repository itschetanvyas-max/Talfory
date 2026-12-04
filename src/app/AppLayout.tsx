import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  FileBarChart,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Search,
  Settings,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import { cn } from '@/components/ui';
import { initials } from '@/lib/format';
import { ROLE_LABEL } from '@/lib/permissions';
import { useData } from './DataContext';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/talent', label: 'Talent Discovery', icon: Search },
  { to: '/companies', label: 'Company Intelligence', icon: Building2 },
  { to: '/forecasting', label: 'Mobility Forecasting', icon: TrendingUp },
  { to: '/lists', label: 'Talent Lists', icon: ListChecks },
  { to: '/matching', label: 'Role Matching', icon: Target, phase: 'Phase 4' },
  { to: '/reports', label: 'Reports', icon: FileBarChart, phase: 'Phase 4' },
];

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { session, signOut, provider } = useData();
  const navigate = useNavigate();
  return (
    <div className="flex h-full flex-col bg-nav text-nav-ink">
      <div className="flex h-14 items-center gap-2.5 border-b border-white/5 px-4">
        <div className="flex size-7 items-center justify-center rounded-md bg-white/10">
          <BarChart3 className="size-4 text-white" strokeWidth={2} />
        </div>
        <div className="leading-tight">
          <p className="text-[13px] font-semibold text-white">Predictive Talent</p>
          <p className="text-[11px] text-nav-ink/70">Intelligence</p>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon, end, phase }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] transition-colors',
                isActive ? 'bg-white/10 text-white' : 'hover:bg-white/5 hover:text-white',
              )
            }
          >
            <Icon className="size-4 shrink-0" strokeWidth={1.75} />
            <span className="flex-1 truncate">{label}</span>
            {phase && <span className="rounded bg-white/5 px-1 py-px text-[10px] text-nav-ink/60">{phase}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/5 p-2">
        <NavLink
          to="/settings"
          onClick={onNavigate}
          className={({ isActive }) => cn('flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px]', isActive ? 'bg-white/10 text-white' : 'hover:bg-white/5 hover:text-white')}
        >
          <Settings className="size-4" strokeWidth={1.75} /> Settings
        </NavLink>
        {session && (
          <div className="mt-2 flex items-center gap-2.5 rounded-md px-2.5 py-2">
            <div className="flex size-7 items-center justify-center rounded-full bg-white/10 text-[11px] font-semibold text-white">{initials(session.user.full_name ?? session.user.email)}</div>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[12px] text-white">{session.user.full_name ?? session.user.email}</p>
              <p className="truncate text-[11px] text-nav-ink/60">{ROLE_LABEL[session.role]} · {session.organisation.name}</p>
            </div>
            <button
              title="Sign out"
              aria-label="Sign out"
              onClick={async () => {
                await provider.recordAudit('auth.sign_out');
                await signOut();
                navigate('/login');
              }}
              className="rounded p-1 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function AppLayout() {
  const { provider } = useData();
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 lg:block">
        <Sidebar />
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64">
            <Sidebar onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        {provider.mode === 'demo' && (
          <div className="border-b border-warn/30 bg-warn-soft px-4 py-1.5 text-center text-[12px] text-warn-ink" role="note">
            <strong className="font-semibold">Synthetic demo data.</strong> All people, companies, events and predictions are fictional. Predictions are baseline rules estimates, not confirmed intentions.
          </div>
        )}
        <header className="flex h-12 items-center gap-3 border-b border-line bg-surface px-4 lg:hidden">
          <button onClick={() => setMobileOpen((v) => !v)} aria-label="Open navigation" className="rounded p-1 hover:bg-canvas">
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
          <span className="text-[13px] font-semibold">Predictive Talent Intelligence</span>
        </header>
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
