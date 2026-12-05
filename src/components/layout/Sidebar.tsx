import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  FileWarning,
  LayoutDashboard,
  MessageSquareText,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useInvaria } from '../../context/VoxGuardContext';
import { BrandLogo } from '../ui/BrandLogo';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/live-monitoring', label: 'Live Monitoring', icon: Activity, end: false },
  { to: '/conversations', label: 'Conversations', icon: MessageSquareText, end: false },
  { to: '/incidents', label: 'Incidents', icon: FileWarning, end: false },
  { to: '/policies', label: 'Policy Center', icon: ShieldCheck, end: false },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
];

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const { incidents, backendHealth, realOpenIncidentsCount } = useInvaria();
  const openIncidentCount =
    realOpenIncidentsCount !== null
      ? realOpenIncidentsCount
      : incidents.filter(
          (inc) => inc.reviewStatus === 'Open' || inc.reviewStatus === 'Escalated',
        ).length;

  const navContent = (isMobile: boolean) => {
    const isCollapsed = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col bg-[#0C111C] border-r border-slate-800/90">
        <div
          className={`flex h-14 items-center border-b border-slate-800/80 px-4 ${
            isCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <BrandLogo collapsed={isCollapsed} />
          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav
          aria-label="Primary Navigation"
          className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4"
        >
          {!isCollapsed && (
            <div className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Platform
            </div>
          )}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const showCount = item.to === '/incidents' && openIncidentCount > 0;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={isMobile ? onCloseMobile : undefined}
                title={isCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `group flex items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-500/12 text-indigo-300 border border-indigo-500/25'
                      : 'text-slate-400 border border-transparent hover:bg-slate-800/60 hover:text-slate-200'
                  } ${isCollapsed ? 'justify-center px-2' : ''}`
                }
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </div>
                {!isCollapsed && showCount && (
                  <span className="ml-2 rounded bg-red-500/15 px-1.5 py-0.5 text-[11px] font-medium text-red-300 tabular-nums">
                    {openIncidentCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-3">
          {!isCollapsed && (
            <div className="mb-3 rounded-md border border-slate-800/90 bg-[#101624] px-3 py-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-300">Engine Mode</span>
                <span className="font-mono text-indigo-300">
                  {backendHealth ? backendHealth.engine_mode : 'deterministic'}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-slate-500">
                Trust every interaction.{' '}
                {backendHealth
                  ? `API v${backendHealth.version} · ${backendHealth.policy_version}`
                  : 'FastAPI + SQLite verification workspace.'}
              </p>
            </div>
          )}

          {!isMobile && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-800/80 bg-[#101624] px-2.5 py-1.5 text-[12px] font-medium text-slate-400 hover:bg-slate-800/70 hover:text-slate-200 transition-colors"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <>
                  <ChevronLeft className="h-4 w-4" />
                  <span>Collapse</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        <div className="sticky top-0 h-screen">{navContent(false)}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full w-64">{navContent(true)}</aside>
        </div>
      )}
    </>
  );
};
