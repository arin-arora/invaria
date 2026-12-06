import React, { useMemo } from 'react';
import { Inbox, RefreshCw, WifiOff } from 'lucide-react';
import { useInvaria } from '../context/VoxGuardContext';
import { ViolationDonutChart } from '../components/charts/ViolationDonutChart';
import { InteractiveAnalyticsChart } from '../components/charts/InteractiveAnalyticsChart';
import { Card, CardHeader } from '../components/ui/Card';
import type { DateRangeKey } from '../types/voxguard';

const RANGE_OPTIONS: { key: DateRangeKey; label: string }[] = [
  { key: '24h', label: '24h' },
  { key: '7d', label: '7d' },
  { key: '30d', label: '30d' },
  { key: '90d', label: '90d' },
  { key: 'all', label: 'All time' },
];

function cutoffForRange(range: DateRangeKey): number | null {
  if (range === 'all') return null;
  const hours =
    range === '24h'
      ? 24
      : range === '7d'
        ? 24 * 7
        : range === '30d'
          ? 24 * 30
          : 24 * 90;
  return Date.now() - hours * 3600 * 1000;
}

export const AnalyticsPage: React.FC = () => {
  const {
    loading,
    refreshing,
    dateRange,
    setDateRange,
    backendConnected,
    backendError,
    analyticsSummary,
    conversations,
    incidents,
    policies,
    refreshAll,
  } = useInvaria();

  const statusData = useMemo(() => {
    const breakdown = analyticsSummary?.incidentStatusBreakdown ?? {};
    return Object.entries(breakdown).map(([name, count]) => ({
      name,
      count,
    }));
  }, [analyticsSummary]);

  const triggeredPoliciesData = useMemo(() => {
    const cutoff = cutoffForRange(dateRange);
    const nameMap = new Map<string, string>();
    for (const p of policies) {
      nameMap.set(p.invariantId, p.name.replace(/^Demo\s+/i, ''));
      nameMap.set(p.policyId, p.name.replace(/^Demo\s+/i, ''));
    }

    const counts = new Map<string, number>();
    for (const conv of conversations) {
      if (cutoff !== null) {
        const ts = Date.parse(conv.startedAt);
        if (!Number.isNaN(ts) && ts < cutoff) continue;
      }
      for (const f of conv.findings) {
        const label =
          nameMap.get(f.policyOrInvariantId) ??
          f.category ??
          f.policyOrInvariantId;
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
    }

    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [conversations, policies, dateRange]);

  const refreshKey =
    (analyticsSummary?.totalEvaluations ?? 0) +
    (analyticsSummary?.totalFindings ?? 0) +
    incidents.length;

  if (loading && !analyticsSummary) {
    return (
      <div className="space-y-4">
        <Card className="h-64 animate-pulse bg-white" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="h-64 animate-pulse bg-white" />
          <Card className="h-64 animate-pulse bg-white" />
        </div>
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
                Unable to load compliance reports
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

  return (
    <div className="space-y-5">
      {/* Header & Reporting Period */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-slate-600">
          Reporting period metrics derived from{' '}
          <span className="font-semibold text-slate-900">
            {analyticsSummary?.totalConversations ?? 0}
          </span>{' '}
          reviewed conversation(s) and{' '}
          <span className="font-semibold text-slate-900">
            {analyticsSummary?.totalFindings ?? 0}
          </span>{' '}
          policy violation(s).
        </p>

        <div
          role="group"
          aria-label="Report period"
          className="inline-flex rounded-md border border-slate-200 bg-white p-0.5"
        >
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setDateRange(opt.key)}
              className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
                dateRange === opt.key
                  ? 'bg-[#0F2942] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary Visual Analytics: Interactive Two-Axis Line Graph + Donut Chart */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <InteractiveAnalyticsChart
            dateRange={dateRange}
            onDateRangeChange={setDateRange}
            refreshKey={refreshKey}
          />
        </div>
        <div className="xl:col-span-5">
          <ViolationDonutChart
            dateRange={dateRange}
            summary={analyticsSummary}
            refreshKey={refreshKey}
          />
        </div>
      </section>

      {/* Distinct Supporting Breakdowns: Incident Resolution Status & Triggered Policy Ledger */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Incident resolution status"
            subtitle="Progress of compliance incidents across triage stages"
          />
          <div className="p-5">
            {statusData.length === 0 ? (
              <EmptyPanel message="No compliance incidents recorded in this period." />
            ) : (
              <div className="space-y-3.5">
                {statusData.map((st) => {
                  const total = Math.max(
                    statusData.reduce((acc, item) => acc + item.count, 0),
                    1,
                  );
                  const pct = Math.round((st.count / total) * 100);
                  const barColor =
                    st.name === 'Resolved'
                      ? 'bg-emerald-600'
                      : st.name === 'Acknowledged' || st.name === 'Reviewed'
                        ? 'bg-blue-600'
                        : st.name === 'Open'
                          ? 'bg-red-600'
                          : 'bg-amber-500';
                  return (
                    <div key={st.name}>
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-slate-800">
                          {st.name}
                        </span>
                        <span className="font-mono text-[12px] tabular-nums text-slate-700">
                          {st.count} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Most frequently triggered policies"
            subtitle="Policy rules breached across audited conversations"
          />
          <div className="p-5">
            {triggeredPoliciesData.length === 0 ? (
              <EmptyPanel message="No policy rules triggered yet." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {triggeredPoliciesData.map((item) => (
                  <li
                    key={item.name}
                    className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0 text-[13px]"
                  >
                    <span className="text-slate-800">{item.name}</span>
                    <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[12px] font-medium tabular-nums text-slate-900">
                      {item.count} breach{item.count === 1 ? '' : 'es'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </section>
    </div>
  );
};

const EmptyPanel: React.FC<{ message: string }> = ({ message }) => (
  <div className="flex h-44 flex-col items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50 px-4 text-center">
    <Inbox className="mb-2 h-5 w-5 text-slate-400" />
    <p className="text-[12px] text-slate-500">{message}</p>
  </div>
);
