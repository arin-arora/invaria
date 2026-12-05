import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Database,
  FileWarning,
  Info,
  MessageSquareText,
  RefreshCw,
  ServerCrash,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useInvaria } from '../context/VoxGuardContext';
import { backendApi } from '../services/api';
import type {
  DateRangeKey,
  RealAnalyticsSummary,
  RecentIncidentSummary,
  ReviewStatus,
  Severity,
} from '../types/voxguard';
import { Badge, ReviewStatusBadge, SeverityBadge } from '../components/ui/Badge';
import { Card, CardHeader, StatCard } from '../components/ui/Card';
import { ChartCard } from '../components/ui/ChartCard';
import { DataTable, type TableColumn } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';

const DATE_RANGES: { key: DateRangeKey; label: string }[] = [
  { key: '24h', label: 'Last 24h' },
  { key: '7d', label: 'Last 7d' },
  { key: '30d', label: 'Last 30d' },
  { key: '90d', label: 'Last 90d' },
];

const SEVERITY_ORDER: { key: Severity; label: string; color: string }[] = [
  { key: 'critical', label: 'Critical', color: '#EF4444' },
  { key: 'high', label: 'High', color: '#F97316' },
  { key: 'medium', label: 'Medium', color: '#F59E0B' },
  { key: 'low', label: 'Low', color: '#6366F1' },
];

const CATEGORY_SHORT_LABELS: Record<string, string> = {
  'Policy Non-Compliance': 'Non-Compliance',
  'PII Exposure': 'PII Exposure',
  'Unauthorized Commitments': 'Unauth. Commit.',
  'Sensitive Disclosure': 'Sens. Disclosure',
  'Unsafe Responses': 'Unsafe Resp.',
};

function formatUtcTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

const OverviewSkeleton: React.FC = () => (
  <div className="space-y-5 animate-pulse" aria-label="Loading overview metrics">
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, idx) => (
        <Card key={idx} className="h-32 p-4">
          <div className="h-3.5 w-32 rounded bg-slate-800" />
          <div className="mt-4 h-7 w-20 rounded bg-slate-800" />
          <div className="mt-6 h-3 w-44 rounded bg-slate-800/70" />
        </Card>
      ))}
    </div>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="h-80 p-4 lg:col-span-2">
        <div className="h-4 w-48 rounded bg-slate-800" />
        <div className="mt-6 h-56 rounded bg-slate-800/40" />
      </Card>
      <Card className="h-80 p-4">
        <div className="h-4 w-40 rounded bg-slate-800" />
        <div className="mt-6 h-56 rounded bg-slate-800/40" />
      </Card>
    </div>
  </div>
);

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    dateRange,
    setDateRange,
    settings,
    backendHealth,
    backendHealthError,
    refreshBackendStatus,
  } = useInvaria();

  const [summary, setSummary] = useState<RealAnalyticsSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);

  const loadOverview = useCallback(
    async (range: DateRangeKey, isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [analyticsRes] = await Promise.all([
          backendApi.getAnalyticsSummary(range),
          refreshBackendStatus(),
        ]);
        setSummary(analyticsRes);
        setLastUpdatedAt(new Date().toISOString());
      } catch (err) {
        setSummary(null);
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to load analytics summary from backend.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [refreshBackendStatus],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    backendApi
      .getAnalyticsSummary(dateRange, controller.signal)
      .then((res) => {
        setSummary(res);
        setLastUpdatedAt(new Date().toISOString());
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setSummary(null);
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to load analytics summary from backend.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [dateRange]);

  const severityChartData = useMemo(() => {
    if (!summary) return [];
    return SEVERITY_ORDER.map((item) => ({
      severity: item.key,
      label: item.label,
      count: summary.severityBreakdown[item.key] ?? 0,
      color: item.color,
    })).filter((d) => d.count > 0);
  }, [summary]);

  const categoryChartData = useMemo(() => {
    if (!summary) return [];
    return Object.entries(summary.categoryBreakdown).map(([category, count]) => ({
      category,
      shortLabel: CATEGORY_SHORT_LABELS[category] ?? category,
      count,
    }));
  }, [summary]);

  const incidentColumns: TableColumn<RecentIncidentSummary>[] = [
    {
      key: 'incidentId',
      header: 'Incident',
      render: (row) => (
        <span className="font-mono text-[12px] font-medium text-indigo-300">
          {row.incidentId}
        </span>
      ),
    },
    {
      key: 'callId',
      header: 'Call ID',
      render: (row) => (
        <span className="font-mono text-[12px] text-slate-300">{row.callId}</span>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => (
        <span className="text-[12px] text-slate-200">{row.violationCategory}</span>
      ),
    },
    {
      key: 'severity',
      header: 'Severity',
      render: (row) => <SeverityBadge severity={row.severity} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <ReviewStatusBadge status={row.reviewStatus as ReviewStatus} />
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Top Controls: Backend Source Badge, Date Filter, Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-slate-400">
          <Badge tone={error ? 'critical' : 'success'} dot>
            {error ? 'Backend Unavailable' : 'Persisted SQLite Data'}
          </Badge>
          {summary && (
            <>
              <Badge tone="indigo">Demo Policy Pack ({summary.policyVersion})</Badge>
              {lastUpdatedAt && (
                <span className="hidden sm:inline text-[11px] text-slate-500">
                  Updated {formatUtcTimestamp(lastUpdatedAt)}
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Date range selector"
            className="inline-flex rounded-md border border-slate-800 bg-[#101624] p-0.5"
          >
            {DATE_RANGES.map((r) => {
              const active = dateRange === r.key;
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setDateRange(r.key)}
                  className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
                    active
                      ? 'border border-indigo-500/30 bg-indigo-500/20 text-indigo-300'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void loadOverview(dateRange, true)}
            disabled={refreshing || loading}
            aria-label="Refresh overview metrics"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#101624] px-2.5 py-1.5 text-[12px] font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50 transition-colors"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-indigo-400' : ''}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Loading State */}
      {loading && !summary && !error && <OverviewSkeleton />}

      {/* Error State — Explicit, zero silent fallback to mock data */}
      {error && (
        <Card className="border-red-500/30 bg-red-500/[0.04] p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-red-500/30 bg-red-500/10 text-red-400">
                <ServerCrash className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-[14px] font-semibold text-red-200">
                  Failed to Load Persisted Analytics
                </h2>
                <p className="mt-1 text-[12px] text-slate-300">{error}</p>
                <p className="mt-2 text-[11px] text-slate-400">
                  Ensure the FastAPI backend is running locally on port 8000 (
                  <code className="font-mono text-slate-300">
                    cd backend &amp;&amp; uvicorn app.main:app --reload --port 8000
                  </code>
                  ). Overview metrics are never substituted with mock fallback data.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadOverview(dateRange, true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-[12px] font-medium text-red-200 hover:bg-red-500/25 transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        </Card>
      )}

      {/* Loaded Real Overview */}
      {summary && (
        <>
          {/* 6 Real KPI Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              label="Total Evaluations"
              value={summary.totalEvaluations.toLocaleString()}
              delta={
                summary.totalEvaluations > 0
                  ? `${summary.compliantConversations.toLocaleString()} compliant · ${summary.flaggedConversations.toLocaleString()} flagged calls`
                  : 'No evaluations recorded in window'
              }
              deltaTone={summary.totalEvaluations > 0 ? 'neutral' : 'neutral'}
              icon={ClipboardCheck}
              accent="indigo"
              tag="Backend"
              helpText="Total deterministic evaluation runs persisted in SQLite (evaluation_runs) within the selected date window."
            />
            <StatCard
              label="Total Conversations"
              value={summary.totalConversations.toLocaleString()}
              delta={
                summary.totalConversations > 0
                  ? 'Distinct conversation IDs evaluated'
                  : 'Awaiting conversation submissions'
              }
              deltaTone="neutral"
              icon={MessageSquareText}
              accent="indigo"
              tag="Backend"
              helpText="Number of unique conversation call IDs evaluated within the selected date window."
            />
            <StatCard
              label="Total Policy Findings"
              value={summary.totalFindings.toLocaleString()}
              delta={
                summary.totalEvaluations > 0
                  ? `${(summary.totalFindings / summary.totalEvaluations).toFixed(2)} avg findings per evaluation`
                  : 'Zero findings recorded'
              }
              deltaTone={summary.totalFindings > 0 ? 'warning' : 'neutral'}
              icon={ShieldAlert}
              accent="amber"
              tag="Demo Rules"
              helpText="Total policy violation findings emitted by enabled demonstration rules and stored in SQLite."
            />
            <StatCard
              label="Open Incidents"
              value={summary.openIncidents.toLocaleString()}
              delta={`${summary.totalIncidents.toLocaleString()} total incidents in window`}
              deltaTone={summary.openIncidents > 0 ? 'warning' : 'neutral'}
              icon={FileWarning}
              accent="amber"
              tag="Backend"
              helpText="Persisted safety incidents currently in 'Open' review status awaiting triage."
            />
            <StatCard
              label="Critical Incidents"
              value={summary.criticalIncidents.toLocaleString()}
              delta={
                summary.criticalIncidents > 0
                  ? 'Requires urgent safety review'
                  : 'No critical incidents in window'
              }
              deltaTone={summary.criticalIncidents > 0 ? 'negative' : 'positive'}
              icon={AlertOctagon}
              accent="red"
              tag="Backend"
              helpText="Persisted incidents classified as 'critical' severity within the selected date window."
            />
            <StatCard
              label="Compliance Rate"
              value={
                summary.complianceRate !== null
                  ? `${summary.complianceRate.toFixed(2)}%`
                  : '—'
              }
              delta={
                summary.complianceRate !== null
                  ? `Based on ${summary.totalEvaluations.toLocaleString()} evaluation(s)`
                  : 'Requires at least 1 evaluation'
              }
              deltaTone={
                summary.complianceRate === null
                  ? 'neutral'
                  : summary.complianceRate >= 90
                    ? 'positive'
                    : 'warning'
              }
              icon={ShieldCheck}
              accent="emerald"
              tag="Calculated"
              helpText={summary.complianceRateDefinition}
            />
          </div>

          {/* Empty Database Callout Banner */}
          {summary.totalEvaluations === 0 && (
            <Card className="border-dashed border-slate-700/90 bg-[#0D1320] px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Database className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
                  <div>
                    <h3 className="text-[13px] font-semibold text-slate-200">
                      Database Empty for Selected Window ({dateRange})
                    </h3>
                    <p className="mt-0.5 text-[12px] text-slate-400">
                      No conversations have been evaluated in this timeframe yet. Submit a
                      conversation to{' '}
                      <code className="font-mono text-indigo-300">
                        POST /api/v1/conversations/evaluate
                      </code>{' '}
                      to populate live KPIs, charts, and incident history.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/policies')}
                  className="rounded-md border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-[12px] font-medium text-slate-200 hover:bg-slate-700 transition-colors"
                >
                  Inspect Demo Policies
                </button>
              </div>
            </Card>
          )}

          {/* Primary Charts Row */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="min-w-0 lg:col-span-2">
              <ChartCard
                title="Evaluation Activity Over Time"
                subtitle={`Persisted evaluations and findings (${dateRange})`}
                heightClass="h-72"
                className="h-full"
                action={<Badge tone="neutral">{summary.timeSeries.length} bucket(s)</Badge>}
              >
                {summary.timeSeries.length === 0 ? (
                  <EmptyState
                    title="No evaluation activity"
                    description="Time-series buckets appear automatically as evaluations are persisted in SQLite."
                  />
                ) : (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <AreaChart
                      data={summary.timeSeries}
                      margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid
                        stroke="#1E293B"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        stroke="#64748B"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                        minTickGap={12}
                      />
                      <YAxis
                        width={40}
                        allowDecimals={false}
                        stroke="#64748B"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0E1420',
                          borderColor: '#334155',
                          borderRadius: '6px',
                          fontSize: '12px',
                          color: '#E2E8F0',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <Area
                        type="monotone"
                        dataKey="evaluations"
                        name="Evaluations"
                        stroke="#6366F1"
                        fill="#6366F1"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="findings"
                        name="Findings"
                        stroke="#F59E0B"
                        fill="#F59E0B"
                        fillOpacity={0.12}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
            </div>

            {/* Donut Chart: Violations by Severity */}
            <ChartCard
              title="Violations by Severity"
              subtitle={`${summary.totalFindings.toLocaleString()} persisted finding(s)`}
              heightClass="h-72"
              className="h-full"
            >
              {severityChartData.length === 0 ? (
                <EmptyState
                  title="No severity findings"
                  description="Findings by severity will appear when policy violations are detected."
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={severityChartData}
                      dataKey="count"
                      nameKey="label"
                      cx="50%"
                      cy="44%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                      stroke="#101624"
                      strokeWidth={2}
                    >
                      {severityChartData.map((entry) => (
                        <Cell key={entry.severity} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0E1420',
                        borderColor: '#334155',
                        borderRadius: '6px',
                        fontSize: '12px',
                        color: '#E2E8F0',
                      }}
                    />
                    <Legend
                      verticalAlign="bottom"
                      height={36}
                      wrapperStyle={{ fontSize: '12px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </ChartCard>
          </div>

          {/* Category Chart + Real System Status */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="min-w-0 lg:col-span-2">
              <ChartCard
                title="Violations by Policy Category"
                subtitle="Persisted findings grouped by demonstration policy category"
                heightClass="min-h-[280px] h-72 lg:h-[340px]"
                className="h-full"
              >
                {categoryChartData.length === 0 ? (
                  <EmptyState
                    title="No category violations"
                    description="Category counts are computed directly from persisted policy findings."
                  />
                ) : (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={categoryChartData}
                      margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid
                        stroke="#1E293B"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="shortLabel"
                        stroke="#64748B"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                        minTickGap={6}
                      />
                      <YAxis
                        width={40}
                        allowDecimals={false}
                        stroke="#64748B"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0E1420',
                          borderColor: '#334155',
                          borderRadius: '6px',
                          fontSize: '12px',
                          color: '#E2E8F0',
                        }}
                      />
                      <Bar
                        dataKey="count"
                        name="Findings"
                        fill="#6366F1"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={36}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
            </div>

            {/* Real System & Backend Connectivity Status */}
            <Card className="flex h-full flex-col overflow-hidden">
              <CardHeader
                title="System Status"
                subtitle="Live backend connectivity & active policy pack"
                action={
                  <Badge tone={backendHealth ? 'success' : 'critical'} dot>
                    {backendHealth ? 'Connected' : 'Offline'}
                  </Badge>
                }
              />
              <div className="flex-1 divide-y divide-slate-800/70 text-[12px]">
                <div className="flex items-center justify-between gap-2 px-4 py-3">
                  <span className="text-slate-400">API Service</span>
                  <span className="text-right font-medium text-slate-200">
                    {backendHealth
                      ? `v${backendHealth.version} (${backendHealth.environment})`
                      : backendHealthError ?? 'Unavailable'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-4 py-3">
                  <span className="text-slate-400">Safety Engine</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-indigo-300">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    {backendHealth ? `${backendHealth.engine_mode} (No LLM)` : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-4 py-3">
                  <span className="text-slate-400">Demonstration Policies</span>
                  <span className="font-mono text-slate-200">
                    {summary.enabledRulesCount}/{summary.registeredRulesCount} active (
                    {summary.policyVersion})
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-4 py-3">
                  <span className="text-slate-400">Persistence Store</span>
                  <span className="font-mono text-slate-300">SQLite WAL</span>
                </div>
                <div className="flex items-center justify-between gap-2 px-4 py-3">
                  <span className="text-slate-400">Precision / Recall</span>
                  <Badge tone="warning">Unavailable</Badge>
                </div>
                <div className="px-4 py-3 text-[11px] leading-relaxed text-slate-400">
                  <div className="flex items-start gap-2">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <span>{summary.evaluationMetricsNote}</span>
                  </div>
                </div>
              </div>
            </Card>
          </div>

          {/* Bottom Row: Recent Incidents & Recent Evaluations */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="flex h-full flex-col overflow-hidden lg:col-span-2">
              <CardHeader
                title="Recent Incidents"
                subtitle="Latest persisted safety incidents in the selected window"
                action={
                  <button
                    type="button"
                    onClick={() => navigate('/incidents')}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-indigo-400 hover:text-indigo-300"
                  >
                    View incidents
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                }
              />
              <div className="flex-1">
                <DataTable
                  columns={incidentColumns}
                  data={summary.recentIncidents}
                  rowKey={(r) => r.incidentId}
                  compact={settings.general.compactTables}
                  onRowClick={(r) => navigate(`/incidents?selected=${r.incidentId}`)}
                  emptyTitle="No incidents in this window"
                  emptyDescription="Incidents are created automatically when evaluated conversations trigger enabled policies."
                />
              </div>
            </Card>

            <Card className="flex h-full flex-col overflow-hidden">
              <CardHeader
                title="Recent Evaluations"
                subtitle="Click an evaluation to inspect its conversation"
                action={
                  <button
                    type="button"
                    onClick={() => navigate('/conversations')}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-indigo-400 hover:text-indigo-300"
                  >
                    Explorer
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                }
              />
              {summary.recentEvaluations.length === 0 ? (
                <EmptyState
                  title="No evaluations yet"
                  description="Evaluated conversations will appear here with direct links to transcript details."
                />
              ) : (
                <ul className="flex-1 divide-y divide-slate-800/70 overflow-y-auto">
                  {summary.recentEvaluations.map((ev) => (
                    <li key={`${ev.callId}-${ev.policyVersion}`}>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/conversations?callId=${encodeURIComponent(ev.callId)}`)
                        }
                        className="w-full px-4 py-3 text-left hover:bg-slate-800/40 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[12px] font-medium text-indigo-300">
                            {ev.callId}
                          </span>
                          <SeverityBadge severity={ev.overallSeverity} />
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-300">
                          <span className="truncate">
                            {ev.agentName || ev.agentId} · {ev.workflow}
                          </span>
                          <span className="shrink-0 font-mono text-slate-400">
                            {ev.findingsCount} finding(s)
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                          <span>{ev.complianceStatus}</span>
                          <span className="font-mono">
                            {formatUtcTimestamp(ev.evaluatedAt)}
                          </span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* Transparent Scope & Demo Policy Notice */}
          <div className="flex items-start gap-2.5 rounded-lg border border-slate-800/90 bg-[#0D1320] px-4 py-2.5 text-[12px] text-slate-400">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              <strong className="font-medium text-slate-200">
                Demonstration Policy Notice:{' '}
              </strong>
              Metrics above reflect actual records persisted in SQLite. Active safety
              rules ({summary.policyVersion}) are illustrative demonstration rules—not
              official Yubi internal policies—and no LLM classification or live
              telephony stream is connected.
            </span>
          </div>
        </>
      )}
    </div>
  );
};
