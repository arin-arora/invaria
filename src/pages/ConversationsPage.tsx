import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  FilePlus2,
  Headset,
  Inbox,
  RefreshCw,
  Search,
  User,
  WifiOff,
} from 'lucide-react';
import { useInvaria } from '../context/VoxGuardContext';
import { AuditResultBadge, SeverityBadge } from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';
import { EvaluateConversationModal } from '../components/modals/EvaluateConversationModal';
import type { ConversationRecord } from '../types/voxguard';

type ResultFilter = 'all' | ConversationRecord['complianceStatus'];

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

export const ConversationsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    loading,
    refreshing,
    backendConnected,
    backendError,
    conversations,
    preferences,
    refreshAll,
  } = useInvaria();

  const [searchQuery, setSearchQuery] = useState('');
  const [resultFilter, setResultFilter] = useState<ResultFilter>('all');
  const [auditModalOpen, setAuditModalOpen] = useState(false);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      if (resultFilter !== 'all' && c.complianceStatus !== resultFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.callId.toLowerCase().includes(q) ||
        c.agentName.toLowerCase().includes(q) ||
        c.agentId.toLowerCase().includes(q) ||
        c.workflow.toLowerCase().includes(q)
      );
    });
  }, [conversations, searchQuery, resultFilter]);

  const requestedCallId = searchParams.get('callId');

  const selectedConversation = useMemo(() => {
    if (conversations.length === 0) return null;
    if (requestedCallId) {
      const exact = conversations.find((c) => c.callId === requestedCallId);
      if (exact) return exact;
    }
    return filteredConversations[0] ?? conversations[0];
  }, [conversations, filteredConversations, requestedCallId]);

  if (loading && conversations.length === 0) {
    return (
      <div className="space-y-4">
        <Card className="h-64 animate-pulse bg-white" />
        <Card className="h-64 animate-pulse bg-white" />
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
                Unable to load conversation audits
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
      {/* Filter & Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64 sm:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Conversation ID, agent, workflow..."
              aria-label="Search conversation audits"
              className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-[12px] text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by compliance status"
            className="inline-flex rounded-md border border-slate-200 bg-white p-0.5"
          >
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'Compliant', label: 'Compliant' },
                { key: 'Flagged', label: 'Flagged' },
                { key: 'Violation Confirmed', label: 'Breach Confirmed' },
              ] as { key: ResultFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setResultFilter(opt.key)}
                className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
                  resultFilter === opt.key
                    ? 'bg-[#0F2942] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAuditModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3.5 py-2 text-[12px] font-medium text-white hover:bg-[#173B5E]"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          Evaluate Conversation
        </button>
      </div>

      {/* Prominent Audit Ledger Table */}
      <Card>
        <CardHeader
          title="Conversation audit register"
          subtitle={`${filteredConversations.length} of ${conversations.length} audited conversation(s)`}
        />
        {filteredConversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-12 text-center">
            <Inbox className="mb-2 h-6 w-6 text-slate-400" />
            <p className="text-[14px] font-medium text-slate-800">
              {conversations.length === 0
                ? 'No conversation audits recorded'
                : 'No audits match the current filters'}
            </p>
            <p className="mt-1 text-[12px] text-slate-500">
              {conversations.length === 0
                ? 'Submit a conversation transcript to evaluate compliance policies.'
                : 'Clear search text or reset the compliance status filter.'}
            </p>
            {conversations.length === 0 && (
              <button
                type="button"
                onClick={() => setAuditModalOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3.5 py-2 text-[12px] font-medium text-white hover:bg-[#173B5E]"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                Submit first audit
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600">
                  <th className="px-5 py-2.5">Conversation ID</th>
                  <th className="px-4 py-2.5">Agent</th>
                  <th className="px-4 py-2.5">Workflow</th>
                  <th className="px-4 py-2.5">Audit Date</th>
                  <th className="px-4 py-2.5 text-right">Turns</th>
                  <th className="px-4 py-2.5">Compliance Status</th>
                  <th className="px-4 py-2.5 text-right">Violations</th>
                  <th className="px-5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredConversations.map((conv) => {
                  const isSelected = selectedConversation?.callId === conv.callId;
                  return (
                    <tr
                      key={conv.callId}
                      onClick={() => setSearchParams({ callId: conv.callId })}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td
                        className={`px-5 ${rowPad} font-mono text-[11px] font-medium text-blue-800`}
                      >
                        {conv.callId}
                      </td>
                      <td className={`px-4 ${rowPad} text-slate-900`}>
                        <div>{conv.agentName}</div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {conv.agentId}
                        </div>
                      </td>
                      <td className={`px-4 ${rowPad} text-slate-600`}>
                        {conv.workflow}
                      </td>
                      <td className={`px-4 ${rowPad} text-slate-500`}>
                        {formatDateTime(conv.startedAt)}
                      </td>
                      <td
                        className={`px-4 ${rowPad} text-right tabular-nums text-slate-700`}
                      >
                        {conv.transcript.length}
                      </td>
                      <td className={`px-4 ${rowPad}`}>
                        <AuditResultBadge
                          complianceStatus={conv.complianceStatus}
                        />
                      </td>
                      <td
                        className={`px-4 ${rowPad} text-right font-mono tabular-nums font-semibold text-slate-900`}
                      >
                        {conv.findings.length}
                      </td>
                      <td className={`px-5 ${rowPad} text-right`}>
                        <Link
                          to={`/investigations?callId=${encodeURIComponent(
                            conv.callId,
                          )}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Investigate
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Selected Audit Transcript Preview */}
      {selectedConversation && (
        <Card>
          <CardHeader
            title={`Audit transcript preview — ${selectedConversation.callId}`}
            subtitle={`${selectedConversation.agentName} · ${selectedConversation.workflow} · ${selectedConversation.findings.length} violation(s)`}
            action={
              <div className="flex items-center gap-2.5">
                <SeverityBadge severity={selectedConversation.overallSeverity} />
                <Link
                  to={`/investigations?callId=${encodeURIComponent(
                    selectedConversation.callId,
                  )}`}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#173B5E]"
                >
                  Open Investigation Workbench
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            }
          />
          <div className="space-y-2.5 p-5">
            {selectedConversation.transcript.map((seg) => {
              const isCustomer = seg.speaker === 'Caller';
              const flagged = seg.classification !== 'normal';
              return (
                <div
                  key={seg.id}
                  className={`rounded-md border p-3.5 ${
                    flagged
                      ? 'border-amber-200 bg-amber-50/70'
                      : isCustomer
                        ? 'border-slate-200 bg-slate-50'
                        : 'border-blue-100 bg-blue-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <div className="flex items-center gap-2 font-medium text-slate-800">
                      {isCustomer ? (
                        <User className="h-3.5 w-3.5 text-slate-500" />
                      ) : (
                        <Headset className="h-3.5 w-3.5 text-blue-700" />
                      )}
                      <span>{isCustomer ? 'Customer' : 'Agent'}</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {seg.timestamp}
                      </span>
                    </div>
                    {flagged && seg.severity && (
                      <SeverityBadge severity={seg.severity} />
                    )}
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-slate-800">
                    {seg.text}
                  </p>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <EvaluateConversationModal
        open={auditModalOpen}
        onClose={() => setAuditModalOpen(false)}
        onEvaluated={(record) => {
          setSearchParams({ callId: record.callId });
        }}
      />
    </div>
  );
};
