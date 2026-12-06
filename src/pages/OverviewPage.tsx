import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FileWarning,
  Info,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { useInvaria } from '../context/VoxGuardContext';
import {
  AuditResultBadge,
  Badge,
  ReviewStatusBadge,
  SeverityBadge,
} from '../components/ui/Badge';
import { Card, CardHeader, MetricCard } from '../components/ui/Card';
import { ViolationDonutChart } from '../components/charts/ViolationDonutChart';
import { InteractiveAnalyticsChart } from '../components/charts/InteractiveAnalyticsChart';
import { EvaluateConversationModal } from '../components/modals/EvaluateConversationModal';
import type { DateRangeKey } from '../types/voxguard';

const RANGE_OPTIONS: { key: DateRangeKey; label: string }[] = [
  { key: '24h', label: '24h' },
  { key: '7d', label: '7d' },
  { key: '30d', label: '30d' },
  { key: '90d', label: '90d' },
  { key: 'all', label: 'All time' },
];

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const OverviewPage: React.FC = () => {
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
    refreshAll,
  } = useInvaria();

  const [auditModalOpen, setAuditModalOpen] = useState(false);

  const turnsByCallId = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of conversations) {
      map.set(c.callId, c.transcript.length);
    }
    return map;
  }, [conversations]);

  const unresolvedQueue = useMemo(
    () => incidents.filter((inc) => inc.reviewStatus !== 'Resolved'),
    [incidents],
  );

  const refreshKey =
    (analyticsSummary?.totalEvaluations ?? 0) +
    (analyticsSummary?.totalFindings ?? 0) +
    incidents.length;

  if (loading && !analyticsSummary) {
    return (
      <div className="space-y-5">
        <Card className="h-24 animate-pulse bg-white" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <Card key={idx} className="h-28 animate-pulse bg-white" />
          ))}
        </div>
      </div>
    );
  }

  if (!backendConnected) {
    return (
      <Card className="border-red-200 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-700">
              <WifiOff className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900">
                Compliance Audit Service Unavailable
              </h2>
              <p className="mt-1 text-[13px] text-slate-600">
                {backendError ??
                  'Unable to reach the backend compliance API. Start the FastAPI server to load persisted audits and incidents.'}
              </p>
              <p className="mt-3 text-[12px] text-slate-500">
                Start command:{' '}
                <code className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-slate-800">
                  cd backend &amp;&amp; uvicorn app.main:app --port 8000
                </code>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={refreshing}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#0F2942] px-4 py-2 text-[12px] font-medium text-white hover:bg-[#173B5E] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            Retry Connection
          </button>
        </div>
      </Card>
    );
  }

  const summary = analyticsSummary;
  const totalConversations = summary?.totalConversations ?? 0;
  const compliantConversations = summary?.compliantConversations ?? 0;
  const flaggedConversations = summary?.flaggedConversations ?? 0;
  const totalFindings = summary?.totalFindings ?? 0;
  const totalIncidents = summary?.totalIncidents ?? 0;
  const openOnlyCount = summary?.openIncidents ?? 0;
  const resolvedCount = summary?.incidentStatusBreakdown['Resolved'] ?? 0;
  const unresolvedCount = Math.max(0, totalIncidents - resolvedCount);

  const unresolvedCriticalCount = unresolvedQueue.filter(
    (inc) => inc.severity === 'critical',
  ).length;

  let posture: {
    badge: string;
    tone: 'neutral' | 'critical' | 'warning' | 'success';
    headline: string;
    detail: string;
    ctaLabel: string;
    ctaTo: string;
  };

  if (totalConversations === 0) {
    posture = {
      badge: 'Insufficient audit data',
      tone: 'neutral',
      headline: 'No conversation audits recorded in this reporting window.',
      detail:
        'Submit a customer–agent transcript to verify policy compliance and establish a baseline.',
      ctaLabel: 'Go to Conversation Audits',
      ctaTo: '/audits',
    };
  } else if (
    unresolvedCriticalCount > 0 ||
    (unresolvedCount > 0 && (summary?.criticalIncidents ?? 0) > 0)
  ) {
    posture = {
      badge: 'Critical compliance risk',
      tone: 'critical',
      headline: `${Math.max(
        unresolvedCriticalCount,
        1,
      )} critical compliance incident(s) remain unresolved.`,
      detail:
        'Immediate investigation is recommended to review evidence and record remediation.',
      ctaLabel: 'Open Investigations',
      ctaTo: '/investigations',
    };
  } else if (unresolvedCount > 0 || flaggedConversations > 0) {
    posture = {
      badge: 'Review required',
      tone: 'warning',
      headline: `${unresolvedCount || flaggedConversations} policy incident(s) require compliance review.`,
      detail:
        'Unresolved incidents should be inspected, acknowledged, and closed once remediated.',
      ctaLabel: 'Review Incident Queue',
      ctaTo: '/incidents',
    };
  } else {
    posture = {
      badge: 'No violations detected',
      tone: 'success',
      headline: `All ${totalConversations} reviewed conversation${
        totalConversations === 1 ? '' : 's'
      } passed active compliance policies.`,
      detail:
        'Zero policy violations or open incidents were found during this reporting period.',
      ctaLabel: 'View Audit Ledger',
      ctaTo: '/audits',
    };
  }

  const hasComplianceRate = totalConversations > 0;
  const complianceRatePct = hasComplianceRate
    ? Math.round((compliantConversations / totalConversations) * 1000) / 10
    : null;

  const postureIcon =
    posture.tone === 'critical' ? (
      <AlertCircle className="h-5 w-5 text-red-600" />
    ) : posture.tone === 'warning' ? (
      <AlertTriangle className="h-5 w-5 text-amber-600" />
    ) : posture.tone === 'success' ? (
      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
    ) : (
      <Info className="h-5 w-5 text-slate-500" />
    );

  const recentAudits = summary?.recentEvaluations ?? [];

  return (
    <div className="space-y-5">
      {/* Header + Reporting Window */}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="text-[20px] font-semibold tracking-tight text-slate-900">
            Compliance &amp; Audit Summary
          </h2>
          <p className="mt-0.5 text-[13px] text-slate-500">
            Operational overview of reviewed conversations, policy breaches,
            and unresolved compliance incidents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Reporting window"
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

          <button
            type="button"
            onClick={() => setAuditModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3.5 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#173B5E]"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            Evaluate Conversation
          </button>
        </div>
      </div>

      {/* Compliance Posture Banner */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 shrink-0">{postureIcon}</div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={posture.tone} dot>
                  {posture.badge}
                </Badge>
                <span className="text-[12px] text-slate-500">
                  {totalConversations === 0
                    ? 'Awaiting conversation submissions'
                    : `${totalConversations} unique conversation${
                        totalConversations === 1 ? '' : 's'
                      } audited`}
                </span>
              </div>
              <div className="mt-1.5 text-[14px] font-semibold text-slate-900">
                {posture.headline}
              </div>
              <p className="mt-0.5 text-[12px] text-slate-600">
                {posture.detail}
              </p>
            </div>
          </div>

          <Link
            to={posture.ctaTo}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2 text-[12px] font-medium text-slate-800 hover:bg-slate-100"
          >
            {posture.ctaLabel}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </Card>

      {/* Four Primary Compliance Metrics */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Conversations reviewed"
          value={String(totalConversations)}
          detail={
            totalConversations === 0
              ? 'No audited conversations yet'
              : `${compliantConversations} compliant · ${flaggedConversations} flagged`
          }
          icon={ClipboardCheck}
          tone="info"
          helpText="Total unique customer–agent conversations evaluated in the selected reporting window."
        />

        <MetricCard
          label="Policy violations detected"
          value={String(totalFindings)}
          detail={
            totalFindings === 0
              ? 'Zero policy breaches logged'
              : `Across ${flaggedConversations} non-compliant conversation${
                  flaggedConversations === 1 ? '' : 's'
                }`
          }
          icon={ShieldAlert}
          tone={totalFindings > 0 ? 'warning' : 'neutral'}
          helpText="Total individual policy rule breaches detected across audited transcripts."
        />

        <MetricCard
          label="Unresolved incidents"
          value={String(unresolvedCount)}
          detail={
            totalIncidents === 0
              ? 'No compliance incidents logged'
              : `${openOnlyCount} Open · ${totalIncidents} total incidents`
          }
          icon={FileWarning}
          tone={unresolvedCount > 0 ? 'critical' : 'success'}
          helpText="Incidents awaiting acknowledgment, review, or closure (excluding Resolved incidents)."
        />

        <MetricCard
          label="Compliance rate"
          value={
            complianceRatePct !== null
              ? `${complianceRatePct.toFixed(1)}%`
              : 'Insufficient data'
          }
          detail={
            complianceRatePct !== null
              ? `${compliantConversations} of ${totalConversations} conversations compliant`
              : 'Requires at least 1 reviewed conversation'
          }
          icon={ShieldCheck}
          tone={
            complianceRatePct === null
              ? 'neutral'
              : complianceRatePct >= 90
                ? 'success'
                : 'warning'
          }
          helpText="Calculated as: (unique conversations with zero violations ÷ total unique conversations reviewed) × 100."
        />
      </section>

      {/* Balanced Analytics Row: Interactive Two-Axis Line Graph + Violation Donut */}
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
            summary={summary}
            refreshKey={refreshKey}
          />
        </div>
      </section>

      {/* Unresolved Incident Queue & Recent Audits */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-6">
          <CardHeader
            title="Unresolved incident queue"
            subtitle="Violations awaiting investigation, acknowledgment, or closure"
            action={
              <Link
                to="/incidents"
                className="inline-flex items-center gap-1 text-[12px] font-medium text-blue-700 hover:text-blue-800"
              >
                All incidents <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          {unresolvedQueue.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-[13px] font-medium text-slate-700">
                No unresolved compliance incidents
              </p>
              <p className="mt-1 text-[12px] text-slate-500">
                All logged incidents have been resolved or none have been
                triggered yet.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600">
                    <th className="px-4 py-2.5">Severity</th>
                    <th className="px-3 py-2.5">Policy Violated</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {unresolvedQueue.slice(0, 6).map((inc) => (
                    <tr key={inc.incidentId} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <SeverityBadge severity={inc.severity} />
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-900">
                          {inc.policyName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {inc.callId} · {formatDate(inc.detectionTimestamp)}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <ReviewStatusBadge status={inc.reviewStatus} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/investigations?callId=${encodeURIComponent(
                            inc.callId,
                          )}&incidentId=${encodeURIComponent(inc.incidentId)}`}
                          className="inline-flex items-center rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Investigate
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="xl:col-span-6">
          <CardHeader
            title="Recent conversation audits"
            subtitle="Latest reviewed customer–agent interactions"
            action={
              <Link
                to="/audits"
                className="inline-flex items-center gap-1 text-[12px] font-medium text-blue-700 hover:text-blue-800"
              >
                All audits <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          {recentAudits.length === 0 ? (
            <div className="px-5 py-10 text-center text-[13px] text-slate-500">
              No conversations reviewed yet. Click{' '}
              <button
                type="button"
                onClick={() => setAuditModalOpen(true)}
                className="font-medium text-blue-700 hover:underline"
              >
                Evaluate Conversation
              </button>{' '}
              to submit an audit.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600">
                    <th className="px-4 py-2.5">Conversation</th>
                    <th className="px-3 py-2.5">Agent</th>
                    <th className="px-3 py-2.5 text-right">Turns</th>
                    <th className="px-3 py-2.5">Compliance</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentAudits.map((conv) => (
                    <tr
                      key={`${conv.callId}-${conv.evaluatedAt}`}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-4 py-3">
                        <div className="font-mono text-[11px] font-medium text-blue-800">
                          {conv.callId}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatDate(conv.evaluatedAt)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-800">
                        <div className="max-w-[130px] truncate">
                          {conv.agentName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {conv.findingsCount} violation
                          {conv.findingsCount === 1 ? '' : 's'}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-600">
                        {turnsByCallId.get(conv.callId) ?? '—'}
                      </td>
                      <td className="px-3 py-3">
                        <AuditResultBadge
                          complianceStatus={conv.complianceStatus}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/investigations?callId=${encodeURIComponent(
                            conv.callId,
                          )}`}
                          className="text-[11px] font-medium text-blue-700 hover:underline"
                        >
                          Investigate →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>

      <EvaluateConversationModal
        open={auditModalOpen}
        onClose={() => setAuditModalOpen(false)}
      />
    </div>
  );
};
