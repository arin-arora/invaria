import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Info,
  RefreshCw,
  Search,
  WifiOff,
} from 'lucide-react';
import { useInvaria } from '../context/VoxGuardContext';
import { Badge, SeverityBadge } from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';

function displayPolicyName(name: string): string {
  return name.replace(/^Demo\s+/i, '');
}

export const PoliciesPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const {
    loading,
    refreshing,
    backendConnected,
    backendError,
    policies,
    preferences,
    togglePolicy,
    refreshAll,
  } = useInvaria();

  const [searchQuery, setSearchQuery] = useState(
    () => searchParams.get('selected') ?? '',
  );
  const [originFilter, setOriginFilter] = useState<
    'all' | 'demo' | 'configured'
  >('all');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const filteredPolicies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return policies.filter((p) => {
      if (originFilter === 'demo' && !p.isDemoRule) return false;
      if (originFilter === 'configured' && p.isDemoRule) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.policyId.toLowerCase().includes(q)
      );
    });
  }, [policies, searchQuery, originFilter]);

  const handleToggle = async (policyId: string, currentEnabled: boolean) => {
    setTogglingId(policyId);
    setToggleError(null);
    try {
      await togglePolicy(policyId, !currentEnabled);
    } catch (err) {
      setToggleError(
        err instanceof Error ? err.message : 'Unable to update policy state.',
      );
    } finally {
      setTogglingId(null);
    }
  };

  if (loading && policies.length === 0) {
    return (
      <div className="space-y-4">
        <Card className="h-24 animate-pulse bg-white" />
        <Card className="h-72 animate-pulse bg-white" />
      </div>
    );
  }

  if (!backendConnected) {
    return (
      <Card className="border-red-200 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900">
                Unable to load policy register
              </h2>
              <p className="mt-1 text-[13px] text-slate-600">
                {backendError ?? 'The compliance backend service is offline.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-4 py-2 text-[12px] font-medium text-white hover:bg-[#173B5E]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            Retry
          </button>
        </div>
      </Card>
    );
  }

  const enabledCount = policies.filter((p) => p.enabled).length;

  return (
    <div className="space-y-5">
      {/* Scope Notice */}
      {preferences.showDemoPolicyNotices && (
        <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3.5 text-[12px]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
          <div>
            <div className="font-semibold text-slate-900">
              Compliance Rule Scope Notice
            </div>
            <p className="mt-0.5 text-slate-700">
              Policies marked{' '}
              <span className="font-medium text-slate-900">
                Demonstration policy
              </span>{' '}
              are illustrative safeguards shipped with INVARIA to demonstrate
              deterministic verification and are not official Yubi corporate
              policies. Toggling any rule updates future audits immediately.
            </p>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64 sm:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Policy ID, name, or category..."
              aria-label="Search policies"
              className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-[12px] text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Filter policy classification"
            className="inline-flex rounded-md border border-slate-200 bg-white p-0.5"
          >
            {(
              [
                { key: 'all', label: 'All policies' },
                { key: 'demo', label: 'Demonstration' },
                { key: 'configured', label: 'Configured' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setOriginFilter(opt.key)}
                className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
                  originFilter === opt.key
                    ? 'bg-[#0F2942] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <Badge tone="info">
          {enabledCount} of {policies.length} active
        </Badge>
      </div>

      {toggleError && (
        <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{toggleError}</span>
        </div>
      )}

      {/* Structured Policy Register Table */}
      <Card>
        <CardHeader
          title="Registered compliance policies"
          subtitle="Active rule set applied to all conversation audits"
        />
        {filteredPolicies.length === 0 ? (
          <div className="px-5 py-12 text-center text-[13px] text-slate-500">
            No policies match the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600">
                  <th className="px-5 py-2.5">Policy Code</th>
                  <th className="px-4 py-2.5">Rule &amp; Description</th>
                  <th className="px-4 py-2.5">Classification</th>
                  <th className="px-4 py-2.5">Severity</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Enabled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPolicies.map((pol) => {
                  const busy = togglingId === pol.policyId;
                  return (
                    <tr key={pol.invariantId} className="hover:bg-slate-50">
                      <td className="px-5 py-3.5 align-top font-mono text-[11px] font-medium text-blue-800">
                        <div>{pol.policyId}</div>
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          {pol.invariantId}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-semibold text-slate-900">
                          {displayPolicyName(pol.name)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          Category: {pol.category}
                        </div>
                        <p className="mt-1.5 max-w-2xl leading-relaxed text-slate-700">
                          {pol.description}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <Badge tone={pol.isDemoRule ? 'neutral' : 'info'}>
                          {pol.isDemoRule
                            ? 'Demonstration policy'
                            : 'Configured policy'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <SeverityBadge severity={pol.severity} />
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <Badge tone={pol.enabled ? 'success' : 'neutral'} dot>
                          {pol.enabled ? 'Active' : 'Disabled'}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right align-top">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={pol.enabled}
                          aria-label={`Toggle ${displayPolicyName(pol.name)}`}
                          disabled={busy}
                          onClick={() =>
                            void handleToggle(pol.policyId, pol.enabled)
                          }
                          className={`inline-flex h-5 w-10 items-center rounded-full border p-0.5 transition-colors disabled:opacity-50 ${
                            pol.enabled
                              ? 'border-[#0F2942] bg-[#0F2942] justify-end'
                              : 'border-slate-300 bg-slate-200 justify-start'
                          }`}
                        >
                          <span className="h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
