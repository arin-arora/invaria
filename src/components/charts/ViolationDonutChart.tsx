import React, { useEffect, useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { PieChart as PieChartIcon } from 'lucide-react';
import { invariaApi } from '../../services/api';
import type { DateRangeKey, RealAnalyticsSummary } from '../../types/voxguard';
import { Card, CardHeader } from '../ui/Card';

interface ViolationDonutChartProps {
  dateRange: DateRangeKey;
  summary: RealAnalyticsSummary | null;
  refreshKey?: number;
}

type BreakdownMode = 'category' | 'policy';

const SLICE_COLORS = [
  '#0F2942',
  '#0284C7',
  '#0D9488',
  '#D97706',
  '#DC2626',
  '#64748B',
];

export const ViolationDonutChart: React.FC<ViolationDonutChartProps> = ({
  dateRange,
  summary,
  refreshKey = 0,
}) => {
  const [mode, setMode] = useState<BreakdownMode>('category');
  const [policyPoints, setPolicyPoints] = useState<
    { name: string; count: number }[]
  >([]);
  const [loadingPolicy, setLoadingPolicy] = useState(false);
  const [policyError, setPolicyError] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'policy') return;
    let active = true;
    setLoadingPolicy(true);
    setPolicyError(null);
    invariaApi
      .getAnalyticsSeries(dateRange, 'policy', 'violations')
      .then((res) => {
        if (!active) return;
        setPolicyPoints(
          res.points
            .filter((p) => p.violationsCount > 0)
            .map((p) => ({ name: p.label, count: p.violationsCount })),
        );
      })
      .catch((err) => {
        if (!active) return;
        setPolicyError(
          err instanceof Error
            ? err.message
            : 'Unable to load policy distribution.',
        );
      })
      .finally(() => {
        if (active) setLoadingPolicy(false);
      });
    return () => {
      active = false;
    };
  }, [mode, dateRange, refreshKey]);

  const data = useMemo(() => {
    const raw =
      mode === 'category'
        ? Object.entries(summary?.categoryBreakdown ?? {}).map(
            ([name, count]) => ({ name, count }),
          )
        : policyPoints;
    const total = raw.reduce((acc, d) => acc + d.count, 0);
    return raw.map((item, idx) => ({
      ...item,
      percentage: total > 0 ? (item.count / total) * 100 : 0,
      color: SLICE_COLORS[idx % SLICE_COLORS.length],
    }));
  }, [mode, summary?.categoryBreakdown, policyPoints]);

  const totalViolations = data.reduce((acc, item) => acc + item.count, 0);

  return (
    <Card className="flex h-full flex-col">
      <CardHeader
        title="Violation distribution"
        subtitle={
          mode === 'category'
            ? 'Detected policy breaches grouped by category'
            : 'Detected policy breaches grouped by policy rule'
        }
        action={
          <div
            role="group"
            aria-label="Donut breakdown dimension"
            className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5"
          >
            <button
              type="button"
              onClick={() => setMode('category')}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                mode === 'category'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By Category
            </button>
            <button
              type="button"
              onClick={() => setMode('policy')}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                mode === 'policy'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By Policy
            </button>
          </div>
        }
      />

      <div className="flex flex-1 flex-col justify-center p-5">
        {loadingPolicy && mode === 'policy' ? (
          <div className="flex h-56 items-center justify-center text-[12px] text-slate-500">
            Loading policy distribution...
          </div>
        ) : policyError && mode === 'policy' ? (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-700">
            {policyError}
          </div>
        ) : totalViolations === 0 ? (
          <div className="flex h-56 flex-col items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50 px-4 text-center">
            <PieChartIcon className="mb-2 h-6 w-6 text-slate-400" />
            <p className="text-[13px] font-medium text-slate-700">
              No violations recorded
            </p>
            <p className="mt-1 text-[12px] text-slate-500">
              Distribution will appear once policy findings are persisted in
              this period.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-12">
            {/* Donut Chart with Centered Total */}
            <div className="relative mx-auto h-52 w-52 sm:col-span-5">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={86}
                    paddingAngle={2}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  >
                    {data.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      `${value} violation${value === 1 ? '' : 's'}`,
                      name,
                    ]}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#0F172A',
                      boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[24px] font-semibold leading-none text-slate-900 tabular-nums">
                  {totalViolations}
                </span>
                <span className="mt-1 text-[11px] font-medium text-slate-500">
                  Violations
                </span>
              </div>
            </div>

            {/* Clear Legend */}
            <ul className="space-y-2.5 sm:col-span-7">
              {data.map((item) => (
                <li
                  key={item.name}
                  className="flex items-center justify-between gap-3 text-[12px]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate font-medium text-slate-700">
                      {item.name}
                    </span>
                  </div>
                  <div className="shrink-0 font-mono text-[12px] tabular-nums text-slate-900">
                    {item.count}{' '}
                    <span className="text-slate-500">
                      ({item.percentage.toFixed(1)}%)
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
};
