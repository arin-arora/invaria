import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useInvaria } from '../context/VoxGuardContext';
import type { DateRangeKey, IncidentRecord } from '../types/voxguard';
import { Badge, ReviewStatusBadge, SeverityBadge } from '../components/ui/Badge';
import { Card, CardHeader, StatCard } from '../components/ui/Card';
import { ChartCard } from '../components/ui/ChartCard';
import { DataTable, type TableColumn } from '../components/ui/DataTable';
import { SimulationBanner } from '../components/ui/SimulationBanner';

const DATE_RANGES: { key: DateRangeKey; label: string }[] = [
  { key: '24h', label: 'Last 24h' },
  { key: '7d', label: 'Last 7d' },
  { key: '30d', label: 'Last 30d' },
  { key: '90d', label: 'Last 90d' },
];

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    dateRange,
    setDateRange,
    overview,
    incidents,
    activity,
    pipelineStages,
    settings,
  } = useInvaria();

  if (!overview) {
    return (
      <div className="py-16 text-center text-[13px] text-slate-400">
        Loading simulated telemetry...
      </div>
    );
  }

  const { kpis, timeSeries, severityBreakdown, categoryBreakdown } = overview;

  const recentIncidents = incidents.slice(0, 5);
  const incidentColumns: TableColumn<IncidentRecord>[] = [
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
      header: 'Review Status',
      render: (row) => <ReviewStatusBadge status={row.reviewStatus} />,
    },
  ];

  const totalSeverityCount = severityBreakdown.reduce((acc, s) => acc + s.count, 0);

  return (
    <div className="space-y-5">
      {/* Top Toolbar + Simulation Disclosure */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-slate-400">
          <span className="rounded border border-slate-700/80 bg-[#101624] px-2 py-1 font-medium text-slate-300">
            Simulated Dataset
          </span>
          <span>
            Target Scale: 100,000 calls/day · Metrics below are simulated demo telemetry
          </span>
        </div>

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
                    ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total Calls Monitored"
          value={kpis.totalCallsMonitored.toLocaleString()}
          delta={kpis.deltas.totalCalls}
          deltaTone="neutral"
          icon={PhoneCall}
          accent="indigo"
        />
        <StatCard
          label="Calls Analyzed"
          value={kpis.callsAnalyzed.toLocaleString()}
          delta={kpis.deltas.callsAnalyzed}
          deltaTone="positive"
          icon={Activity}
          accent="indigo"
        />
        <StatCard
          label="Policy Violations"
          value={kpis.policyViolations.toLocaleString()}
          delta={kpis.deltas.policyViolations}
          deltaTone="warning"
          icon={ShieldAlert}
          accent="amber"
          helpText="Total simulated invariant and policy rule breaches flagged across analyzed calls in the selected window."
        />
        <StatCard
          label="Critical Incidents"
          value={kpis.criticalIncidents.toLocaleString()}
          delta={kpis.deltas.criticalIncidents}
          deltaTone="negative"
          icon={AlertOctagon}
          accent="red"
          helpText="Highest-severity violations (such as unmasked PII readback or internal endpoint leaks) routed for urgent safety triage."
        />
        <StatCard
          label="Compliance Rate"
          value={`${kpis.complianceRate.toFixed(2)}%`}
          delta={kpis.deltas.complianceRate}
          deltaTone="positive"
          icon={ShieldCheck}
          accent="emerald"
          helpText="Percentage of analyzed calls with zero policy violations: (Calls Analyzed − Policy Violations) / Calls Analyzed."
        />
        <StatCard
          label="Average Processing Latency"
          value={`${kpis.avgProcessingLatencyMs} ms`}
          delta={kpis.deltas.latency}
          deltaTone="positive"
          icon={Clock}
          accent="slate"
        />
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <ChartCard
            title="Calls Monitored Over Time"
            subtitle={`Simulated ingestion & invariant evaluation volume (${dateRange})`}
            heightClass="h-72"
            className="h-full"
            action={<Badge tone="indigo">Simulated Series</Badge>}
          >
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={timeSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={12}
                />
                <YAxis
                  width={44}
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) =>
                    v >= 1000000
                      ? `${(v / 1000000).toFixed(1)}M`
                      : v >= 1000
                        ? `${(v / 1000).toFixed(0)}k`
                        : String(v)
                  }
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
                <Line
                  type="monotone"
                  dataKey="callsMonitored"
                  name="Calls Monitored"
                  stroke="#6366F1"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="callsAnalyzed"
                  name="Calls Analyzed"
                  stroke="#10B981"
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* Donut Chart: Violations by Severity */}
        <ChartCard
          title="Violations by Severity"
          subtitle={`${totalSeverityCount.toLocaleString()} simulated detections`}
          heightClass="h-72"
          className="h-full"
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <PieChart>
              <Pie
                data={severityBreakdown}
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
                {severityBreakdown.map((entry) => (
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
        </ChartCard>
      </div>

      {/* Category Chart + Pipeline Status */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <ChartCard
            title="Violations by Category"
            subtitle="Simulated classification across policy invariant groups"
            heightClass="min-h-[280px] h-72 lg:h-[360px]"
            className="h-full"
          >
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={categoryBreakdown}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={6}
                />
                <YAxis
                  width={44}
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
                  }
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
                <Bar
                  dataKey="count"
                  name="Total Violations"
                  fill="#6366F1"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="criticalCount"
                  name="Critical"
                  fill="#EF4444"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* Monitoring Pipeline Status */}
        <Card className="flex h-full flex-col overflow-hidden">
          <CardHeader
            title="Monitoring Pipeline Status"
            subtitle="Simulated evaluation stage telemetry"
            action={<Badge tone="indigo">Demo Pipeline</Badge>}
          />
          <div className="flex-1 divide-y divide-slate-800/70">
            {pipelineStages.map((stage) => (
              <div key={stage.id} className="px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span className="truncate text-[12px] font-medium text-slate-200">
                      {stage.name}
                    </span>
                  </div>
                  <Badge
                    tone={stage.status === 'Simulated' ? 'indigo' : 'success'}
                  >
                    {stage.status}
                  </Badge>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                  {stage.description}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-slate-400">
                  <span>{stage.throughputPerMin}</span>
                  <span>{stage.avgLatencyMs} ms avg</span>
                  <span>Queue: {stage.queueDepth}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Bottom Row: Recent Incidents Table + System Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="flex h-full flex-col overflow-hidden lg:col-span-2">
          <CardHeader
            title="Recent Incidents"
            subtitle="Click an incident to investigate evidence and transcript excerpts"
            action={
              <button
                type="button"
                onClick={() => navigate('/incidents')}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-indigo-400 hover:text-indigo-300"
              >
                View all
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            }
          />
          <div className="flex-1">
            <DataTable
              columns={incidentColumns}
              data={recentIncidents}
              rowKey={(r) => r.incidentId}
              compact={settings.general.compactTables}
              onRowClick={(r) => navigate(`/incidents?selected=${r.incidentId}`)}
            />
          </div>
        </Card>

        <Card className="flex h-full flex-col overflow-hidden">
          <CardHeader
            title="Recent System Activity"
            subtitle="Simulated audit & evaluation events"
          />
          <ul className="flex-1 divide-y divide-slate-800/70 overflow-y-auto">
            {activity.slice(0, 5).map((item) => (
              <li key={item.id} className="px-4 py-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium text-slate-300">{item.actor}</span>
                  <span className="font-mono text-slate-500">{item.timestamp}</span>
                </div>
                <p className="mt-0.5 text-[12px] text-slate-400">
                  {item.action}{' '}
                  <span className="font-mono text-indigo-300">{item.target}</span>
                </p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <SimulationBanner
        title="Simulated Production Model"
        description="All call volumes, compliance rates, latency figures, and incident metrics displayed on this dashboard are deterministic demo figures illustrating INVARIA's 100,000 daily call monitoring architecture."
      />
    </div>
  );
};
