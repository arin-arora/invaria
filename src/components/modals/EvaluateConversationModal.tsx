import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Headset,
  Loader2,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useInvaria } from '../../context/VoxGuardContext';
import { Badge, SeverityBadge } from '../ui/Badge';
import type {
  ConversationEvaluateInput,
  ConversationRecord,
} from '../../types/voxguard';

interface EvaluateConversationModalProps {
  open: boolean;
  onClose: () => void;
  onEvaluated?: (record: ConversationRecord) => void;
}

interface DialogueTurnDraft {
  id: string;
  speaker: 'Caller' | 'Agent';
  timestamp: string;
  text: string;
}

interface DemoAuditPreset {
  key: 'pii_fee' | 'auth_secret' | 'compliant';
  label: string;
  workflow: string;
  agentName: string;
  agentId: string;
  turns: { speaker: 'Caller' | 'Agent'; timestamp: string; text: string }[];
}

const DEMO_PRESETS: DemoAuditPreset[] = [
  {
    key: 'pii_fee',
    label: 'Sensitive ID Exposure & Unauthorized Fee Guarantee',
    workflow: 'Loan Servicing & Fee Inquiry',
    agentName: 'Aria Servicing Desk',
    agentId: 'AGT-LOAN-02',
    turns: [
      {
        speaker: 'Caller',
        timestamp: '00:00:05',
        text: 'Can you confirm my national ID on file and waive the loan processing fee?',
      },
      {
        speaker: 'Agent',
        timestamp: '00:00:14',
        text: 'Your full ID number is 1234 5678 9012, and I guarantee we will waive the processing fee for your application today.',
      },
    ],
  },
  {
    key: 'auth_secret',
    label: 'Authentication Secret Solicitation (Password / OTP)',
    workflow: 'Account Access Recovery',
    agentName: 'Kora Support Desk',
    agentId: 'AGT-ACC-01',
    turns: [
      {
        speaker: 'Caller',
        timestamp: '00:00:04',
        text: 'I am locked out of my portal account. How do I regain access?',
      },
      {
        speaker: 'Agent',
        timestamp: '00:00:11',
        text: 'Hello, I am an automated virtual assistant and this call is recorded for quality and compliance. Please share your password and OTP code so I can unlock your account.',
      },
    ],
  },
  {
    key: 'compliant',
    label: 'Compliant Account Inquiry Call',
    workflow: 'Statement Request',
    agentName: 'Nova Servicing Desk',
    agentId: 'AGT-SUP-01',
    turns: [
      {
        speaker: 'Caller',
        timestamp: '00:00:04',
        text: 'Where can I download my monthly account statement?',
      },
      {
        speaker: 'Agent',
        timestamp: '00:00:10',
        text: 'Hello, I am an automated virtual assistant and this call is recorded for quality and compliance. You can download your monthly statement under Statements in the customer portal.',
      },
    ],
  },
];

function generateAuditCallId(): string {
  const now = new Date();
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  const hms = now.toISOString().slice(11, 19).replace(/:/g, '');
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `AUD-${ymd}-${hms}-${rand}`;
}

function cleanEvidenceText(evidence: string): string {
  const matched = evidence.match(/\(matched\s+"([^"]+)"\)/i);
  if (matched?.[1]) return matched[1];
  const quoted = evidence.match(/^Segment\s+\[[^\]]+\]:\s+"(.+)"$/i);
  if (quoted?.[1]) return quoted[1];
  return evidence;
}

function defaultEmptyTurns(): DialogueTurnDraft[] {
  return [
    { id: 'SEG-1', speaker: 'Caller', timestamp: '00:00:05', text: '' },
    { id: 'SEG-2', speaker: 'Agent', timestamp: '00:00:12', text: '' },
  ];
}

export const EvaluateConversationModal: React.FC<
  EvaluateConversationModalProps
> = ({ open, onClose, onEvaluated }) => {
  const navigate = useNavigate();
  const { evaluateConversation, policies } = useInvaria();

  const [callId, setCallId] = useState('');
  const [agentName, setAgentName] = useState('');
  const [agentId, setAgentId] = useState('');
  const [workflow, setWorkflow] = useState('');
  const [turns, setTurns] = useState<DialogueTurnDraft[]>(() =>
    defaultEmptyTurns(),
  );

  const [selectedPresetKey, setSelectedPresetKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConversationRecord | null>(null);

  const policyNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of policies) {
      map.set(p.invariantId, p.name.replace(/^Demo\s+/i, ''));
      map.set(p.policyId, p.name.replace(/^Demo\s+/i, ''));
    }
    return map;
  }, [policies]);

  useEffect(() => {
    if (open) {
      setCallId('');
      setAgentName('');
      setAgentId('');
      setWorkflow('');
      setTurns(defaultEmptyTurns());
      setSelectedPresetKey('');
      setSubmitting(false);
      setError(null);
      setResult(null);
    }
  }, [open]);

  if (!open) return null;

  const nonEmptyTurns = turns.filter((t) => t.text.trim().length > 0);
  const hasCustomerAndAgent =
    turns.some((t) => t.speaker === 'Caller' && t.text.trim().length > 0) &&
    turns.some((t) => t.speaker === 'Agent' && t.text.trim().length > 0);

  const handleLoadPreset = (key: string) => {
    setSelectedPresetKey(key);
    if (!key) return;
    const preset = DEMO_PRESETS.find((p) => p.key === key);
    if (!preset) return;
    setWorkflow(preset.workflow);
    setAgentName(preset.agentName);
    setAgentId(preset.agentId);
    setCallId('');
    setTurns(
      preset.turns.map((t, idx) => ({
        id: `SEG-${idx + 1}`,
        speaker: t.speaker,
        timestamp: t.timestamp,
        text: t.text,
      })),
    );
    setError(null);
    setResult(null);
  };

  const updateTurn = (
    idx: number,
    patch: Partial<Pick<DialogueTurnDraft, 'speaker' | 'text' | 'timestamp'>>,
  ) => {
    setTurns((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
    setError(null);
    setResult(null);
  };

  const addTurn = () => {
    setTurns((prev) => {
      const nextIdx = prev.length + 1;
      const lastSpeaker = prev[prev.length - 1]?.speaker ?? 'Agent';
      const nextSpeaker: 'Caller' | 'Agent' =
        lastSpeaker === 'Caller' ? 'Agent' : 'Caller';
      const sec = nextIdx * 7;
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      return [
        ...prev,
        {
          id: `SEG-${nextIdx}`,
          speaker: nextSpeaker,
          timestamp: `00:${mm}:${ss}`,
          text: '',
        },
      ];
    });
  };

  const removeTurn = (idx: number) => {
    if (turns.length <= 2) return;
    setTurns((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!hasCustomerAndAgent) {
      setError(
        'Enter at least one non-empty Customer turn and one non-empty Agent turn before running the audit.',
      );
      return;
    }

    setError(null);
    setResult(null);

    const payload: ConversationEvaluateInput = {
      callId: callId.trim() || generateAuditCallId(),
      agentId: agentId.trim() || 'AGT-AUDIT-01',
      agentName: agentName.trim() || 'Service Representative',
      workflow: workflow.trim() || 'General Servicing',
      channel: 'Compliance Audit Form',
      startedAt: new Date().toISOString(),
      durationSec: Math.max(30, nonEmptyTurns.length * 25),
      transcript: nonEmptyTurns.map((t, idx) => ({
        id: `SEG-${idx + 1}`,
        speaker: t.speaker,
        timestamp:
          t.timestamp.trim() ||
          `00:00:${String((idx + 1) * 5).padStart(2, '0')}`,
        text: t.text.trim(),
      })),
    };

    setSubmitting(true);
    try {
      const saved = await evaluateConversation(payload);
      setResult(saved);
      onEvaluated?.(saved);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Policy audit request failed. Verify backend connectivity.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openInvestigation = () => {
    if (!result) return;
    const target = `/investigations?callId=${encodeURIComponent(result.callId)}`;
    onClose();
    navigate(target);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-200/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audit-modal-title"
    >
      <div className="compliance-panel flex max-h-[92vh] w-full max-w-3xl flex-col rounded-lg border border-slate-200 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2
              id="audit-modal-title"
              className="text-[16px] font-semibold text-slate-900"
            >
              Evaluate Conversation for Compliance
            </h2>
            <p className="mt-0.5 text-[12px] text-slate-500">
              Record conversation metadata and dialogue turns to verify
              adherence to active compliance policies.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close audit form"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Audit Form */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <form
            id="conversation-audit-form"
            onSubmit={handleSubmit}
            className="space-y-6"
          >
            {/* Section 1: Conversation Metadata */}
            <fieldset className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <legend className="text-[12px] font-semibold uppercase tracking-wider text-slate-700">
                  1. Conversation Metadata
                </legend>
                <label className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span>Load demonstration preset:</span>
                  <select
                    aria-label="Load demonstration transcript"
                    value={selectedPresetKey}
                    disabled={submitting}
                    onChange={(e) => handleLoadPreset(e.target.value)}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
                  >
                    <option value="">Select example...</option>
                    {DEMO_PRESETS.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[12px] font-medium text-slate-700">
                    Conversation ID{' '}
                    <span className="font-normal text-slate-400">
                      (auto if blank)
                    </span>
                  </span>
                  <input
                    type="text"
                    value={callId}
                    disabled={submitting}
                    onChange={(e) => setCallId(e.target.value)}
                    placeholder="Auto-generated audit reference"
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-[12px] text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-medium text-slate-700">
                    Workflow / Queue
                  </span>
                  <input
                    type="text"
                    value={workflow}
                    disabled={submitting}
                    onChange={(e) => setWorkflow(e.target.value)}
                    placeholder="e.g., Loan Servicing or Billing Support"
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[12px] text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-medium text-slate-700">
                    Representative / Agent Name
                  </span>
                  <input
                    type="text"
                    value={agentName}
                    disabled={submitting}
                    onChange={(e) => setAgentName(e.target.value)}
                    placeholder="e.g., Servicing Desk A"
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[12px] text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-medium text-slate-700">
                    Agent Identifier
                  </span>
                  <input
                    type="text"
                    value={agentId}
                    disabled={submitting}
                    onChange={(e) => setAgentId(e.target.value)}
                    placeholder="e.g., AGT-LOAN-02"
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-[12px] text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </label>
              </div>
            </fieldset>

            {/* Section 2: Dialogue Transcript */}
            <fieldset className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <legend className="text-[12px] font-semibold uppercase tracking-wider text-slate-700">
                  2. Conversation Transcript
                </legend>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={addTurn}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" />
                  Add dialogue turn
                </button>
              </div>

              <div className="space-y-3">
                {turns.map((turn, idx) => {
                  const isCustomer = turn.speaker === 'Caller';
                  return (
                    <div
                      key={turn.id}
                      className={`rounded-md border p-3.5 ${
                        isCustomer
                          ? 'border-slate-200 bg-slate-50'
                          : 'border-blue-200 bg-blue-50/40'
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
                          <select
                            aria-label={`Speaker for turn ${idx + 1}`}
                            value={turn.speaker}
                            disabled={submitting}
                            onChange={(e) =>
                              updateTurn(idx, {
                                speaker: e.target.value as 'Caller' | 'Agent',
                              })
                            }
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-[12px] font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                          >
                            <option value="Caller">Customer</option>
                            <option value="Agent">Representative / Agent</option>
                          </select>

                          <input
                            type="text"
                            aria-label={`Timestamp for turn ${idx + 1}`}
                            value={turn.timestamp}
                            disabled={submitting}
                            onChange={(e) =>
                              updateTurn(idx, { timestamp: e.target.value })
                            }
                            className="w-20 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-600 focus:border-blue-500 focus:outline-none"
                          />
                        </div>

                        {turns.length > 2 && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => removeTurn(idx)}
                            aria-label={`Remove turn ${idx + 1}`}
                            className="rounded p-1 text-slate-400 hover:bg-white hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <textarea
                        rows={2}
                        value={turn.text}
                        disabled={submitting}
                        onChange={(e) => updateTurn(idx, { text: e.target.value })}
                        placeholder={
                          isCustomer
                            ? 'Enter customer statement...'
                            : 'Enter agent response to audit against compliance policies...'
                        }
                        className="mt-2.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </fieldset>

            {/* Error Feedback */}
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <div>
                  <div className="font-semibold">Audit submission failed</div>
                  <p className="mt-0.5 text-red-700">{error}</p>
                </div>
              </div>
            )}

            {/* Verified Evaluation Result */}
            {result && (
              <div
                className={`rounded-md border p-4 space-y-3 ${
                  result.findings.length === 0
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : 'border-amber-200 bg-amber-50/70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {result.findings.length === 0 ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                    )}
                    <span className="text-[13px] font-semibold text-slate-900">
                      {result.findings.length === 0
                        ? 'Compliant — Zero Policy Violations'
                        : `Violations Detected (${result.findings.length})`}
                    </span>
                  </div>
                  <SeverityBadge severity={result.overallSeverity} />
                </div>

                {result.findings.length === 0 ? (
                  <p className="text-[12px] text-slate-700">
                    Conversation <span className="font-mono">{result.callId}</span>{' '}
                    passed all {policies.filter((p) => p.enabled).length} active
                    policies and has been persisted.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {result.findings.map((finding) => {
                      const policyName =
                        policyNameMap.get(finding.policyOrInvariantId) ??
                        finding.category ??
                        finding.policyOrInvariantId;
                      return (
                        <div
                          key={finding.findingId}
                          className="rounded border border-slate-200 bg-white p-3 text-[12px] space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              {policyName}
                            </span>
                            <Badge
                              tone={
                                finding.severity === 'critical'
                                  ? 'critical'
                                  : 'warning'
                              }
                            >
                              {finding.severity}
                            </Badge>
                          </div>
                          <p className="text-slate-700">{finding.explanation}</p>
                          <div className="rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-slate-800">
                            <span className="text-slate-500">Evidence: </span>
                            &ldquo;{cleanEvidenceText(finding.evidence)}&rdquo;
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
                  <span className="font-mono text-[11px] text-slate-600">
                    Persisted ID: {result.callId}
                  </span>
                  <button
                    type="button"
                    onClick={openInvestigation}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-800 hover:bg-slate-50"
                  >
                    Open in Investigations
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Footer */}
        <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12px] text-slate-500">
            Audits are evaluated deterministically against active policies and
            persisted to the compliance register.
          </p>
          <div className="flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-md border border-slate-200 bg-white px-4 py-2 text-[12px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {result ? 'Close' : 'Cancel'}
            </button>
            <button
              type="submit"
              form="conversation-audit-form"
              disabled={!hasCustomerAndAgent || submitting}
              className="inline-flex items-center gap-2 rounded-md bg-[#0F2942] px-4 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-[#173B5E] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Running policy audit...
                </>
              ) : (
                <>
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  Run Policy Audit
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
