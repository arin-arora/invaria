import React from 'react';
import { Info, type LucideIcon } from 'lucide-react';

interface CardProps {
  children?: React.ReactNode;
  className?: string;
}

export const Card: React.FC<CardProps> = ({ children, className = '' }) => {
  return (
    <div className={`compliance-panel min-w-0 rounded-lg ${className}`}>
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
      className={`flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 ${className}`}
    >
      <div className="min-w-0">
        <h3 className="text-[14px] font-semibold tracking-tight text-slate-900">
          {title}
        </h3>
        {subtitle && (
          <p className="mt-0.5 text-[12px] text-slate-500">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};

interface MetricCardProps {
  label: string;
  value: string;
  detail?: string;
  icon: LucideIcon;
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'critical';
  helpText?: string;
}

const ICON_TONE_CLASSES: Record<
  NonNullable<MetricCardProps['tone']>,
  string
> = {
  neutral: 'text-slate-700 bg-slate-100 border-slate-200',
  info: 'text-[#0F2942] bg-blue-50 border-blue-200',
  success: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  warning: 'text-amber-700 bg-amber-50 border-amber-200',
  critical: 'text-red-700 bg-red-50 border-red-200',
};

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  detail,
  icon: Icon,
  tone = 'info',
  helpText,
}) => {
  return (
    <Card className="flex h-full flex-col justify-between p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[12px] font-medium text-slate-600">
              {label}
            </span>
            {helpText && (
              <div className="group/tip relative inline-flex shrink-0 items-center">
                <button
                  type="button"
                  aria-label={`Definition of ${label}`}
                  className="inline-flex h-4 w-4 items-center justify-center rounded text-slate-400 hover:text-slate-700 focus:outline-none focus-visible:text-[#0F2942]"
                >
                  <Info className="h-3.5 w-3.5" />
                </button>
                <div
                  role="tooltip"
                  className="pointer-events-none invisible absolute bottom-full left-0 z-40 mb-2 w-64 rounded-md border border-slate-200 bg-white px-3 py-2 text-[11px] font-normal leading-relaxed text-slate-700 opacity-0 shadow-lg transition-opacity group-hover/tip:visible group-hover/tip:opacity-100 group-focus-within/tip:visible group-focus-within/tip:opacity-100 sm:left-1/2 sm:-translate-x-1/2"
                >
                  {helpText}
                </div>
              </div>
            )}
          </div>
          <div className="mt-1.5 text-[24px] font-semibold leading-tight tracking-tight text-slate-900 tabular-nums">
            {value}
          </div>
        </div>
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${ICON_TONE_CLASSES[tone]}`}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
      {detail && (
        <p className="mt-3 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
          {detail}
        </p>
      )}
    </Card>
  );
};
