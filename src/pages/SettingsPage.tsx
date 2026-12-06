import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  RotateCcw,
  Save,
  Scale,
} from 'lucide-react';
import { useInvaria } from '../context/VoxGuardContext';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';
import type { DateRangeKey, UiPreferences } from '../types/voxguard';

export const SettingsPage: React.FC = () => {
  const {
    backendConnected,
    backendHealth,
    systemStatus,
    backendError,
    analyticsSummary,
    refreshing,
    refreshAll,
    preferences,
    updatePreferences,
    resetPreferences,
    apiBaseUrl,
  } = useInvaria();

  const [draft, setDraft] = useState<UiPreferences>(preferences);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updatePreferences({
      ...draft,
      operatorActor:
        draft.operatorActor.trim() || 'safety.reviewer@invaria.local',
    });
    setSavedNotice('Settings saved.');
    window.setTimeout(() => setSavedNotice(null), 3000);
  };

  const handleReset = () => {
    resetPreferences();
    setDraft({
      defaultDateRange: 'all',
      compactDensity: false,
      showDemoPolicyNotices: true,
      operatorActor: 'safety.reviewer@invaria.local',
    });
    setSavedNotice('Settings reset to defaults.');
    window.setTimeout(() => setSavedNotice(null), 3000);
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSave}>
        <Card>
          <CardHeader
            title="Compliance workspace settings"
            subtitle="Configure default reviewer attribution, reporting windows, and table layout"
          />
          <div className="space-y-5 p-5 text-[13px]">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="block">
                <span className="text-[12px] font-medium text-slate-700">
                  Default compliance reviewer / actor
                </span>
                <input
                  type="text"
                  value={draft.operatorActor}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, operatorActor: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-900 focus:border-blue-500 focus:outline-none"
                />
                <span className="mt-1 block text-[11px] text-slate-500">
                  Recorded in incident audit logs when acknowledging or
                  resolving cases.
                </span>
              </label>

              <label className="block">
                <span className="text-[12px] font-medium text-slate-700">
                  Default reporting window
                </span>
                <select
                  value={draft.defaultDateRange}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      defaultDateRange: e.target.value as DateRangeKey,
                    }))
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  <option value="all">All time</option>
                  <option value="24h">Last 24 hours</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                  <option value="90d">Last 90 days</option>
                </select>
                <span className="mt-1 block text-[11px] text-slate-500">
                  Default period applied on Overview and Reports &amp; Analytics.
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 p-4">
                <div>
                  <div className="font-medium text-slate-900">
                    Show demonstration policy scope notice
                  </div>
                  <p className="mt-0.5 text-[12px] text-slate-600">
                    Displays the governance disclaimer distinguishing sample
                    demonstration rules from configured enterprise policies.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.showDemoPolicyNotices}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      showDemoPolicyNotices: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 accent-[#0F2942]"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 p-4">
                <div>
                  <div className="font-medium text-slate-900">
                    Compact register rows
                  </div>
                  <p className="mt-0.5 text-[12px] text-slate-600">
                    Increases row density across Conversation Audits and
                    Incidents tables.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.compactDensity}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      compactDensity: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 accent-[#0F2942]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <Link
                to="/policies"
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-blue-700 hover:text-blue-800"
              >
                <Scale className="h-4 w-4" />
                Manage compliance policies →
              </Link>

              <div className="flex flex-wrap items-center gap-2.5">
                {savedNotice && (
                  <span className="inline-flex items-center gap-1 text-[12px] text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {savedNotice}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset defaults
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#173B5E]"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save settings
                </button>
              </div>
            </div>
          </div>
        </Card>
      </form>

      {/* Expandable System & Storage Diagnostics */}
      <Card>
        <div className="flex items-center justify-between px-5 py-4">
          <button
            type="button"
            onClick={() => setDiagnosticsOpen((o) => !o)}
            className="flex flex-1 items-center gap-2.5 text-left"
          >
            {diagnosticsOpen ? (
              <ChevronDown className="h-4 w-4 text-slate-500" />
            ) : (
              <ChevronRight className="h-4 w-4 text-slate-500" />
            )}
            <div>
              <div className="text-[13px] font-semibold text-slate-900">
                System &amp; Database Diagnostics
              </div>
              <div className="text-[12px] text-slate-500">
                Backend connectivity, database path, deterministic engine
                metadata, and policy fingerprint
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2.5">
            <Badge tone={backendConnected ? 'success' : 'critical'} dot>
              {backendConnected ? 'Connected' : 'Offline'}
            </Badge>
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              />
              Test connection
            </button>
          </div>
        </div>

        {diagnosticsOpen && (
          <div className="grid grid-cols-1 gap-5 border-t border-slate-200 bg-slate-50 p-5 text-[12px] md:grid-cols-2">
            <dl className="space-y-2.5">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">API Route</dt>
                <dd className="font-mono text-slate-800">{apiBaseUrl}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Service Version</dt>
                <dd className="font-mono text-slate-800">
                  {systemStatus?.version ?? backendHealth?.version ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Evaluation Mode</dt>
                <dd className="font-mono text-slate-800">
                  {systemStatus?.engineMode ?? backendHealth?.engine_mode ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Policy Version / Fingerprint</dt>
                <dd className="font-mono text-slate-800">
                  {systemStatus
                    ? `${systemStatus.policyVersion} · ${systemStatus.policyFingerprint}`
                    : '—'}
                </dd>
              </div>
            </dl>

            <dl className="space-y-2.5">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">SQLite Status</dt>
                <dd className="font-mono text-slate-800">
                  {systemStatus?.databaseStatus ?? 'Unavailable'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="shrink-0 text-slate-500">Database Path</dt>
                <dd className="truncate font-mono text-slate-800">
                  {systemStatus?.databasePath ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Active / Registered Rules</dt>
                <dd className="font-mono text-slate-800 tabular-nums">
                  {systemStatus
                    ? `${systemStatus.enabledRulesCount} / ${systemStatus.registeredRulesCount}`
                    : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Persisted Records</dt>
                <dd className="font-mono text-slate-800 tabular-nums">
                  {analyticsSummary
                    ? `${analyticsSummary.totalConversations} audits · ${analyticsSummary.totalIncidents} incidents`
                    : '—'}
                </dd>
              </div>
            </dl>

            {backendError && (
              <div className="md:col-span-2 rounded border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-700">
                {backendError}
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
};
