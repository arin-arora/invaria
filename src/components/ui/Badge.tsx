import React from 'react';
import type {
  ReviewStatus,
  RiskLevel,
  SessionStatus,
  Severity,
} from '../../types/voxguard';

export type BadgeTone =
  | 'neutral'
  | 'indigo'
  | 'success'
  | 'warning'
  | 'orange'
  | 'critical';

interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-slate-700/70 bg-slate-800/70 text-slate-300',
  indigo: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300',
  success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  warning: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  orange: 'border-orange-500/30 bg-orange-500/10 text-orange-300',
  critical: 'border-red-500/30 bg-red-500/10 text-red-300',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-400',
  indigo: 'bg-indigo-400',
  success: 'bg-emerald-400',
  warning: 'bg-amber-400',
  orange: 'bg-orange-400',
  critical: 'bg-red-400',
};

export const Badge: React.FC<BadgeProps> = ({
  children,
  tone = 'neutral',
  dot = false,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot && (
        <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]}`} />
      )}
      {children}
    </span>
  );
};

export const SeverityBadge: React.FC<{ severity: Severity | 'none' }> = ({
  severity,
}) => {
  if (severity === 'none') {
    return <Badge tone="success">No Violations</Badge>;
  }
  const map: Record<Severity, { tone: BadgeTone; label: string }> = {
    critical: { tone: 'critical', label: 'Critical' },
    high: { tone: 'orange', label: 'High' },
    medium: { tone: 'warning', label: 'Medium' },
    low: { tone: 'indigo', label: 'Low' },
  };
  const cfg = map[severity];
  return (
    <Badge tone={cfg.tone} dot>
      {cfg.label}
    </Badge>
  );
};

export const RiskBadge: React.FC<{ risk: RiskLevel }> = ({ risk }) => {
  const map: Record<RiskLevel, BadgeTone> = {
    Critical: 'critical',
    High: 'orange',
    Medium: 'warning',
    Low: 'success',
  };
  return (
    <Badge tone={map[risk]} dot>
      {risk}
    </Badge>
  );
};

export const SessionStatusBadge: React.FC<{ status: SessionStatus }> = ({
  status,
}) => {
  const map: Record<SessionStatus, BadgeTone> = {
    Processing: 'indigo',
    Completed: 'success',
    Flagged: 'critical',
    'Requires Review': 'warning',
  };
  return (
    <Badge tone={map[status]} dot>
      {status}
    </Badge>
  );
};

export const ReviewStatusBadge: React.FC<{ status: ReviewStatus }> = ({
  status,
}) => {
  const map: Record<ReviewStatus, BadgeTone> = {
    Open: 'critical',
    'Under Review': 'warning',
    Reviewed: 'indigo',
    Resolved: 'success',
    Escalated: 'orange',
  };
  return (
    <Badge tone={map[status]} dot>
      {status}
    </Badge>
  );
};
