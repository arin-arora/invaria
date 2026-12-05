import React from 'react';
import { Info } from 'lucide-react';

interface SimulationBannerProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const SimulationBanner: React.FC<SimulationBannerProps> = ({
  title,
  description,
  action,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-500/25 bg-indigo-500/[0.06] px-4 py-2.5">
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
        <div className="text-[12px] leading-relaxed text-slate-300">
          <span className="font-medium text-indigo-200">{title}: </span>
          <span className="text-slate-400">{description}</span>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};
