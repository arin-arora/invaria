import React from 'react';
import type { ReviewStatus, Severity } from '../../types/voxguard';

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'critical';

interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-slate-200 bg-slate-100 text-slate-700',
  info: 'border-blue-200 bg-blue-50 text-blue-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  critical: 'border-red-200 bg-red-50 text-red-800',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-500',
  info: 'bg-blue-600',
  success: 'bg-emerald-600',
  warning: 'bg-amber-600',
  critical: 'bg-red-600',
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
    return (
      <Badge tone="success" dot>
        Compliant
      </Badge>
    );
  }
  const map: Record<Severity, { tone: BadgeTone; label: string }> = {
    critical: { tone: 'critical', label: 'Critical' },
    high: { tone: 'warning', label: 'High' },
    medium: { tone: 'warning', label: 'Medium' },
    low: { tone: 'neutral', label: 'Low' },
  };
  const cfg = map[severity];
  return (
    <Badge tone={cfg.tone} dot>
      {cfg.label}
    </Badge>
  );
};

export const ReviewStatusBadge: React.FC<{ status: ReviewStatus }> = ({
  status,
}) => {
  const map: Record<ReviewStatus, BadgeTone> = {
    Open: 'critical',
    Acknowledged: 'info',
    'Under Review': 'warning',
    Reviewed: 'info',
    Resolved: 'success',
    Escalated: 'warning',
  };
  return (
    <Badge tone={map[status]} dot>
      {status}
    </Badge>
  );
};

export const AuditResultBadge: React.FC<{
  complianceStatus: 'Compliant' | 'Flagged' | 'Violation Confirmed';
}> = ({ complianceStatus }) => {
  if (complianceStatus === 'Compliant') {
    return (
      <Badge tone="success" dot>
        Compliant
      </Badge>
    );
  }
  if (complianceStatus === 'Flagged') {
    return (
      <Badge tone="warning" dot>
        Flagged
      </Badge>
    );
  }
  return (
    <Badge tone="critical" dot>
      Breach Confirmed
    </Badge>
  );
};
