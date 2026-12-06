import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  FilePlus2,
  Menu,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useInvaria } from '../../context/VoxGuardContext';
import { EvaluateConversationModal } from '../modals/EvaluateConversationModal';

interface TopbarProps {
  onOpenMobileMenu: () => void;
}

const ROUTE_META: Record<string, { title: string; subtitle: string }> = {
  '/': {
    title: 'Overview',
    subtitle: 'Executive compliance posture, breach distribution, and unresolved incidents',
  },
  '/audits': {
    title: 'Conversation Audits',
    subtitle: 'Reviewed customer–agent interactions, compliance status, and findings count',
  },
  '/investigations': {
    title: 'Investigations',
    subtitle: 'Case workbench for full transcript review, evidence inspection, and resolution',
  },
  '/incidents': {
    title: 'Incidents',
    subtitle: 'Compliance incident queue, assignment, acknowledgment, and closure',
  },
  '/policies': {
    title: 'Policy Management',
    subtitle: 'Active compliance rules, severity classifications, and demonstration scope',
  },
  '/analytics': {
    title: 'Reports & Analytics',
    subtitle: 'Interactive compliance metrics, violation distribution, and closure trends',
  },
  '/settings': {
    title: 'Settings',
    subtitle: 'Reviewer identity, reporting defaults, and system diagnostics',
  },
};

interface SearchResult {
  id: string;
  label: string;
  sublabel: string;
  kind: 'Audit' | 'Incident' | 'Policy';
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
    backendConnected,
    refreshing,
    refreshAll,
  } = useInvaria();

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [auditModalOpen, setAuditModalOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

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
        c.agentName.toLowerCase().includes(q) ||
        c.workflow.toLowerCase().includes(q)
      ) {
        results.push({
          id: `call-${c.callId}`,
          label: `${c.callId} · ${c.agentName}`,
          sublabel: `${c.workflow} · ${c.findings.length} violation(s)`,
          kind: 'Audit',
          to: `/investigations?callId=${encodeURIComponent(c.callId)}`,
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
          label: `${inc.incidentId} · ${inc.policyName}`,
          sublabel: `${inc.callId} · ${inc.severity} (${inc.reviewStatus})`,
          kind: 'Incident',
          to: `/investigations?callId=${encodeURIComponent(
            inc.callId,
          )}&incidentId=${encodeURIComponent(inc.incidentId)}`,
        });
      }
    }

    for (const pol of policies) {
      if (
        pol.name.toLowerCase().includes(q) ||
        pol.policyId.toLowerCase().includes(q) ||
        pol.category.toLowerCase().includes(q)
      ) {
        results.push({
          id: `pol-${pol.invariantId}`,
          label: `${pol.policyId} · ${pol.name}`,
          sublabel: `${pol.category} · ${pol.enabled ? 'Enabled' : 'Disabled'}`,
          kind: 'Policy',
          to: `/policies?selected=${encodeURIComponent(pol.policyId)}`,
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
    <>
      <header className="sticky top-0 z-30 flex h-15 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-5 backdrop-blur-sm lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="rounded-md border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-semibold text-slate-900">
              {routeInfo.title}
            </h1>
            <p className="hidden truncate text-[12px] text-slate-500 sm:block">
              {routeInfo.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Search */}
          <div ref={searchRef} className="relative hidden w-60 md:block lg:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Search audits, incidents, policies..."
              aria-label="Search compliance records"
              className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-10 text-[12px] text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-medium text-slate-400">
              ⌘K
            </span>

            {searchFocused && query.trim().length > 0 && (
              <div className="compliance-panel absolute right-0 top-10 z-50 w-96 rounded-lg shadow-xl">
                {searchResults.length === 0 ? (
                  <div className="px-4 py-4 text-center text-[12px] text-slate-500">
                    No matching compliance records for &ldquo;{query.trim()}&rdquo;.
                  </div>
                ) : (
                  <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto py-1">
                    {searchResults.map((res) => (
                      <li key={res.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectSearch(res.to)}
                          className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-[12px] font-medium text-slate-900">
                              {res.label}
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              {res.sublabel}
                            </div>
                          </div>
                          <span className="shrink-0 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                            {res.kind}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Primary Audit CTA */}
          <button
            type="button"
            onClick={() => setAuditModalOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#0F2942] px-3 text-[12px] font-medium text-white transition-colors hover:bg-[#173B5E]"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Evaluate Conversation</span>
          </button>

          {/* Refresh */}
          <button
            type="button"
            onClick={() => void refreshAll()}
            aria-label="Refresh compliance data"
            title={
              backendConnected
                ? 'Refresh compliance data'
                : 'Retry service connection'
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[12px] text-slate-700 transition-colors hover:bg-slate-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-blue-600' : ''}`}
            />
            <span className="hidden lg:inline">
              {backendConnected ? 'Refresh' : 'Offline'}
            </span>
          </button>

          {/* Unresolved Incident Alerts */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              aria-label="Unresolved incidents"
              className="relative flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="compliance-panel absolute right-0 top-10 z-50 w-80 rounded-lg shadow-xl sm:w-96">
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
                  <span className="text-[12px] font-semibold text-slate-900">
                    Unresolved Incidents ({notifications.length})
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-800"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark read
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <div className="px-4 py-6 text-center text-[12px] text-slate-500">
                    {backendConnected
                      ? 'No unresolved compliance incidents.'
                      : 'Audit service offline.'}
                  </div>
                ) : (
                  <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                    {notifications.map((n) => (
                      <li key={n.id}>
                        <button
                          type="button"
                          onClick={() => {
                            markNotificationRead(n.incidentId);
                            setNotifOpen(false);
                            navigate(n.linkTo);
                          }}
                          className={`w-full px-4 py-2.5 text-left hover:bg-slate-50 ${
                            n.read ? 'opacity-65' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[12px] font-medium text-slate-900">
                              {n.title}
                            </span>
                            {!n.read && (
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {n.description}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <EvaluateConversationModal
        open={auditModalOpen}
        onClose={() => setAuditModalOpen(false)}
      />
    </>
  );
};
