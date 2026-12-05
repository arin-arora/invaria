import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Code2, Search, ShieldCheck } from 'lucide-react';
import { useInvaria } from '../context/VoxGuardContext';
import type { PolicyCategory, PolicyRule } from '../types/voxguard';
import { Badge, SeverityBadge } from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { SimulationBanner } from '../components/ui/SimulationBanner';

const POLICY_CATEGORIES: { id: 'All' | PolicyCategory; label: string }[] = [
  { id: 'All', label: 'All Categories' },
  { id: 'PII Exposure', label: 'PII Exposure' },
  { id: 'Unsafe Responses', label: 'Unsafe Responses' },
  { id: 'Unauthorized Commitments', label: 'Unauthorized Commitments' },
  { id: 'Policy Non-Compliance', label: 'Policy Non-Compliance' },
  { id: 'Sensitive Disclosure', label: 'Sensitive Disclosure' },
];

export const PoliciesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { policies, togglePolicy } = useInvaria();

  const [category, setCategory] = useState<'All' | PolicyCategory>('All');
  const [search, setSearch] = useState('');

  const filteredPolicies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return policies.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.detectionMethod.toLowerCase().includes(q)
      );
    });
  }, [policies, category, search]);

  const paramId = searchParams.get('selected');
  const selectedPolicy: PolicyRule | null = useMemo(() => {
    if (paramId) {
      const match = policies.find((p) => p.id === paramId);
      if (match) return match;
    }
    return filteredPolicies[0] ?? policies[0] ?? null;
  }, [paramId, policies, filteredPolicies]);

  const enabledCount = policies.filter((p) => p.enabled).length;

  return (
    <div className="space-y-5">
      <SimulationBanner
        title="Demo Safety Policies"
        description="These rules are illustrative demonstration policies created for the INVARIA prototype. They do not represent actual internal Yubi policies or production compliance rules."
        action={
          <Badge tone="indigo">
            {enabledCount}/{policies.length} Demo Rules Enabled
          </Badge>
        }
      />

      {/* Category Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {POLICY_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`rounded-md border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                  active
                    ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
                    : 'border-slate-800 bg-[#101624] text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search demo policies..."
            aria-label="Search policies"
            className="h-8 w-full rounded-md border border-slate-800 bg-[#101624] pl-8 pr-3 text-[12px] text-slate-200 placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none"
          />
        </div>
      </div>

      {/* Main Master-Detail Split */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Policy Cards List */}
        <div className="xl:col-span-7 space-y-2.5">
          {filteredPolicies.length === 0 ? (
            <Card>
              <EmptyState
                title="No matching demo policies"
                description="Reset category or search filters to view all policy rules."
                actionLabel="Reset filters"
                onAction={() => {
                  setCategory('All');
                  setSearch('');
                }}
              />
            </Card>
          ) : (
            filteredPolicies.map((pol) => {
              const isSelected = selectedPolicy?.id === pol.id;
              return (
                <div
                  key={pol.id}
                  onClick={() => setSearchParams({ selected: pol.id })}
                  className={`cursor-pointer rounded-lg border p-4 transition-colors ${
                    isSelected
                      ? 'border-indigo-500/45 bg-indigo-500/[0.06]'
                      : 'border-slate-800/90 bg-[#101624] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-medium text-indigo-300">
                          {pol.code}
                        </span>
                        <SeverityBadge severity={pol.severity} />
                        <Badge tone="neutral">{pol.category}</Badge>
                      </div>
                      <h3 className="text-[13px] font-semibold text-slate-100">
                        {pol.name}
                      </h3>
                      <p className="text-[12px] leading-relaxed text-slate-400">
                        {pol.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500">
                        <span>Method: {pol.detectionMethod}</span>
                        <span>·</span>
                        <span className="font-mono">
                          {pol.simulatedHits24h} simulated hits (24h)
                        </span>
                      </div>
                    </div>

                    {/* Accessible Toggle Switch */}
                    <div
                      className="shrink-0 pt-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        role="switch"
                        aria-checked={pol.enabled}
                        aria-label={`Toggle ${pol.name}`}
                        onClick={() => void togglePolicy(pol.id)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                          pol.enabled
                            ? 'border-indigo-400/50 bg-indigo-500'
                            : 'border-slate-700 bg-slate-800'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            pol.enabled ? 'translate-x-4' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                      <div className="mt-1 text-center text-[10px] font-medium text-slate-400">
                        {pol.enabled ? 'Active' : 'Off'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Policy Detail View */}
        <div className="xl:col-span-5">
          {selectedPolicy ? (
            <Card className="sticky top-20 overflow-hidden">
              <CardHeader
                title={selectedPolicy.name}
                subtitle={`${selectedPolicy.code} · ${selectedPolicy.category}`}
                action={
                  <Badge tone={selectedPolicy.enabled ? 'success' : 'neutral'} dot>
                    {selectedPolicy.enabled ? 'Enabled (Demo)' : 'Disabled'}
                  </Badge>
                }
              />

              <div className="space-y-4 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-800/80 bg-[#0D1320] p-3 text-[12px]">
                  <div>
                    <span className="block text-[11px] text-slate-500">
                      Severity
                    </span>
                    <div className="mt-0.5">
                      <SeverityBadge severity={selectedPolicy.severity} />
                    </div>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">
                      Detection Method
                    </span>
                    <span className="font-medium text-slate-200">
                      {selectedPolicy.detectionMethod}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">
                      Last Updated
                    </span>
                    <span className="font-mono text-slate-300">
                      {selectedPolicy.lastUpdated}
                    </span>
                  </div>
                </div>

                <div>
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Policy Description
                  </h4>
                  <p className="mt-1 text-[12px] leading-relaxed text-slate-300">
                    {selectedPolicy.description}
                  </p>
                </div>

                <div>
                  <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <Code2 className="h-3.5 w-3.5" />
                    Invariant / Rule Expression (Demo)
                  </h4>
                  <pre className="mt-1.5 overflow-x-auto rounded-md border border-slate-800 bg-[#080C14] p-3 font-mono text-[11px] text-indigo-200">
                    {selectedPolicy.ruleSpec}
                  </pre>
                </div>

                <div>
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Example Trigger Utterance
                  </h4>
                  <div className="mt-1.5 rounded-md border border-amber-500/25 bg-amber-500/[0.05] p-3 text-[12px] text-amber-100">
                    {selectedPolicy.exampleTrigger}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-800/80 pt-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <ShieldCheck className="h-3.5 w-3.5 text-indigo-400" />
                    <span>Demo Rule · Toggles frontend state</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void togglePolicy(selectedPolicy.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                      selectedPolicy.enabled
                        ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                        : 'border-indigo-500/40 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30'
                    }`}
                  >
                    {selectedPolicy.enabled ? (
                      'Disable Policy'
                    ) : (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Enable Policy
                      </>
                    )}
                  </button>
                </div>
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
};
