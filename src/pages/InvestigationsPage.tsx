import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Headset,
  Inbox,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User,
  WifiOff,
} from 'lucide-react';
import { useInvaria } from '../context/VoxGuardContext';
import {
  AuditResultBadge,
  ReviewStatusBadge,
  SeverityBadge,
} from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';
import type { ReviewStatus } from '../types/voxguard';

const STATUS_TRANSITION_OPTIONS: ReviewStatus[] = [
  'Acknowledged',
  'Under Review',
  'Reviewed',
  'Escalated',
  'Resolved',
  'Open',
];

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function extractEvidenceNeedle(evidence?: string | null): string | null {
  if (!evidence) return null;
  const matchedClause = evidence.match(/\(matched\s+"([^"]+)"\)/i);
  if (matchedClause?.[1]) return matchedClause[1];
  const segmentQuoted = evidence.match(/^Segment\s+\[[^\]]+\]:\s+"(.+)"$/i);
  if (segmentQuoted?.[1]) return segmentQuoted[1];
  return evidence;
}

function renderHighlightedText(
  text: string,
  evidence?: string | null,
  severity?: string | null,
): React.ReactNode {
  const needle = extractEvidenceNeedle(evidence);
  if (!needle) return text;
  const idx = text.toLowerCase().indexOf(needle.toLowerCase());
  if (idx === -1) return text;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + needle.length);
  const after = text.slice(idx + needle.length);
  const markClass =
    severity === 'critical' || severity === 'high'
      ? 'rounded bg-red-100 px-1 py-0.5 font-medium text-red-900 underline decoration-red-400'
      : 'rounded bg-amber-100 px-1 py-0.5 font-medium text-amber-900 underline decoration-amber-500';
  return (
    <>
      {before}
      <mark className={markClass}>{match}</mark>
      {after}
    </>
  );
}

export const InvestigationsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    loading,
    refreshing,
    backendConnected,
    backendError,
    conversations,
    incidents,
    policies,
    preferences,
    updateIncidentStatus,
    refreshAll,
  } = useInvaria();

  const [onlyViolations, setOnlyViolations] = useState(false);
  const [focusedSegmentId, setFocusedSegmentId] = useState<string | null>(null);
  const [assignee, setAssignee] = useState(preferences.operatorActor);
  const [selectedStatus, setSelectedStatus] =
    useState<ReviewStatus>('Acknowledged');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const segmentRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const policyNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of policies) {
      map.set(p.invariantId, p.name);
      map.set(p.policyId, p.name);
    }
    return map;
  }, [policies]);

  const selectableConversations = useMemo(() => {
    if (!onlyViolations) return conversations;
    return conversations.filter((c) => c.findings.length > 0);
  }, [conversations, onlyViolations]);

  const requestedCallId = searchParams.get('callId');
  const requestedIncidentId = searchParams.get('incidentId');

  const activeConversation = useMemo(() => {
    if (conversations.length === 0) return null;
    if (requestedCallId) {
      const byCall = conversations.find((c) => c.callId === requestedCallId);
      if (byCall) return byCall;
    }
    if (requestedIncidentId) {
      const inc = incidents.find((i) => i.incidentId === requestedIncidentId);
      if (inc) {
        const byIncCall = conversations.find((c) => c.callId === inc.callId);
        if (byIncCall) return byIncCall;
      }
    }
    return (
      selectableConversations[0] ??
      conversations.find((c) => c.findings.length > 0) ??
      conversations[0]
    );
  }, [
    conversations,
    selectableConversations,
    incidents,
    requestedCallId,
    requestedIncidentId,
  ]);

  const linkedIncidents = useMemo(() => {
    if (!activeConversation) return [];
    return incidents.filter((i) => i.callId === activeConversation.callId);
  }, [incidents, activeConversation]);

  const activeIncident = useMemo(() => {
    if (linkedIncidents.length === 0) return null;
    if (requestedIncidentId) {
      const match = linkedIncidents.find(
        (i) => i.incidentId === requestedIncidentId,
      );
      if (match) return match;
    }
    return (
      linkedIncidents.find((i) => i.reviewStatus !== 'Resolved') ??
      linkedIncidents[0]
    );
  }, [linkedIncidents, requestedIncidentId]);

  useEffect(() => {
    setFocusedSegmentId(null);
    setActionError(null);
    setActionSuccess(null);
    setNote('');
    if (activeIncident) {
      setSelectedStatus(
        activeIncident.reviewStatus === 'Open' ? 'Acknowledged' : 'Resolved',
      );
    }
  }, [activeConversation?.callId, activeIncident?.incidentId]);

  const jumpToSegment = (segmentId?: string | null) => {
    if (!segmentId) return;
    setFocusedSegmentId(segmentId);
    const el = segmentRefs.current[segmentId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleApplyStatus = async (targetStatus: ReviewStatus) => {
    if (!activeIncident) return;
    if (!assignee.trim()) {
      setActionError('Please enter the assigned reviewer or compliance actor.');
      return;
    }
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const updated = await updateIncidentStatus(
        activeIncident.incidentId,
        targetStatus,
        note,
        assignee.trim(),
      );
      setActionSuccess(
        `Incident ${updated.incidentId} updated to "${updated.reviewStatus}" by ${assignee.trim()}.`,
      );
      setNote('');
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Failed to update compliance incident.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && conversations.length === 0) {
    return (
      <div className="space-y-4">
        <Card className="h-24 animate-pulse bg-white" />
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
                Unable to load investigation workbench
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

  if (!activeConversation) {
    return (
      <Card className="px-6 py-16 text-center">
        <Inbox className="mx-auto mb-2.5 h-7 w-7 text-slate-400" />
        <h2 className="text-[15px] font-semibold text-slate-900">
          No conversations available for investigation
        </h2>
        <p className="mt-1 text-[13px] text-slate-500">
          Submit a conversation from Overview or Conversation Audits to review
          transcripts, evidence, and compliance incidents.
        </p>
        <Link
          to="/audits"
          className="mt-4 inline-flex items-center rounded-md bg-[#0F2942] px-4 py-2 text-[12px] font-medium text-white hover:bg-[#173B5E]"
        >
          Go to Conversation Audits
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Case Selection Bar */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-[12px] font-medium text-slate-700">
              <span>Case File:</span>
              <select
                aria-label="Select conversation for investigation"
                value={activeConversation.callId}
                onChange={(e) => setSearchParams({ callId: e.target.value })}
                className="h-9 rounded-md border border-slate-200 bg-white px-3 font-mono text-[12px] text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                {(selectableConversations.length > 0
                  ? selectableConversations
                  : conversations
                ).map((c) => (
                  <option key={c.callId} value={c.callId}>
                    {c.callId} · {c.agentName} ({c.findings.length} violation
                    {c.findings.length === 1 ? '' : 's'})
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-slate-700">
              <input
                type="checkbox"
                checked={onlyViolations}
                onChange={(e) => setOnlyViolations(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 accent-[#0F2942]"
              />
              Show flagged audits only
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-[12px]">
            <AuditResultBadge
              complianceStatus={activeConversation.complianceStatus}
            />
            <span className="text-slate-500">
              Reviewed {formatDateTime(activeConversation.startedAt)}
            </span>
          </div>
        </div>
      </Card>

      {/* Main Investigation Workspace */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Transcript & Evidence */}
        <div className="xl:col-span-7 space-y-5">
          <Card>
            <CardHeader
              title="Conversation transcript & evidence"
              subtitle={`Agent: ${activeConversation.agentName} (${activeConversation.agentId}) · Workflow: ${activeConversation.workflow}`}
              action={
                <SeverityBadge severity={activeConversation.overallSeverity} />
              }
            />
            <div className="max-h-[540px] space-y-3 overflow-y-auto p-5">
              {activeConversation.transcript.map((seg) => {
                const isCustomer = seg.speaker === 'Caller';
                const hasIssue = seg.classification !== 'normal';
                const isCritical = seg.classification === 'critical';
                const isFocused = focusedSegmentId === seg.id;

                return (
                  <div
                    key={seg.id}
                    ref={(el) => {
                      segmentRefs.current[seg.id] = el;
                    }}
                    className={`rounded-md border p-4 transition-all ${
                      isFocused
                        ? 'ring-2 ring-blue-500 border-blue-400 bg-blue-50/70'
                        : isCritical
                          ? 'border-red-200 bg-red-50/50'
                          : hasIssue
                            ? 'border-amber-200 bg-amber-50/60'
                            : isCustomer
                              ? 'border-slate-200 bg-slate-50'
                              : 'border-blue-100 bg-blue-50/35'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded ${
                            isCustomer
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-blue-100 text-[#0F2942]'
                          }`}
                        >
                          {isCustomer ? (
                            <User className="h-3.5 w-3.5" />
                          ) : (
                            <Headset className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <span className="text-[12px] font-semibold text-slate-900">
                          {isCustomer ? 'Customer' : 'Representative / Agent'}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {seg.id} · {seg.timestamp}
                        </span>
                      </div>

                      {hasIssue && seg.severity && (
                        <SeverityBadge severity={seg.severity} />
                      )}
                    </div>

                    <p className="mt-2.5 text-[13px] leading-relaxed text-slate-800">
                      {renderHighlightedText(
                        seg.text,
                        seg.evidence,
                        seg.severity,
                      )}
                    </p>

                    {hasIssue && seg.explanation && (
                      <div className="mt-3 rounded border border-slate-200 bg-white px-3 py-2 text-[12px] text-slate-700">
                        <span className="font-semibold text-slate-900">
                          Policy finding ({seg.policyName ?? seg.policyId}):{' '}
                        </span>
                        {seg.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Detected Policy Violations */}
          <Card>
            <CardHeader
              title="Detected policy violations"
              subtitle={
                activeConversation.findings.length === 0
                  ? 'Zero policy rules were violated in this conversation'
                  : `${activeConversation.findings.length} breach finding(s) recorded`
              }
            />
            <div className="p-5">
              {activeConversation.findings.length === 0 ? (
                <div className="flex items-center gap-3 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    All active compliance rules passed for this transcript.
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeConversation.findings.map((finding) => {
                    const ruleLabel =
                      policyNameMap.get(finding.policyOrInvariantId) ??
                      finding.category ??
                      finding.policyOrInvariantId;
                    const matchingInc = linkedIncidents.find(
                      (i) => i.findingId === finding.findingId,
                    );
                    return (
                      <div
                        key={finding.findingId}
                        className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="text-[13px] font-semibold text-slate-900">
                              {ruleLabel}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {finding.category ?? 'Compliance Rule'} ·{' '}
                              <span className="font-mono">
                                {finding.policyOrInvariantId}
                              </span>
                            </div>
                          </div>
                          <SeverityBadge severity={finding.severity} />
                        </div>

                        <p className="text-[12px] leading-relaxed text-slate-700">
                          {finding.explanation}
                        </p>

                        <div className="rounded border border-slate-200 bg-white px-3 py-2 text-[12px] text-slate-800">
                          <span className="font-medium text-slate-500">
                            Evidence:{' '}
                          </span>
                          &ldquo;{finding.evidence}&rdquo;
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[12px]">
                          {finding.segmentId ? (
                            <button
                              type="button"
                              onClick={() => jumpToSegment(finding.segmentId)}
                              className="font-medium text-blue-700 hover:text-blue-800"
                            >
                              Locate turn in transcript →
                            </button>
                          ) : (
                            <span className="text-slate-500">
                              Call-level check
                            </span>
                          )}

                          {matchingInc && (
                            <button
                              type="button"
                              onClick={() =>
                                setSearchParams({
                                  callId: activeConversation.callId,
                                  incidentId: matchingInc.incidentId,
                                })
                              }
                              className="inline-flex items-center gap-1.5 font-medium text-slate-800 hover:text-blue-700"
                            >
                              <span className="font-mono text-[11px]">
                                {matchingInc.incidentId}
                              </span>
                              <ReviewStatusBadge
                                status={matchingInc.reviewStatus}
                              />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Incident Assignment, Review & Resolution */}
        <div className="xl:col-span-5 space-y-5">
          <Card>
            <CardHeader
              title="Incident investigation & resolution"
              subtitle={
                activeIncident
                  ? `${activeIncident.incidentId} · ${activeIncident.policyId}`
                  : 'No incident generated for this audit'
              }
              action={
                activeIncident ? (
                  <ReviewStatusBadge status={activeIncident.reviewStatus} />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                )
              }
            />

            {!activeIncident ? (
              <div className="p-6 text-center text-[13px] text-slate-500">
                <ShieldAlert className="mx-auto mb-2 h-6 w-6 text-slate-400" />
                No compliance incident exists for this conversation.
              </div>
            ) : (
              <div className="space-y-4 p-5 text-[12px]">
                {linkedIncidents.length > 1 && (
                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-600">
                      Select incident ({linkedIncidents.length} linked to call)
                    </span>
                    <select
                      value={activeIncident.incidentId}
                      onChange={(e) =>
                        setSearchParams({
                          callId: activeConversation.callId,
                          incidentId: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[12px] text-slate-900 focus:border-blue-500 focus:outline-none"
                    >
                      {linkedIncidents.map((inc) => (
                        <option key={inc.incidentId} value={inc.incidentId}>
                          {inc.incidentId} · {inc.policyName} ({inc.reviewStatus})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {activeIncident.policyName}
                    </span>
                    <SeverityBadge severity={activeIncident.severity} />
                  </div>
                  <p className="leading-relaxed text-slate-700">
                    {activeIncident.detectionExplanation}
                  </p>
                  <div className="border-t border-slate-200 pt-2">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Recommended remediation
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-800">
                      {activeIncident.recommendedAction}
                    </p>
                  </div>
                </div>

                {/* Compliance Disposition */}
                <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-700">
                    Case disposition &amp; assignment
                  </div>

                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-600">
                      Assigned reviewer / actor
                    </span>
                    <input
                      type="text"
                      value={assignee}
                      onChange={(e) => setAssignee(e.target.value)}
                      placeholder="reviewer@company.com"
                      className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-[12px] text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-600">
                      Audit note (optional)
                    </span>
                    <textarea
                      rows={2}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Document findings, root cause, or remediation steps..."
                      className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-[12px] text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  <div className="flex flex-wrap gap-2">
                    {activeIncident.reviewStatus === 'Open' && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleApplyStatus('Acknowledged')}
                        className="rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-[12px] font-medium text-blue-800 hover:bg-blue-100 disabled:opacity-50"
                      >
                        Acknowledge &amp; Assign
                      </button>
                    )}

                    {activeIncident.reviewStatus !== 'Resolved' && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleApplyStatus('Resolved')}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Mark Resolved
                      </button>
                    )}
                  </div>

                  {/* Specific Status Selector */}
                  <div className="flex items-center gap-2 border-t border-slate-200 pt-3">
                    <select
                      aria-label="Set specific incident status"
                      value={selectedStatus}
                      onChange={(e) =>
                        setSelectedStatus(e.target.value as ReviewStatus)
                      }
                      className="h-8 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-[12px] text-slate-900 focus:border-blue-500 focus:outline-none"
                    >
                      {STATUS_TRANSITION_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleApplyStatus(selectedStatus)}
                      className="h-8 rounded-md border border-slate-200 bg-white px-3 text-[12px] font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                    >
                      {submitting ? 'Updating...' : 'Apply Status'}
                    </button>
                  </div>

                  {actionError && (
                    <div className="flex items-start gap-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{actionError}</span>
                    </div>
                  )}

                  {actionSuccess && (
                    <div className="flex items-start gap-2 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-800">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{actionSuccess}</span>
                    </div>
                  )}
                </div>

                {/* Audit Log */}
                <div className="border-t border-slate-200 pt-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <Clock className="h-3.5 w-3.5" /> Audit trail
                  </div>
                  <ul className="space-y-2">
                    {activeIncident.auditTrail.map((entry, idx) => (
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
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
