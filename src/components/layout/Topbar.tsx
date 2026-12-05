import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  ChevronDown,
  Menu,
  Search,
  Settings,
  Shield,
  User,
} from 'lucide-react';
import { useInvaria } from '../../context/VoxGuardContext';

interface TopbarProps {
  onOpenMobileMenu: () => void;
}

const ROUTE_META: Record<string, { title: string; subtitle: string }> = {
  '/': {
    title: 'Overview',
    subtitle: 'Persisted evaluation metrics, safety findings & backend health',
  },
  '/live-monitoring': {
    title: 'Live Monitoring',
    subtitle: 'Simulated incoming voice-agent session stream & risk triage',
  },
  '/conversations': {
    title: 'Conversation Explorer',
    subtitle: 'Transcript inspection, invariant verification & segment evidence',
  },
  '/incidents': {
    title: 'Incident Management',
    subtitle: 'Policy breach investigation, triage actions & audit trail',
  },
  '/policies': {
    title: 'Policy Center',
    subtitle: 'Demo safety guardrails, deterministic invariants & semantic rules',
  },
  '/analytics': {
    title: 'Analytics & Reports',
    subtitle: 'Violation trends, agent breakdown & compliance export',
  },
  '/settings': {
    title: 'Settings',
    subtitle: 'Workspace preferences, thresholds & FastAPI integration readiness',
  },
};

interface SearchResult {
  id: string;
  label: string;
  sublabel: string;
  kind: 'Call' | 'Incident' | 'Policy';
  to: string;
}

export const Topbar: React.FC<TopbarProps> = ({ onOpenMobileMenu }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    conversations,
    incidents,
    policies,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    backendHealth,
    backendHealthError,
    backendChecking,
  } = useInvaria();

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const routeInfo = ROUTE_META[location.pathname] ?? ROUTE_META['/'];
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchFocused(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const searchResults = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const results: SearchResult[] = [];

    for (const c of conversations) {
      if (
        c.callId.toLowerCase().includes(q) ||
        c.agentId.toLowerCase().includes(q) ||
        c.agentName.toLowerCase().includes(q) ||
        c.workflow.toLowerCase().includes(q)
      ) {
        results.push({
          id: `call-${c.callId}`,
          label: `${c.callId} · ${c.agentName}`,
          sublabel: `${c.workflow} (${c.complianceStatus})`,
          kind: 'Call',
          to: `/conversations?callId=${encodeURIComponent(c.callId)}`,
        });
      }
    }

    for (const inc of incidents) {
      if (
        inc.incidentId.toLowerCase().includes(q) ||
        inc.callId.toLowerCase().includes(q) ||
        inc.policyName.toLowerCase().includes(q) ||
        inc.violationCategory.toLowerCase().includes(q)
      ) {
        results.push({
          id: `inc-${inc.incidentId}`,
          label: `${inc.incidentId} · ${inc.violationCategory}`,
          sublabel: `${inc.callId} · ${inc.severity.toUpperCase()} (${inc.reviewStatus})`,
          kind: 'Incident',
          to: `/incidents?selected=${encodeURIComponent(inc.incidentId)}`,
        });
      }
    }

    for (const pol of policies) {
      if (
        pol.code.toLowerCase().includes(q) ||
        pol.name.toLowerCase().includes(q) ||
        pol.category.toLowerCase().includes(q)
      ) {
        results.push({
          id: `pol-${pol.id}`,
          label: `${pol.code} · ${pol.name}`,
          sublabel: `${pol.category} · ${pol.enabled ? 'Enabled' : 'Disabled'}`,
          kind: 'Policy',
          to: `/policies?selected=${encodeURIComponent(pol.id)}`,
        });
      }
    }

    return results.slice(0, 8);
  }, [query, conversations, incidents, policies]);

  const handleSelectSearch = (to: string) => {
    setQuery('');
    setSearchFocused(false);
    navigate(to);
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-800/90 bg-[#0A0F1A]/95 px-4 backdrop-blur-sm lg:px-6">
      {/* Left: Mobile menu button + Page title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-md border border-slate-800 bg-[#101624] p-1.5 text-slate-300 hover:bg-slate-800 lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-[15px] font-semibold tracking-tight text-slate-100">
            {routeInfo.title}
          </h1>
          <p className="hidden truncate text-[11px] text-slate-400 sm:block">
            {routeInfo.subtitle}
          </p>
        </div>
      </div>

      {/* Right: Global search, System status, Notifications, Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3">
        {/* Global Search */}
        <div ref={searchRef} className="relative hidden md:block w-64 lg:w-80">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchFocused(true);
            }}
            placeholder="Search calls, incidents, policies..."
            aria-label="Global search"
            className="h-8 w-full rounded-md border border-slate-800 bg-[#101624] pl-8 pr-12 text-[12px] text-slate-200 placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none"
          />
          <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-slate-700/80 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            ⌘K
          </kbd>

          {searchFocused && query.trim().length > 0 && (
            <div className="absolute left-0 right-0 top-10 z-50 overflow-hidden rounded-lg border border-slate-700/80 bg-[#101624] shadow-xl">
              {searchResults.length === 0 ? (
                <div className="px-3 py-4 text-center text-[12px] text-slate-400">
                  No matches for &ldquo;{query}&rdquo;
                </div>
              ) : (
                <ul className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto">
                  {searchResults.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectSearch(item.to)}
                        className="flex w-full items-start justify-between gap-2 px-3 py-2.5 text-left hover:bg-slate-800/60 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[12px] font-medium text-slate-200">
                            {item.label}
                          </div>
                          <div className="truncate text-[11px] text-slate-400">
                            {item.sublabel}
                          </div>
                        </div>
                        <span className="shrink-0 rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                          {item.kind}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* System Status Indicator */}
        <div
          className="hidden xl:flex items-center gap-2 rounded-md border border-slate-800 bg-[#101624] px-2.5 py-1 text-[11px]"
          title={
            backendHealth
              ? `${backendHealth.service} (${backendHealth.environment}) · Policy ${backendHealth.policy_version}`
              : backendHealthError ?? 'Checking FastAPI backend connectivity'
          }
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              backendChecking
                ? 'bg-indigo-400 animate-pulse'
                : backendHealth
                  ? 'bg-emerald-400'
                  : 'bg-red-400'
            }`}
          />
          <span className="font-medium text-slate-300">
            {backendChecking
              ? 'Checking API...'
              : backendHealth
                ? 'Backend Connected'
                : 'Backend Offline'}
          </span>
        </div>

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((o) => !o);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            className="relative flex h-8 w-8 items-center justify-center rounded-md border border-slate-800 bg-[#101624] text-slate-300 hover:bg-slate-800 hover:text-slate-100 transition-colors"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-500 px-1 text-[10px] font-semibold text-white tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-10 z-50 w-80 sm:w-96 rounded-lg border border-slate-700/80 bg-[#101624] shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
                <span className="text-[12px] font-semibold text-slate-100">
                  Safety Alerts ({unreadCount} unread)
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-400 hover:text-indigo-300"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                )}
              </div>
              <ul className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto">
                {notifications.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        markNotificationRead(n.id);
                        setNotifOpen(false);
                        navigate(n.linkTo);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left transition-colors hover:bg-slate-800/50 ${
                        n.read ? 'opacity-70' : 'bg-indigo-500/[0.04]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[12px] font-medium text-slate-200">
                          {n.title}
                        </span>
                        {!n.read && (
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {n.description}
                      </p>
                      <span className="mt-1 block text-[10px] text-slate-500">
                        {n.timestamp}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* User Profile Menu */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((o) => !o);
              setNotifOpen(false);
            }}
            className="flex h-8 items-center gap-2 rounded-md border border-slate-800 bg-[#101624] px-2 text-[12px] text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <span className="flex h-5 w-5 items-center justify-center rounded bg-indigo-500/20 text-[10px] font-semibold text-indigo-300">
              NK
            </span>
            <span className="hidden sm:inline font-medium">N. Kulkarni</span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-10 z-50 w-60 rounded-lg border border-slate-700/80 bg-[#101624] py-1.5 shadow-2xl">
              <div className="border-b border-slate-800 px-3.5 py-2">
                <div className="flex items-center gap-2 text-[12px] font-medium text-slate-100">
                  <User className="h-3.5 w-3.5 text-slate-400" />
                  N. Kulkarni
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  Safety Operations Reviewer
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/policies');
                }}
                className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-[12px] text-slate-300 hover:bg-slate-800/60"
              >
                <Shield className="h-3.5 w-3.5 text-slate-400" />
                Policy Center
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/settings');
                }}
                className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-[12px] text-slate-300 hover:bg-slate-800/60"
              >
                <Settings className="h-3.5 w-3.5 text-slate-400" />
                Workspace Settings
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
