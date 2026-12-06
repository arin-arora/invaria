import React, { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, Info, TrendingUp } from 'lucide-react';
import { invariaApi } from '../../services/api';
import type {
  AnalyticsSeriesPoint,
  AnalyticsSeriesResponse,
  DateRangeKey,
  SeriesXAxis,
  SeriesYAxis,
} from '../../types/voxguard';
import { Card, CardHeader } from '../ui/Card';

interface InteractiveAnalyticsChartProps {
  dateRange: DateRangeKey;
  onDateRangeChange?: (range: DateRangeKey) => void;
  refreshKey?: number;
}

const X_AXIS_OPTIONS: { key: SeriesXAxis; label: string }[] = [
  { key: 'time', label: 'Date / Time' },
  { key: 'category', label: 'Policy Category' },
  { key: 'severity', label: 'Severity' },
  { key: 'policy', label: 'Policy Rule' },
];

const Y_AXIS_OPTIONS: {
  key: SeriesYAxis;
  label: string;
  requiresTime?: boolean;
}[] = [
  { key: 'violations', label: 'Violation Count' },
  { key: 'conversations', label: 'Conversation Count' },
  { key: 'incidents', label: 'Incident Count' },
  { key: 'complianceRate', label: 'Compliance Rate (%)', requiresTime: true },
];

const RANGE_OPTIONS: { key: DateRangeKey; label: string }[] = [
  { key: '24h', label: '24 hours' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: '90d', label: '90 days' },
  { key: 'all', label: 'All data' },
];

export const InteractiveAnalyticsChart: React.FC<
  InteractiveAnalyticsChartProps
> = ({ dateRange, onDateRangeChange, refreshKey = 0 }) => {
  const [xAxis, setXAxis] = useState<SeriesXAxis>('time');
  const [yAxis, setYAxis] = useState<SeriesYAxis>('violations');
  const [localRange, setLocalRange] = useState<DateRangeKey>(dateRange);
  const [series, setSeries] = useState<AnalyticsSeriesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLocalRange(dateRange);
  }, [dateRange]);

  const effectiveRange = onDateRangeChange ? dateRange : localRange;

  const handleRangeSelect = (next: DateRangeKey) => {
    setLocalRange(next);
    onDateRangeChange?.(next);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    invariaApi
      .getAnalyticsSeries(effectiveRange, xAxis, yAxis)
      .then((res) => {
        if (active) setSeries(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load analytics series.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [effectiveRange, xAxis, yAxis, refreshKey]);

  const xLabel =
    X_AXIS_OPTIONS.find((o) => o.key === xAxis)?.label ?? 'Dimension';
  const yLabel = Y_AXIS_OPTIONS.find((o) => o.key === yAxis)?.label ?? 'Metric';
  const chartTitle = series?.title ?? `${yLabel} by ${xLabel}`;

  return (
    <Card className="flex h-full flex-col">
      <CardHeader
        title={chartTitle}
        subtitle={`Real backend aggregation (${
          RANGE_OPTIONS.find((r) => r.key === effectiveRange)?.label ??
          effectiveRange
        })`}
      />

      {/* Dimension & Time Range Controls */}
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-slate-50 px-5 py-3 text-[12px]">
        <label className="flex items-center gap-2 font-medium text-slate-700">
          <span>X-axis:</span>
          <select
            aria-label="X-axis dimension"
            value={xAxis}
            onChange={(e) => setXAxis(e.target.value as SeriesXAxis)}
            className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-[12px] font-normal text-slate-900 focus:border-blue-500 focus:outline-none"
          >
            {X_AXIS_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 font-medium text-slate-700">
          <span>Y-axis:</span>
          <select
            aria-label="Y-axis metric"
            value={yAxis}
            onChange={(e) => setYAxis(e.target.value as SeriesYAxis)}
            className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-[12px] font-normal text-slate-900 focus:border-blue-500 focus:outline-none"
          >
            {Y_AXIS_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
                {opt.requiresTime && xAxis !== 'time'
                  ? ' (Date / Time only)'
                  : ''}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 font-medium text-slate-700 sm:ml-auto">
          <span>Period:</span>
          <select
            aria-label="Graph time range"
            value={effectiveRange}
            onChange={(e) => handleRangeSelect(e.target.value as DateRangeKey)}
            className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-[12px] font-normal text-slate-900 focus:border-blue-500 focus:outline-none"
          >
            {RANGE_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Chart Canvas */}
      <div className="flex flex-1 flex-col justify-center p-5">
        {loading ? (
          <div className="flex h-60 items-center justify-center text-[12px] text-slate-500">
            Loading chart data...
          </div>
        ) : error ? (
          <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : series && !series.supported ? (
          <div className="flex h-60 flex-col items-center justify-center rounded-md border border-amber-200 bg-amber-50 px-6 text-center">
            <Info className="mb-2 h-5 w-5 text-amber-700" />
            <p className="text-[13px] font-semibold text-slate-900">
              Combination not applicable
            </p>
            <p className="mt-1 max-w-md text-[12px] text-slate-600">
              {series.reason}
            </p>
            <button
              type="button"
              onClick={() => setXAxis('time')}
              className="mt-3 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-800 hover:bg-slate-50"
            >
              Switch X-axis to Date / Time
            </button>
          </div>
        ) : !series || series.points.length === 0 ? (
          <div className="flex h-60 flex-col items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50 px-4 text-center">
            <TrendingUp className="mb-2 h-6 w-6 text-slate-400" />
            <p className="text-[13px] font-medium text-slate-700">
              Insufficient data for this view
            </p>
            <p className="mt-1 text-[12px] text-slate-500">
              No persisted records match {xLabel} in the selected time period.
            </p>
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={series.points}
                margin={{ top: 12, right: 20, left: 4, bottom: 18 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="label"
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  label={{
                    value: xLabel,
                    position: 'insideBottom',
                    offset: -10,
                    fill: '#475569',
                    fontSize: 11,
                  }}
                />
                <YAxis
                  stroke="#64748B"
                  fontSize={11}
                  allowDecimals={series.yUnit === '%'}
                  domain={series.yUnit === '%' ? [0, 100] : ['auto', 'auto']}
                  tickFormatter={(v: number) =>
                    series.yUnit === '%' ? `${v}%` : String(v)
                  }
                  tickLine={false}
                  label={{
                    value: yLabel,
                    angle: -90,
                    position: 'insideLeft',
                    fill: '#475569',
                    fontSize: 11,
                  }}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const pt = payload[0].payload as AnalyticsSeriesPoint;
                    return (
                      <div className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5 text-[12px] shadow-lg">
                        <div className="font-semibold text-slate-900">
                          {pt.label}
                        </div>
                        <div className="mt-1 text-[#0F2942] font-medium">
                          {yLabel}:{' '}
                          <span className="font-mono">
                            {series.yUnit === '%'
                              ? `${pt.value.toFixed(1)}%`
                              : pt.value}
                          </span>
                        </div>
                        <div className="mt-1.5 space-y-0.5 border-t border-slate-100 pt-1.5 text-[11px] text-slate-500">
                          <div>Conversations: {pt.conversationsCount}</div>
                          <div>Violations: {pt.violationsCount}</div>
                          <div>Incidents: {pt.incidentsCount}</div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  name={yLabel}
                  stroke="#0284C7"
                  strokeWidth={2.2}
                  dot={{ r: 4, fill: '#0F2942', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                  activeDot={{ r: 6, fill: '#0284C7', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </Card>
  );
};
