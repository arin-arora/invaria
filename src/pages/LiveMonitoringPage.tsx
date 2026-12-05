import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ExternalLink,
  Plus,
  Search,
} from 'lucide-react';
import { useInvaria } from '../context/VoxGuardContext';
import type { LiveSession, RiskLevel, SessionStatus } from '../types/voxguard';
import { Badge, RiskBadge, SessionStatusBadge } from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';
import { DataTable, type TableColumn } from '../components/ui/DataTable';
import { SimulationBanner } from '../components/ui/SimulationBanner';

const STATUS_OPTIONS: ('All' | SessionStatus)[] = [
  'All',
  'Processing',
  'Completed',
  'Flagged',
  'Requires Review',
];

const RISK_OPTIONS: ('All' | RiskLevel)[] = [
  'All',
  'Critical',
  'High',
  'Medium',
  'Low',
];

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const LiveMonitoringPage: React.FC = () => {
  const navigate = useNavigate();
  const { liveSessions, conversations, simulateIncomingSessions, settings } =
    useInvaria();

  const [statusFilter, setStatusFilter] = useState<'All' | SessionStatus>('All');
  const [riskFilter, setRiskFilter] = useState<'All' | RiskLevel>('All');
  const [search, setSearch] = useState('');

  const availableTranscriptIds = useMemo(
    () => new Set(conversations.map((c) => c.callId)),
    [conversations],
  );

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return liveSessions.filter((s) => {
      if (statusFilter !== 'All' && s.status !== statusFilter) return false;
      if (riskFilter !== 'All' && s.riskLevel !== riskFilter) return false;
      if (
        q &&
        !s.callId.toLowerCase().includes(q) &&
        !s.agentId.toLowerCase().includes(q) &&
        !s.agentName.toLowerCase().includes(q) &&
        !s.workflow.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [liveSessions, statusFilter, riskFilter, search]);

  const summary = useMemo(() => {
    return {
      total: liveSessions.length,
      flagged: liveSessions.filter(
        (s) => s.status === 'Flagged' || s.status === 'Requires Review',
      ).length,
      processing: liveSessions.filter((s) => s.status === 'Processing').length,
      criticalRisk: liveSessions.filter((s) => s.riskLevel === 'Critical').length,
    };
  }, [liveSessions]);

  const columns: TableColumn<LiveSession>[] = [
    {
      key: 'callId',
      header: 'Call ID',
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-mono text-[12px] font-medium text-slate-100">
            {row.callId}
          </span>
          {(row.status === 'Flagged' || row.riskLevel === 'Critical') && (
            <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
          )}
        </div>
      ),
    },
    {
      key: 'agent',
      header: 'Agent',
      render: (row) => (
        <div>
          <div className="text-[12px] font-medium text-slate-200">
            {row.agentName}
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            {row.agentId} · {row.workflow}
          </div>
        </div>
      ),
    },
    {
      key: 'startTime',
      header: 'Start Time',
      render: (row) => (
        <div className="font-mono text-[12px] text-slate-300 tabular-nums">
          {row.startTime}
          <span className="ml-2 text-slate-500">
            ({formatDuration(row.durationSec)})
          </span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Processing Status',
      render: (row) => <SessionStatusBadge status={row.status} />,
    },
    {
      key: 'riskLevel',
      header: 'Risk Level',
      render: (row) => <RiskBadge risk={row.riskLevel} />,
    },
    {
      key: 'violationCount',
      header: 'Violations',
      align: 'right',
      render: (row) => (
        <span
          className={`font-mono text-[12px] font-semibold tabular-nums ${
            row.violationCount > 0 ? 'text-red-300' : 'text-slate-400'
          }`}
        >
          {row.violationCount}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Inspect',
      align: 'right',
      render: (row) => {
        const hasConvo = availableTranscriptIds.has(row.callId);
        return hasConvo ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/conversations?callId=${row.callId}`);
            }}
            className="inline-flex items-center gap-1 rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/20 transition-colors"
          >
            Transcript
            <ExternalLink className="h-3 w-3" />
          </button>
        ) : (
          <span className="text-[11px] text-slate-500">{row.pipelineStage}</span>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <SimulationBanner
        title="Frontend Simulation Only"
        description="Sessions below are simulated mock telemetry representing post-turn evaluation batches. No real-time telephony, SIP trunk, or live audio streaming is connected."
        action={
          <button
            type="button"
            onClick={simulateIncomingSessions}
            className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-[12px] font-medium text-indigo-200 hover:bg-indigo-500/25 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Simulate Incoming Session
          </button>
        }
      />

      {/* Quick Session Counters */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="px-4 py-3">
          <div className="text-[11px] font-medium text-slate-400">
            Simulated Buffer
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[20px] font-semibold text-slate-100 tabular-nums">
              {summary.total}
            </span>
            <span className="text-[11px] text-slate-500">sessions</span>
          </div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-[11px] font-medium text-slate-400">
            In Evaluation Pipeline
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[20px] font-semibold text-indigo-300 tabular-nums">
              {summary.processing}
            </span>
            <span className="text-[11px] text-slate-500">processing</span>
          </div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-[11px] font-medium text-slate-400">
            Flagged / Requires Review
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[20px] font-semibold text-amber-300 tabular-nums">
              {summary.flagged}
            </span>
            <span className="text-[11px] text-slate-500">attention</span>
          </div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-[11px] font-medium text-slate-400">
            Critical Risk Level
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[20px] font-semibold text-red-400 tabular-nums">
              {summary.criticalRisk}
            </span>
            <span className="text-[11px] text-slate-500">critical</span>
          </div>
        </Card>
      </div>

      {/* Filters & Table */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Simulated Voice-Agent Session Feed"
          subtitle="Flagged and critical sessions are visually highlighted for rapid triage"
          action={
            <div className="flex items-center gap-2">
              <Activity className="h-3.5 w-3.5 text-indigo-400" />
              <Badge tone="indigo">Demo Feed</Badge>
            </div>
          }
        />

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#0D1320] px-4 py-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by Call ID or Agent ID..."
              aria-label="Filter sessions"
              className="h-8 w-full rounded-md border border-slate-800 bg-[#101624] pl-8 pr-3 text-[12px] text-slate-200 placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[12px] text-slate-400">
              <span>Status:</span>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'All' | SessionStatus)
                }
                className="h-8 rounded-md border border-slate-800 bg-[#101624] px-2.5 text-[12px] text-slate-200 focus:border-indigo-500/60 focus:outline-none"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-[12px] text-slate-400">
              <span>Risk:</span>
              <select
                value={riskFilter}
                onChange={(e) =>
                  setRiskFilter(e.target.value as 'All' | RiskLevel)
                }
                className="h-8 rounded-md border border-slate-800 bg-[#101624] px-2.5 text-[12px] text-slate-200 focus:border-indigo-500/60 focus:outline-none"
              >
                {RISK_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredSessions}
          rowKey={(r) => r.callId}
          compact={settings.general.compactTables}
          onRowClick={(r) => {
            if (availableTranscriptIds.has(r.callId)) {
              navigate(`/conversations?callId=${r.callId}`);
            }
          }}
          rowClassName={(r) => {
            if (r.status === 'Flagged' || r.riskLevel === 'Critical') {
              return 'bg-red-500/[0.04] border-l-2 border-l-red-500/70';
            }
            if (r.status === 'Requires Review') {
              return 'bg-amber-500/[0.03] border-l-2 border-l-amber-500/70';
            }
            return '';
          }}
          onResetEmpty={() => {
            setStatusFilter('All');
            setRiskFilter('All');
            setSearch('');
          }}
        />
      </Card>
    </div>
  );
};
