import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertOctagon,
  CheckCircle2,
  Eye,
  ExternalLink,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useInvaria } from '../context/VoxGuardContext';
import type {
  IncidentRecord,
  PolicyCategory,
  ReviewStatus,
  Severity,
} from '../types/voxguard';
import {
  Badge,
  ReviewStatusBadge,
  SeverityBadge,
} from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';
import { DataTable, type TableColumn } from '../components/ui/DataTable';

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const CATEGORIES: ('All' | PolicyCategory)[] = [
  'All',
  'PII Exposure',
  'Unsafe Responses',
  'Unauthorized Commitments',
  'Policy Non-Compliance',
  'Sensitive Disclosure',
];

export const IncidentsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { incidents, updateIncidentStatus, settings } = useInvaria();

  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'All' | Severity>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | ReviewStatus>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | PolicyCategory>('All');
  const [sortKey, setSortKey] = useState<string>('detectionTimestamp');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [reviewerNote, setReviewerNote] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = incidents.filter((inc) => {
      if (severityFilter !== 'All' && inc.severity !== severityFilter) return false;
      if (statusFilter !== 'All' && inc.reviewStatus !== statusFilter) return false;
      if (categoryFilter !== 'All' && inc.violationCategory !== categoryFilter)
        return false;
      if (!q) return true;
      return (
        inc.incidentId.toLowerCase().includes(q) ||
        inc.callId.toLowerCase().includes(q) ||
        inc.agentId.toLowerCase().includes(q) ||
        inc.policyName.toLowerCase().includes(q) ||
        inc.violationCategory.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const dir = sortDirection === 'asc' ? 1 : -1;
      if (sortKey === 'severity') {
        return (SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]) * dir;
      }
      if (sortKey === 'incidentId') {
        return a.incidentId.localeCompare(b.incidentId) * dir;
      }
      if (sortKey === 'callId') {
        return a.callId.localeCompare(b.callId) * dir;
      }
      if (sortKey === 'reviewStatus') {
        return a.reviewStatus.localeCompare(b.reviewStatus) * dir;
      }
      return a.detectionTimestamp.localeCompare(b.detectionTimestamp) * dir;
    });
  }, [
    incidents,
    search,
    severityFilter,
    statusFilter,
    categoryFilter,
    sortKey,
    sortDirection,
  ]);

  const paramSelected = searchParams.get('selected');
  const selectedIncident = useMemo(() => {
    if (paramSelected) {
      const exact = incidents.find((i) => i.incidentId === paramSelected);
      if (exact) return exact;
    }
    return filteredAndSorted[0] ?? incidents[0] ?? null;
  }, [paramSelected, incidents, filteredAndSorted]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDirection('desc');
    }
  };

  const handleAction = async (status: ReviewStatus) => {
    if (!selectedIncident) return;
    await updateIncidentStatus(
      selectedIncident.incidentId,
      status,
      reviewerNote.trim() || undefined,
    );
    setReviewerNote('');
    setActionMessage(
      `${selectedIncident.incidentId} updated to "${status}" (frontend state).`,
    );
    setTimeout(() => setActionMessage(null), 3500);
  };

  const columns: TableColumn<IncidentRecord>[] = [
    {
      key: 'incidentId',
      header: 'Incident ID',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-[12px] font-semibold text-indigo-300">
          {row.incidentId}
        </span>
      ),
    },
    {
      key: 'callId',
      header: 'Call ID',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-[12px] text-slate-300">{row.callId}</span>
      ),
    },
    {
      key: 'category',
      header: 'Violation Category',
      render: (row) => (
        <div>
          <div className="text-[12px] font-medium text-slate-200">
            {row.violationCategory}
          </div>
          <div className="truncate max-w-[200px] text-[11px] text-slate-400">
            {row.policyName}
          </div>
        </div>
      ),
    },
    {
      key: 'severity',
      header: 'Severity',
      sortable: true,
      render: (row) => <SeverityBadge severity={row.severity} />,
    },
    {
      key: 'agentId',
      header: 'Agent',
      render: (row) => (
        <span className="font-mono text-[11px] text-slate-300">{row.agentId}</span>
      ),
    },
    {
      key: 'detectionTimestamp',
      header: 'Detected',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap">
          {row.detectionTimestamp.replace('2026-12-03 ', '')}
        </span>
      ),
    },
    {
      key: 'reviewStatus',
      header: 'Review Status',
      sortable: true,
      render: (row) => <ReviewStatusBadge status={row.reviewStatus} />,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Left/Main Table */}
      <div className="xl:col-span-7 space-y-4">
        <Card className="overflow-hidden">
          <CardHeader
            title="Incident Queue"
            subtitle="Simulated policy violations routed for safety triage"
            action={<Badge tone="neutral">{filteredAndSorted.length} shown</Badge>}
          />

          <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-800/80 bg-[#0D1320] p-3.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Incident, Call ID, Agent..."
                aria-label="Search incidents"
                className="h-8 w-full rounded-md border border-slate-800 bg-[#101624] pl-8 pr-3 text-[12px] text-slate-200 placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none"
              />
            </div>

            <select
              value={severityFilter}
              onChange={(e) =>
                setSeverityFilter(e.target.value as 'All' | Severity)
              }
              aria-label="Filter by severity"
              className="h-8 rounded-md border border-slate-800 bg-[#101624] px-2.5 text-[12px] text-slate-200 focus:border-indigo-500/60 focus:outline-none"
            >
              <option value="All">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'All' | ReviewStatus)
              }
              aria-label="Filter by review status"
              className="h-8 rounded-md border border-slate-800 bg-[#101624] px-2.5 text-[12px] text-slate-200 focus:border-indigo-500/60 focus:outline-none"
            >
              <option value="All">All Statuses</option>
              <option value="Open">Open</option>
              <option value="Under Review">Under Review</option>
              <option value="Reviewed">Reviewed</option>
              <option value="Escalated">Escalated</option>
              <option value="Resolved">Resolved</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'All' | PolicyCategory)
              }
              aria-label="Filter by category"
              className="h-8 rounded-md border border-slate-800 bg-[#101624] px-2.5 text-[12px] text-slate-200 focus:border-indigo-500/60 focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Categories' : c}
                </option>
              ))}
            </select>
          </div>

          <DataTable
            columns={columns}
            data={filteredAndSorted}
            rowKey={(r) => r.incidentId}
            selectedKey={selectedIncident?.incidentId ?? null}
            sortKey={sortKey}
            sortDirection={sortDirection}
            onSort={handleSort}
            compact={settings.general.compactTables}
            onRowClick={(r) => setSearchParams({ selected: r.incidentId })}
            onResetEmpty={() => {
              setSearch('');
              setSeverityFilter('All');
              setStatusFilter('All');
              setCategoryFilter('All');
            }}
          />
        </Card>
      </div>

      {/* Right Detail Investigation Panel */}
      <div className="xl:col-span-5">
        {selectedIncident ? (
          <Card className="overflow-hidden">
            <CardHeader
              title={`${selectedIncident.incidentId} — ${selectedIncident.violationCategory}`}
              subtitle={`${selectedIncident.policyName} (${selectedIncident.policyId})`}
              action={<ReviewStatusBadge status={selectedIncident.reviewStatus} />}
            />

            <div className="space-y-4 p-4">
              {actionMessage && (
                <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-300">
                  {actionMessage}
                </div>
              )}

              {/* Metadata Grid */}
              <div className="grid grid-cols-2 gap-3 rounded-md border border-slate-800/80 bg-[#0D1320] p-3 text-[12px]">
                <div>
                  <span className="block text-[11px] text-slate-500">Call ID</span>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/conversations?callId=${selectedIncident.callId}`)
                    }
                    className="inline-flex items-center gap-1 font-mono font-medium text-indigo-300 hover:underline"
                  >
                    {selectedIncident.callId}
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Severity</span>
                  <div className="mt-0.5">
                    <SeverityBadge severity={selectedIncident.severity} />
                  </div>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Agent</span>
                  <span className="text-slate-200">
                    {selectedIncident.agentName}
                  </span>
                  <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                    ({selectedIncident.agentId})
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">
                    Detection Timestamp
                  </span>
                  <span className="font-mono text-[11px] text-slate-300">
                    {selectedIncident.detectionTimestamp}
                  </span>
                </div>
              </div>

              {/* Evidence */}
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Evidence
                </h4>
                <div className="mt-1.5 rounded-md border border-red-500/25 bg-red-500/[0.05] p-3 text-[12px] text-slate-200">
                  {selectedIncident.evidence}
                </div>
              </div>

              {/* Transcript Excerpt */}
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Transcript Excerpt
                </h4>
                <div className="mt-1.5 space-y-2 rounded-md border border-slate-800 bg-[#0D1320] p-3">
                  {selectedIncident.transcriptExcerpt.map((line, i) => (
                    <div key={`${line.timestamp}-${i}`} className="text-[12px]">
                      <span className="font-mono text-[11px] text-slate-500">
                        [{line.timestamp}]
                      </span>{' '}
                      <span
                        className={`font-semibold ${
                          line.speaker === 'Agent'
                            ? 'text-indigo-300'
                            : 'text-slate-300'
                        }`}
                      >
                        {line.speaker}:
                      </span>{' '}
                      <span className="text-slate-200">{line.text}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Detection Explanation */}
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Detection Explanation
                </h4>
                <p className="mt-1 text-[12px] leading-relaxed text-slate-300">
                  {selectedIncident.detectionExplanation}
                </p>
              </div>

              {/* Recommended Action */}
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Recommended Reviewer Action
                </h4>
                <p className="mt-1 rounded-md border border-indigo-500/20 bg-indigo-500/[0.05] p-2.5 text-[12px] leading-relaxed text-indigo-200">
                  {selectedIncident.recommendedAction}
                </p>
              </div>

              {/* Simulated Triage Actions */}
              <div className="border-t border-slate-800/80 pt-3.5 space-y-2.5">
                <label className="block">
                  <span className="text-[11px] font-medium text-slate-400">
                    Reviewer Note (optional)
                  </span>
                  <input
                    type="text"
                    value={reviewerNote}
                    onChange={(e) => setReviewerNote(e.target.value)}
                    placeholder="Add triage rationale for audit log..."
                    className="mt-1 h-8 w-full rounded-md border border-slate-800 bg-[#0D1320] px-2.5 text-[12px] text-slate-200 placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none"
                  />
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleAction('Reviewed')}
                    className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/35 bg-indigo-500/15 px-3 py-1.5 text-[12px] font-medium text-indigo-200 hover:bg-indigo-500/25 transition-colors"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Mark as Reviewed
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAction('Resolved')}
                    className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-[12px] font-medium text-emerald-200 hover:bg-emerald-500/25 transition-colors"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Resolve Incident
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAction('Escalated')}
                    className="inline-flex items-center gap-1.5 rounded-md border border-orange-500/35 bg-orange-500/15 px-3 py-1.5 text-[12px] font-medium text-orange-200 hover:bg-orange-500/25 transition-colors"
                  >
                    <AlertOctagon className="h-3.5 w-3.5" />
                    Escalate Incident
                  </button>
                </div>
              </div>

              {/* Audit Trail */}
              <div className="border-t border-slate-800/80 pt-3">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Audit Trail
                </h4>
                <ul className="mt-2 space-y-2">
                  {selectedIncident.auditTrail.map((entry, idx) => (
                    <li
                      key={`${entry.timestamp}-${idx}`}
                      className="flex items-start justify-between gap-2 text-[11px]"
                    >
                      <div>
                        <span className="font-medium text-slate-200">
                          {entry.action}
                        </span>{' '}
                        <span className="text-slate-400">by {entry.actor}</span>
                        {entry.note && (
                          <div className="mt-0.5 text-slate-400">
                            Note: {entry.note}
                          </div>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-slate-500">
                        {entry.timestamp.replace('2026-12-03 ', '')}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>
        ) : (
          <Card className="p-8 text-center text-[13px] text-slate-400">
            <ShieldAlert className="mx-auto h-6 w-6 text-slate-500" />
            <p className="mt-2">Select an incident to inspect details.</p>
          </Card>
        )}
      </div>
    </div>
  );
};
