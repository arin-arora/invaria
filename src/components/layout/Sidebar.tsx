import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FolderSearch,
  LayoutDashboard,
  Scale,
  Settings,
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
  { to: '/audits', label: 'Conversation Audits', icon: ClipboardCheck, end: false },
  { to: '/investigations', label: 'Investigations', icon: FolderSearch, end: false },
  { to: '/incidents', label: 'Incidents', icon: AlertTriangle, end: false },
  { to: '/policies', label: 'Policy Management', icon: Scale, end: false },
  { to: '/analytics', label: 'Reports & Analytics', icon: BarChart3, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
];

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const { backendConnected, incidents, policies } = useInvaria();

  const unresolvedCount = incidents.filter(
    (inc) => inc.reviewStatus !== 'Resolved',
  ).length;
  const activePoliciesCount = policies.filter((p) => p.enabled).length;

  const navContent = (isMobile: boolean) => {
    const isCollapsed = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col border-r border-slate-200 bg-white">
        <div
          className={`flex h-15 items-center border-b border-slate-200 px-4 ${
            isCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <BrandLogo collapsed={isCollapsed} />
          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav
          aria-label="Compliance Navigation"
          className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4"
        >
          {!isCollapsed && (
            <div className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Compliance Operations
            </div>
          )}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const showCount = item.to === '/incidents' && unresolvedCount > 0;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={isMobile ? onCloseMobile : undefined}
                title={isCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'border border-blue-200 bg-blue-50 text-[#0F2942]'
                      : 'border border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  } ${isCollapsed ? 'justify-center px-2' : ''}`
                }
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </div>
                {!isCollapsed && showCount && (
                  <span className="ml-2 rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold text-red-700 tabular-nums">
                    {unresolvedCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3">
          {!isCollapsed && (
            <div className="mb-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
              <div className="flex items-center gap-2 text-[12px] font-medium text-slate-800">
                <span
                  className={`h-2 w-2 rounded-full ${
                    backendConnected ? 'bg-emerald-600' : 'bg-red-600'
                  }`}
                />
                <span>
                  {backendConnected ? 'Audit Service Online' : 'Service Offline'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {backendConnected
                  ? `${activePoliciesCount} of ${policies.length} policies active`
                  : 'Connect backend to load audits'}
              </p>
            </div>
          )}

          {!isMobile && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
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
      <aside
        className={`hidden shrink-0 transition-[width] duration-200 lg:block ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        <div className="sticky top-0 h-screen">{navContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-200/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full w-64 shadow-xl">
            {navContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
