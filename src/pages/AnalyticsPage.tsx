import React, { useState } from 'react';
import { AlertCircle, Download, FileSpreadsheet, FileText } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useInvaria } from '../context/VoxGuardContext';
import type { AgentStatRecord, DateRangeKey } from '../types/voxguard';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';
import { ChartCard } from '../components/ui/ChartCard';
import { DataTable, type TableColumn } from '../components/ui/DataTable';
import { Modal } from '../components/ui/Modal';
import { SimulationBanner } from '../components/ui/SimulationBanner';

const DATE_RANGES: { key: DateRangeKey; label: string }[] = [
  { key: '24h', label: '24h' },
  { key: '7d', label: '7d' },
  { key: '30d', label: '30d' },
  { key: '90d', label: '90d' },
];

export const AnalyticsPage: React.FC = () => {
  const {
    dateRange,
    setDateRange,
    overview,
    agentStats,
    policies,
    incidents,
    settings,
  } = useInvaria();

  const [exportOpen, setExportOpen] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);

  if (!overview) {
    return (
      <div className="py-16 text-center text-[13px] text-slate-400">
        Loading simulated analytics...
      </div>
    );
  }

  const policyBreakdown = [...policies]
    .sort((a, b) => b.simulatedHits24h - a.simulatedHits24h)
    .map((p) => ({
      code: p.code,
      name: p.name,
      category: p.category,
      hits: p.simulatedHits24h,
      enabled: p.enabled,
    }));

  const agentColumns: TableColumn<AgentStatRecord>[] = [
    {
      key: 'agent',
      header: 'Voice Agent',
      render: (row) => (
        <div>
          <div className="text-[12px] font-medium text-slate-100">
            {row.agentName}
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            {row.agentId} · {row.workflow}
          </div>
        </div>
      ),
    },
    {
      key: 'callsMonitored',
      header: 'Calls Monitored',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12px] text-slate-200 tabular-nums">
          {row.callsMonitored.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'violations',
      header: 'Violations',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12px] text-amber-300 tabular-nums">
          {row.violations.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'criticalIncidents',
      header: 'Critical',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12px] text-red-400 tabular-nums">
          {row.criticalIncidents}
        </span>
      ),
    },
    {
      key: 'complianceRate',
      header: 'Compliance Rate',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12px] font-medium text-emerald-300 tabular-nums">
          {row.complianceRate.toFixed(2)}%
        </span>
      ),
    },
    {
      key: 'avgLatencyMs',
      header: 'Avg Latency',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12px] text-slate-400 tabular-nums">
          {row.avgLatencyMs} ms
        </span>
      ),
    },
  ];

  const triggerDownload = (format: 'json' | 'csv') => {
    const generatedAt = new Date().toISOString();
    let content = '';
    let mime = 'application/json';
    let filename = `invaria-simulated-report-${dateRange}.json`;

    if (format === 'json') {
      content = JSON.stringify(
        {
          disclaimer:
            'SIMULATED DEMO REPORT — Contains no real production metrics, live telemetry, or benchmark precision/recall figures.',
          generatedAt,
          dateRange,
          kpis: overview.kpis,
          severityBreakdown: overview.severityBreakdown,
          categoryBreakdown: overview.categoryBreakdown,
          agentStats,
          incidentsSummary: incidents.map((i) => ({
            incidentId: i.incidentId,
            callId: i.callId,
            severity: i.severity,
            category: i.violationCategory,
            reviewStatus: i.reviewStatus,
          })),
        },
        null,
        2,
      );
    } else {
      mime = 'text/csv;charset=utf-8;';
      filename = `invaria-simulated-agent-stats-${dateRange}.csv`;
      const header =
        'AgentID,AgentName,Workflow,CallsMonitored(Simulated),Violations(Simulated),CriticalIncidents(Simulated),ComplianceRatePct(Simulated),AvgLatencyMs(Simulated)';
      const rows = agentStats.map((a) =>
        [
          a.agentId,
          `"${a.agentName}"`,
          `"${a.workflow}"`,
          a.callsMonitored,
          a.violations,
          a.criticalIncidents,
          a.complianceRate,
          a.avgLatencyMs,
        ].join(','),
      );
      content = [
        `# INVARIA Simulated Report (${dateRange}) - Generated ${generatedAt}`,
        header,
        ...rows,
      ].join('\n');
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setExportSuccess(`Exported ${filename} (simulated demo dataset).`);
    setExportOpen(false);
    setTimeout(() => setExportSuccess(null), 4000);
  };

  return (
    <div className="space-y-5">
      <SimulationBanner
        title="Simulated Analytics"
        description="Trends and agent counts reflect simulated evaluation data. Detection precision and recall metrics remain intentionally unpopulated until ground-truth evaluation labels are provided."
        action={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-md border border-slate-800 bg-[#101624] p-0.5">
              {DATE_RANGES.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setDateRange(r.key)}
                  className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    dateRange === r.key
                      ? 'bg-indigo-500/20 text-indigo-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-[12px] font-medium text-indigo-200 hover:bg-indigo-500/25 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Export Report
            </button>
          </div>
        }
      />

      {exportSuccess && (
        <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-[12px] text-emerald-300">
          {exportSuccess}
        </div>
      )}

      {/* Precision & Recall Honest Placeholders */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="p-4 border-dashed border-slate-700/90">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-[13px] font-semibold text-slate-200">
                  Detection Precision
                </h3>
                <Badge tone="warning">Unavailable</Badge>
              </div>
              <div className="mt-2 font-mono text-[20px] font-semibold text-slate-500">
                — (Pending Ground Truth)
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-slate-400">
                Precision (<span className="font-mono">TP / (TP + FP)</span>) cannot
                be computed without human-annotated true/false positive labels from
                an evaluation dataset.
              </p>
            </div>
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
          </div>
        </Card>

        <Card className="p-4 border-dashed border-slate-700/90">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-[13px] font-semibold text-slate-200">
                  Detection Recall
                </h3>
                <Badge tone="warning">Unavailable</Badge>
              </div>
              <div className="mt-2 font-mono text-[20px] font-semibold text-slate-500">
                — (Pending Ground Truth)
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-slate-400">
                Recall (<span className="font-mono">TP / (TP + FN)</span>) requires
                audited negative samples and golden red-team test suites to avoid
                unverified safety claims.
              </p>
            </div>
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
          </div>
        </Card>
      </div>

      {/* Violation Trends + Severity Distribution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Violation Trends Over Time"
          subtitle={`Total vs. critical policy breaches (${dateRange} simulated)`}
          heightClass="h-72"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={overview.timeSeries}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#64748B"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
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
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
              <Area
                type="monotone"
                dataKey="violations"
                name="All Violations"
                stroke="#F59E0B"
                fill="#F59E0B"
                fillOpacity={0.14}
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="criticalViolations"
                name="Critical Violations"
                stroke="#EF4444"
                fill="#EF4444"
                fillOpacity={0.18}
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Severity Distribution"
          subtitle={`Breakdown of simulated flags (${dateRange})`}
          heightClass="h-72"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={overview.severityBreakdown}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#64748B"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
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
              <Bar dataKey="count" name="Incidents" radius={[4, 4, 0, 0]} barSize={36}>
                {overview.severityBreakdown.map((entry) => (
                  <Cell key={entry.severity} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Policy-wise Breakdown */}
      <ChartCard
        title="Policy-Wise Violation Breakdown"
        subtitle="Simulated 24h triggers across demo policy rules"
        heightClass="h-72"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={policyBreakdown}
            layout="vertical"
            margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
          >
            <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" horizontal={false} />
            <XAxis
              type="number"
              stroke="#64748B"
              fontSize={11}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              type="category"
              dataKey="code"
              width={90}
              stroke="#94A3B8"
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
              dataKey="hits"
              name="Simulated Hits (24h)"
              fill="#6366F1"
              radius={[0, 4, 4, 0]}
              barSize={16}
            />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* Agent-Wise Incident Statistics */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Agent-Wise Incident Statistics"
          subtitle="Simulated compliance and latency profile per autonomous voice agent"
          action={<Badge tone="indigo">Demo Agents</Badge>}
        />
        <DataTable
          columns={agentColumns}
          data={agentStats}
          rowKey={(r) => r.agentId}
          compact={settings.general.compactTables}
        />
      </Card>

      {/* Export Modal */}
      <Modal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export Simulated Compliance Report"
        subtitle="Generates a client-side snapshot of current demo state and simulated metrics."
        footer={
          <button
            type="button"
            onClick={() => setExportOpen(false)}
            className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-[12px] font-medium text-slate-200 hover:bg-slate-700"
          >
            Cancel
          </button>
        }
      >
        <div className="space-y-3">
          <p className="text-[12px] text-slate-400">
            Select an export format. Downloaded files include an explicit simulated
            dataset disclaimer and exclude unavailable precision/recall benchmarks.
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => triggerDownload('json')}
              className="flex items-start gap-3 rounded-md border border-slate-800 bg-[#0D1320] p-3 text-left hover:border-indigo-500/40 transition-colors"
            >
              <FileText className="mt-0.5 h-4 w-4 text-indigo-400" />
              <div>
                <div className="text-[13px] font-medium text-slate-100">
                  JSON Report
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  Full KPIs, breakdown & incident queue state
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => triggerDownload('csv')}
              className="flex items-start gap-3 rounded-md border border-slate-800 bg-[#0D1320] p-3 text-left hover:border-indigo-500/40 transition-colors"
            >
              <FileSpreadsheet className="mt-0.5 h-4 w-4 text-emerald-400" />
              <div>
                <div className="text-[13px] font-medium text-slate-100">
                  CSV Agent Summary
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  Spreadsheet-ready simulated agent metrics
                </div>
              </div>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
