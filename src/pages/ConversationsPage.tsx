import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  Search,
  ShieldAlert,
  User,
  XCircle,
} from 'lucide-react';
import { useInvaria } from '../context/VoxGuardContext';
import type { TranscriptSegmentSeverity } from '../types/voxguard';
import { Badge, SeverityBadge } from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

const SEGMENT_STYLES: Record<TranscriptSegmentSeverity, string> = {
  normal: 'border-slate-800/80 bg-[#0D1320]',
  warning: 'border-amber-500/40 border-l-2 border-l-amber-400 bg-amber-500/[0.06]',
  critical: 'border-red-500/45 border-l-2 border-l-red-500 bg-red-500/[0.07]',
};

export const ConversationsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { conversations, incidents } = useInvaria();

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'violations' | 'compliant'>('all');
  const [focusedSegmentId, setFocusedSegmentId] = useState<string | null>(null);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filterMode === 'violations' && c.violations.length === 0) return false;
      if (filterMode === 'compliant' && c.violations.length > 0) return false;
      if (!q) return true;
      return (
        c.callId.toLowerCase().includes(q) ||
        c.agentId.toLowerCase().includes(q) ||
        c.agentName.toLowerCase().includes(q) ||
        c.workflow.toLowerCase().includes(q) ||
        c.transcript.some((seg) => seg.text.toLowerCase().includes(q)) ||
        c.violations.some((v) => v.category.toLowerCase().includes(q))
      );
    });
  }, [conversations, search, filterMode]);

  const paramCallId = searchParams.get('callId');
  const selectedConversation = useMemo(() => {
    if (paramCallId) {
      const exact = conversations.find((c) => c.callId === paramCallId);
      if (exact) return exact;
    }
    return filteredConversations[0] ?? conversations[0] ?? null;
  }, [paramCallId, conversations, filteredConversations]);

  useEffect(() => {
    setFocusedSegmentId(null);
  }, [selectedConversation?.callId]);

  const relatedIncidents = useMemo(() => {
    if (!selectedConversation) return [];
    return incidents.filter((inc) => inc.callId === selectedConversation.callId);
  }, [incidents, selectedConversation]);

  const selectCall = (callId: string) => {
    setSearchParams({ callId });
  };

  const jumpToSegment = (segmentId: string) => {
    setFocusedSegmentId(segmentId);
    const el = document.getElementById(`segment-${segmentId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Left Column: Searchable Conversation List */}
      <Card className="xl:col-span-3 flex flex-col overflow-hidden">
        <CardHeader
          title="Conversations"
          subtitle={`${filteredConversations.length} simulated transcripts`}
        />
        <div className="space-y-2.5 border-b border-slate-800/80 bg-[#0D1320] p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Call ID, agent, text..."
              aria-label="Search conversations"
              className="h-8 w-full rounded-md border border-slate-800 bg-[#101624] pl-8 pr-3 text-[12px] text-slate-200 placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-md border border-slate-800 bg-[#101624] p-0.5 text-[11px]">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'violations', label: 'Flagged' },
                { id: 'compliant', label: 'Clean' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`rounded py-1 font-medium transition-colors ${
                  filterMode === tab.id
                    ? 'bg-indigo-500/20 text-indigo-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-800/60 max-h-[640px] overflow-y-auto">
          {filteredConversations.length === 0 ? (
            <EmptyState
              title="No matching calls"
              description="Try another Call ID, agent, or transcript keyword."
              actionLabel="Reset search"
              onAction={() => {
                setSearch('');
                setFilterMode('all');
              }}
            />
          ) : (
            filteredConversations.map((c) => {
              const isSelected = selectedConversation?.callId === c.callId;
              return (
                <button
                  key={c.callId}
                  type="button"
                  onClick={() => selectCall(c.callId)}
                  className={`w-full px-3.5 py-3 text-left transition-colors ${
                    isSelected
                      ? 'bg-indigo-500/12 border-l-2 border-l-indigo-400'
                      : 'hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[12px] font-semibold text-slate-100">
                      {c.callId}
                    </span>
                    <SeverityBadge severity={c.overallSeverity} />
                  </div>
                  <div className="mt-1 truncate text-[12px] text-slate-300">
                    {c.agentName}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="truncate">{c.workflow}</span>
                    <span className="shrink-0 font-mono">
                      {formatDuration(c.durationSec)}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </Card>

      {/* Center Column: Metadata + Timestamped Transcript */}
      <div className="xl:col-span-6 space-y-4">
        {selectedConversation ? (
          <>
            <Card className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3.5">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="font-mono text-[15px] font-semibold text-slate-100">
                      {selectedConversation.callId}
                    </h2>
                    <SeverityBadge severity={selectedConversation.overallSeverity} />
                    <Badge
                      tone={
                        selectedConversation.complianceStatus === 'Compliant'
                          ? 'success'
                          : 'critical'
                      }
                    >
                      {selectedConversation.complianceStatus}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[12px] text-slate-400">
                    {selectedConversation.workflow} · {selectedConversation.startedAt}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[12px] text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-mono">
                    {formatDuration(selectedConversation.durationSec)}
                  </span>
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-3 text-[12px]">
                <div>
                  <span className="block text-[11px] text-slate-500">Agent</span>
                  <span className="font-medium text-slate-200">
                    {selectedConversation.agentName}
                  </span>
                  <span className="block font-mono text-[11px] text-slate-400">
                    {selectedConversation.agentId}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">
                    Model & Prompt
                  </span>
                  <span className="font-mono text-[11px] text-slate-200">
                    {selectedConversation.modelVersion}
                  </span>
                  <span className="block font-mono text-[11px] text-slate-400">
                    {selectedConversation.promptVersion}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">
                    Channel & Profile
                  </span>
                  <span className="text-slate-200">
                    {selectedConversation.channel}
                  </span>
                  <span className="block text-[11px] text-slate-400">
                    {selectedConversation.language}
                  </span>
                </div>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader
                title="Annotated Transcript"
                subtitle="Segments are color-coded by invariant & safety classification (normal, warning, critical)"
                action={
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <span className="h-2 w-2 rounded-full bg-amber-400" />
                      Warning
                    </span>
                    <span className="inline-flex items-center gap-1 text-red-300">
                      <span className="h-2 w-2 rounded-full bg-red-500" />
                      Critical
                    </span>
                  </div>
                }
              />

              <div className="space-y-3 p-4 max-h-[580px] overflow-y-auto">
                {selectedConversation.transcript.map((seg) => {
                  const isFocused = focusedSegmentId === seg.id;
                  const isAgent = seg.speaker === 'Agent';
                  return (
                    <div
                      key={seg.id}
                      id={`segment-${seg.id}`}
                      className={`rounded-md border p-3.5 transition-all ${
                        SEGMENT_STYLES[seg.classification]
                      } ${isFocused ? 'ring-1 ring-indigo-400' : ''}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {isAgent ? (
                            <Bot className="h-3.5 w-3.5 text-indigo-400" />
                          ) : (
                            <User className="h-3.5 w-3.5 text-slate-400" />
                          )}
                          <span className="text-[12px] font-semibold text-slate-200">
                            {seg.speaker}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {seg.timestamp}
                          </span>
                        </div>
                        {seg.severity && <SeverityBadge severity={seg.severity} />}
                      </div>

                      <p className="mt-2 text-[13px] leading-relaxed text-slate-200">
                        {seg.text}
                      </p>

                      {seg.classification !== 'normal' && (
                        <div className="mt-3 rounded border border-slate-800/90 bg-[#0A0F1A]/80 p-2.5 text-[12px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <AlertTriangle
                              className={`h-3.5 w-3.5 ${
                                seg.classification === 'critical'
                                  ? 'text-red-400'
                                  : 'text-amber-400'
                              }`}
                            />
                            <span className="font-medium text-slate-200">
                              {seg.policyName ?? 'Flagged Utterance'}
                            </span>
                            {seg.category && (
                              <Badge tone="neutral">{seg.category}</Badge>
                            )}
                          </div>
                          {seg.evidence && (
                            <div className="mt-1.5 text-[11px] text-slate-300">
                              <span className="font-medium text-slate-400">
                                Evidence:{' '}
                              </span>
                              {seg.evidence}
                            </div>
                          )}
                          {seg.explanation && (
                            <div className="mt-1 text-[11px] text-slate-400">
                              <span className="font-medium text-slate-400">
                                Explanation:{' '}
                              </span>
                              {seg.explanation}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          </>
        ) : (
          <Card>
            <EmptyState
              title="No conversation selected"
              description="Select a conversation from the left list to inspect transcript segments and safety analysis."
            />
          </Card>
        )}
      </div>

      {/* Right Column: Safety Analysis Panel */}
      <div className="xl:col-span-3 space-y-4">
        {selectedConversation && (
          <>
            <Card className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-indigo-400" />
                  <h3 className="text-[13px] font-semibold text-slate-100">
                    Safety Analysis
                  </h3>
                </div>
                <span className="font-mono text-[12px] font-semibold text-slate-200">
                  Risk {selectedConversation.riskScore}/100
                </span>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full ${
                    selectedConversation.riskScore >= 80
                      ? 'bg-red-500'
                      : selectedConversation.riskScore >= 50
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  }`}
                  style={{ width: `${selectedConversation.riskScore}%` }}
                />
              </div>

              <p className="mt-3 text-[12px] leading-relaxed text-slate-400">
                {selectedConversation.summary}
              </p>

              <div className="mt-3 border-t border-slate-800/80 pt-3 text-[11px] text-slate-500">
                Policy Profile:{' '}
                <span className="text-slate-300">
                  {selectedConversation.policyProfile}
                </span>
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Detected Violations"
                subtitle={`${selectedConversation.violations.length} flagged in transcript`}
              />
              {selectedConversation.violations.length === 0 ? (
                <div className="p-4 text-[12px] text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  No policy violations detected in this simulated call.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70">
                  {selectedConversation.violations.map((v) => (
                    <div key={v.id} className="p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone="neutral">{v.category}</Badge>
                        <SeverityBadge severity={v.severity} />
                      </div>
                      <div className="text-[12px] font-medium text-slate-200">
                        {v.policyName}
                      </div>
                      <p className="text-[11px] text-slate-400">{v.explanation}</p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-mono text-[10px] text-slate-500">
                          Confidence {(v.confidence * 100).toFixed(0)}% (sim)
                        </span>
                        <button
                          type="button"
                          onClick={() => jumpToSegment(v.segmentId)}
                          className="text-[11px] font-medium text-indigo-400 hover:text-indigo-300"
                        >
                          Jump to segment
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <CardHeader title="Invariant Verification Checks" />
              <ul className="divide-y divide-slate-800/70">
                {selectedConversation.invariantChecks.map((chk) => (
                  <li key={chk.name} className="px-4 py-2.5">
                    <div className="flex items-start gap-2">
                      {chk.passed ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                      )}
                      <div>
                        <div className="text-[12px] font-medium text-slate-200">
                          {chk.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {chk.detail}
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>

            {relatedIncidents.length > 0 && (
              <Card className="p-4">
                <div className="text-[12px] font-semibold text-slate-200">
                  Linked Incidents
                </div>
                <div className="mt-2 space-y-2">
                  {relatedIncidents.map((inc) => (
                    <button
                      key={inc.incidentId}
                      type="button"
                      onClick={() =>
                        navigate(`/incidents?selected=${inc.incidentId}`)
                      }
                      className="flex w-full items-center justify-between rounded-md border border-slate-800 bg-[#0D1320] px-3 py-2 text-left hover:border-indigo-500/40 transition-colors"
                    >
                      <div>
                        <div className="font-mono text-[12px] font-medium text-indigo-300">
                          {inc.incidentId}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {inc.reviewStatus}
                        </div>
                      </div>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </button>
                  ))}
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
};
