import React from 'react';
import { Info, type LucideIcon } from 'lucide-react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
}

export const Card: React.FC<CardProps> = ({ children, className = '' }) => {
  return (
    <div
      className={`min-w-0 rounded-lg border border-slate-800/90 bg-[#101624] ${className}`}
    >
      {children}
    </div>
  );
};

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}

export const CardHeader: React.FC<CardHeaderProps> = ({
  title,
  subtitle,
  action,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-wrap items-start justify-between gap-2 border-b border-slate-800/80 px-4 py-3 ${className}`}
    >
      <div className="min-w-0">
        <h3 className="text-[13px] font-semibold text-slate-100">{title}</h3>
        {subtitle && (
          <p className="mt-0.5 text-[12px] text-slate-400">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};

interface StatCardProps {
  label: string;
  value: string;
  delta?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral' | 'warning';
  icon: LucideIcon;
  accent?: 'indigo' | 'emerald' | 'amber' | 'red' | 'slate';
  tag?: string;
  helpText?: string;
}

const ACCENT_ICON_CLASSES: Record<NonNullable<StatCardProps['accent']>, string> = {
  indigo: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
  emerald: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  amber: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  red: 'text-red-400 bg-red-500/10 border-red-500/20',
  slate: 'text-slate-300 bg-slate-800 border-slate-700/80',
};

const DELTA_CLASSES: Record<NonNullable<StatCardProps['deltaTone']>, string> = {
  positive: 'text-emerald-400',
  negative: 'text-red-400',
  warning: 'text-amber-400',
  neutral: 'text-slate-400',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  delta,
  deltaTone = 'neutral',
  icon: Icon,
  accent = 'indigo',
  tag = 'Simulated',
  helpText,
}) => {
  return (
    <Card className="flex h-full flex-col justify-between p-4 transition-colors hover:border-slate-700/90">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[12px] font-medium leading-snug text-slate-400">
              {label}
            </span>
            {helpText && (
              <div className="group/tip relative inline-flex shrink-0 items-center">
                <button
                  type="button"
                  aria-label={`Explanation for ${label}`}
                  className="inline-flex h-4 w-4 items-center justify-center rounded text-slate-500 hover:text-slate-300 focus:outline-none focus-visible:text-indigo-300 focus-visible:ring-1 focus-visible:ring-indigo-400"
                >
                  <Info className="h-3.5 w-3.5" />
                </button>
                <div
                  role="tooltip"
                  className="pointer-events-none invisible absolute bottom-full left-0 z-40 mb-2 w-60 rounded-md border border-slate-700/90 bg-[#0B101B] px-3 py-2 text-[11px] font-normal leading-relaxed text-slate-300 opacity-0 shadow-xl transition-opacity group-hover/tip:visible group-hover/tip:opacity-100 group-focus-within/tip:visible group-focus-within/tip:opacity-100 sm:left-1/2 sm:-translate-x-1/2"
                >
                  {helpText}
                </div>
              </div>
            )}
          </div>
          <div className="mt-2 text-[22px] font-semibold tracking-tight text-slate-100 tabular-nums">
            {value}
          </div>
        </div>
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${ACCENT_ICON_CLASSES[accent]}`}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-t border-slate-800/70 pt-2.5">
        <span className={`text-[11px] leading-snug ${DELTA_CLASSES[deltaTone]}`}>
          {delta ?? '—'}
        </span>
        <span className="shrink-0 rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
          {tag}
        </span>
      </div>
    </Card>
  );
};
