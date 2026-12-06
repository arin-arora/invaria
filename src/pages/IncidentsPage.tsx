import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Inbox,
  RefreshCw,
  Search,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { useInvaria } from '../context/VoxGuardContext';
import { ReviewStatusBadge, SeverityBadge } from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';
import type { IncidentRecord, ReviewStatus, Severity } from '../types/voxguard';

type StatusFilter = 'all' | 'unresolved' | ReviewStatus;
type SeverityFilter = 'all' | Severity;

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const IncidentsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    loading,
    refreshing,
    backendConnected,
    backendError,
    incidents,
    preferences,
    updateIncidentStatus,
    refreshAll,
  } = useInvaria();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');

  const [assignee, setAssignee] = useState(preferences.operatorActor);
  const [note, setNote] = useState('');
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateSuccess, setUpdateSuccess] = useState<string | null>(null);

  const filteredIncidents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return incidents.filter((inc) => {
      if (statusFilter === 'unresolved' && inc.reviewStatus === 'Resolved') {
        return false;
      }
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'unresolved' &&
        inc.reviewStatus !== statusFilter
      ) {
        return false;
      }
      if (severityFilter !== 'all' && inc.severity !== severityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        inc.incidentId.toLowerCase().includes(q) ||
        inc.callId.toLowerCase().includes(q) ||
        inc.policyName.toLowerCase().includes(q) ||
        inc.policyId.toLowerCase().includes(q) ||
        inc.agentName.toLowerCase().includes(q) ||
        inc.evidence.toLowerCase().includes(q)
      );
    });
  }, [incidents, searchQuery, statusFilter, severityFilter]);

  const requestedId = searchParams.get('selected');

  const selectedIncident = useMemo<IncidentRecord | null>(() => {
    if (incidents.length === 0) return null;
    if (requestedId) {
      const match = incidents.find((i) => i.incidentId === requestedId);
      if (match) return match;
    }
    return filteredIncidents[0] ?? incidents[0];
  }, [incidents, filteredIncidents, requestedId]);

  useEffect(() => {
    setUpdateError(null);
    setUpdateSuccess(null);
    setNote('');
  }, [selectedIncident?.incidentId]);

  const handleTransition = async (targetStatus: ReviewStatus) => {
    if (!selectedIncident) return;
    if (!assignee.trim()) {
      setUpdateError('Please specify a reviewer or assignee.');
      return;
    }
    setUpdating(true);
    setUpdateError(null);
    setUpdateSuccess(null);
    try {
      const updated = await updateIncidentStatus(
        selectedIncident.incidentId,
        targetStatus,
        note,
        assignee.trim(),
      );
      setUpdateSuccess(
        `Incident ${updated.incidentId} updated to "${updated.reviewStatus}".`,
      );
      setNote('');
    } catch (err) {
      setUpdateError(
        err instanceof Error ? err.message : 'Unable to update incident status.',
      );
    } finally {
      setUpdating(false);
    }
  };

  if (loading && incidents.length === 0) {
    return (
      <div className="space-y-4">
        <Card className="h-44 animate-pulse bg-white" />
        <Card className="h-96 animate-pulse bg-white" />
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
                Unable to load compliance incidents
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

  const rowPad = preferences.compactDensity ? 'py-2' : 'py-3';

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64 sm:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Incident ID, Conversation, Policy..."
              aria-label="Search compliance incidents"
              className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-[12px] text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as SeverityFilter)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-blue-500 focus:outline-none"
          >
            <option value="all">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-blue-500 focus:outline-none"
          >
            <option value="all">All statuses</option>
            <option value="unresolved">Unresolved only</option>
            <option value="Open">Open</option>
            <option value="Acknowledged">Acknowledged</option>
            <option value="Under Review">Under Review</option>
            <option value="Reviewed">Reviewed</option>
            <option value="Escalated">Escalated</option>
            <option value="Resolved">Resolved</option>
          </select>
        </div>

        <div className="text-[12px] text-slate-500">
          {filteredIncidents.length} of {incidents.length} incident(s)
        </div>
      </div>

      {/* Ledger + Disposition Split */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader
            title="Compliance incident register"
            subtitle="Select an incident to inspect details or open full transcript investigation"
          />
          {filteredIncidents.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
              <Inbox className="mb-2 h-6 w-6 text-slate-400" />
              <div className="text-[14px] font-medium text-slate-800">
                {incidents.length === 0
                  ? 'No compliance incidents recorded'
                  : 'No incidents match your filters'}
              </div>
              <p className="mt-1 text-[12px] text-slate-500">
                Incidents are generated automatically when an audited
                conversation breaches a policy.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600">
                    <th className="px-4 py-2.5">Incident ID</th>
                    <th className="px-3 py-2.5">Severity</th>
                    <th className="px-3 py-2.5">Policy Violated</th>
                    <th className="px-3 py-2.5">Conversation</th>
                    <th className="px-3 py-2.5">Detected</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredIncidents.map((inc) => {
                    const isSelected =
                      selectedIncident?.incidentId === inc.incidentId;
                    return (
                      <tr
                        key={inc.incidentId}
                        onClick={() =>
                          setSearchParams({ selected: inc.incidentId })
                        }
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td
                          className={`px-4 ${rowPad} font-mono text-[11px] font-medium text-blue-800`}
                        >
                          {inc.incidentId}
                        </td>
                        <td className={`px-3 ${rowPad}`}>
                          <SeverityBadge severity={inc.severity} />
                        </td>
                        <td className={`px-3 ${rowPad}`}>
                          <div className="max-w-[200px] truncate font-medium text-slate-900">
                            {inc.policyName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {inc.violationCategory}
                          </div>
                        </td>
                        <td
                          className={`px-3 ${rowPad} font-mono text-[11px] text-slate-600`}
                        >
                          {inc.callId}
                        </td>
                        <td className={`px-3 ${rowPad} text-slate-500`}>
                          {formatDateTime(inc.detectionTimestamp)}
                        </td>
                        <td className={`px-4 ${rowPad}`}>
                          <ReviewStatusBadge status={inc.reviewStatus} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* Incident Dossier */}
        <Card className="xl:col-span-5">
          <CardHeader
            title="Incident dossier"
            subtitle={
              selectedIncident
                ? `${selectedIncident.incidentId} · ${selectedIncident.agentName}`
                : 'Select an incident row'
            }
            action={
              selectedIncident ? (
                <ReviewStatusBadge status={selectedIncident.reviewStatus} />
              ) : undefined
            }
          />
          {selectedIncident ? (
            <div className="space-y-4 p-5 text-[12px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[14px] font-semibold text-slate-900">
                    {selectedIncident.policyName}
                  </div>
                  <div className="mt-0.5 text-slate-500">
                    {selectedIncident.policyId} ·{' '}
                    {selectedIncident.violationCategory}
                  </div>
                </div>
                <SeverityBadge severity={selectedIncident.severity} />
              </div>

              <Link
                to={`/investigations?callId=${encodeURIComponent(
                  selectedIncident.callId,
                )}&incidentId=${encodeURIComponent(selectedIncident.incidentId)}`}
                className="flex items-center justify-between rounded-md border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-[12px] font-medium text-blue-900 hover:bg-blue-100"
              >
                <span>
                  Open transcript &amp; full investigation (
                  {selectedIncident.callId})
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Recorded evidence
                </div>
                <p className="mt-1 text-slate-800">
                  &ldquo;{selectedIncident.evidence}&rdquo;
                </p>
              </div>

              <div className="space-y-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Policy breach explanation
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-700">
                    {selectedIncident.detectionExplanation}
                  </p>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Recommended action
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-700">
                    {selectedIncident.recommendedAction}
                  </p>
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-700">
                  Disposition &amp; assignment
                </div>

                <label className="block">
                  <span className="text-[11px] text-slate-600">
                    Assigned reviewer / actor
                  </span>
                  <input
                    type="text"
                    value={assignee}
                    onChange={(e) => setAssignee(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-[12px] text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] text-slate-600">
                    Resolution note (optional)
                  </span>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Add audit trail comment..."
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-[12px] text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </label>

                <div className="flex flex-wrap gap-2">
                  {selectedIncident.reviewStatus === 'Open' && (
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => void handleTransition('Acknowledged')}
                      className="rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-[12px] font-medium text-blue-800 hover:bg-blue-100 disabled:opacity-50"
                    >
                      Acknowledge
                    </button>
                  )}

                  {selectedIncident.reviewStatus !== 'Resolved' && (
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => void handleTransition('Resolved')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Mark Resolved
                    </button>
                  )}

                  {selectedIncident.reviewStatus === 'Resolved' && (
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => void handleTransition('Open')}
                      className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      Reopen Incident
                    </button>
                  )}
                </div>

                {updateError && (
                  <div className="flex items-start gap-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{updateError}</span>
                  </div>
                )}

                {updateSuccess && (
                  <div className="flex items-start gap-2 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{updateSuccess}</span>
                  </div>
                )}
              </div>

              <div className="border-t border-slate-200 pt-3">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <Clock className="h-3.5 w-3.5" /> Audit history
                </div>
                <ul className="space-y-1.5">
                  {selectedIncident.auditTrail.map((entry, idx) => (
                    <li
                      key={`${entry.timestamp}-${idx}`}
                      className="rounded border border-slate-200 bg-slate-50 px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-900">
                          {entry.action}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {formatDateTime(entry.timestamp)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-600">
                        Actor: {entry.actor}
                      </div>
                      {entry.note && (
                        <div className="mt-1 text-slate-700">{entry.note}</div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="px-5 py-14 text-center text-[13px] text-slate-500">
              Select an incident from the table to inspect details.
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
