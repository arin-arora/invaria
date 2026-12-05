import React, { useEffect, useState } from 'react';
import { Check, RotateCcw, Save, Server } from 'lucide-react';
import { useInvaria } from '../context/VoxGuardContext';
import type { DateRangeKey, InvariaSettings } from '../types/voxguard';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings, resetSettings, apiMode, apiBaseUrl } =
    useInvaria();

  const [draft, setDraft] = useState<InvariaSettings>(settings);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings(draft);
    setSavedBanner('Configuration saved to frontend state.');
    setTimeout(() => setSavedBanner(null), 3500);
  };

  const handleReset = async () => {
    await resetSettings();
    setSavedBanner('Restored default demo settings.');
    setTimeout(() => setSavedBanner(null), 3500);
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[12px] text-slate-400">
            Configure frontend monitoring preferences, threshold defaults, and inspect
            planned FastAPI service bindings.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#101624] px-3 py-1.5 text-[12px] font-medium text-slate-300 hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/40 bg-indigo-500/20 px-3.5 py-1.5 text-[12px] font-medium text-indigo-100 hover:bg-indigo-500/30 transition-colors"
          >
            <Save className="h-3.5 w-3.5" />
            Save Preferences
          </button>
        </div>
      </div>

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-[12px] text-emerald-300">
          <Check className="h-4 w-4" />
          {savedBanner}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* General Preferences */}
        <Card>
          <CardHeader
            title="General Preferences"
            subtitle="Workspace display and default date window"
          />
          <div className="space-y-3.5 p-4 text-[12px]">
            <label className="block">
              <span className="font-medium text-slate-300">Workspace Name</span>
              <input
                type="text"
                value={draft.general.workspaceName}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    general: { ...draft.general, workspaceName: e.target.value },
                  })
                }
                className="mt-1 h-8 w-full rounded-md border border-slate-800 bg-[#0D1320] px-3 text-slate-200 focus:border-indigo-500/60 focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="font-medium text-slate-300">Timezone</span>
                <select
                  value={draft.general.timezone}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      general: { ...draft.general, timezone: e.target.value },
                    })
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-800 bg-[#0D1320] px-2.5 text-slate-200 focus:border-indigo-500/60 focus:outline-none"
                >
                  <option value="Asia/Kolkata (IST)">Asia/Kolkata (IST)</option>
                  <option value="UTC">UTC</option>
                  <option value="America/New_York (EST)">America/New_York (EST)</option>
                </select>
              </label>

              <label className="block">
                <span className="font-medium text-slate-300">
                  Default Date Range
                </span>
                <select
                  value={draft.general.defaultDateRange}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      general: {
                        ...draft.general,
                        defaultDateRange: e.target.value as DateRangeKey,
                      },
                    })
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-800 bg-[#0D1320] px-2.5 text-slate-200 focus:border-indigo-500/60 focus:outline-none"
                >
                  <option value="24h">Last 24 hours</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                  <option value="90d">Last 90 days</option>
                </select>
              </label>
            </div>

            <label className="flex items-center justify-between rounded-md border border-slate-800/80 bg-[#0D1320] px-3 py-2.5 cursor-pointer">
              <div>
                <span className="block font-medium text-slate-200">
                  Compact Table Density
                </span>
                <span className="text-[11px] text-slate-400">
                  Reduce vertical padding in Incident and Session tables
                </span>
              </div>
              <input
                type="checkbox"
                checked={draft.general.compactTables}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    general: { ...draft.general, compactTables: e.target.checked },
                  })
                }
                className="h-4 w-4 accent-indigo-500"
              />
            </label>
          </div>
        </Card>

        {/* Monitoring Configuration */}
        <Card>
          <CardHeader
            title="Monitoring Configuration"
            subtitle="Simulated ingestion scale & transcript privacy parameters"
          />
          <div className="space-y-3.5 p-4 text-[12px]">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="font-medium text-slate-300">
                  Target Daily Call Volume
                </span>
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  value={draft.monitoring.targetDailyVolume}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      monitoring: {
                        ...draft.monitoring,
                        targetDailyVolume: Number(e.target.value) || 100000,
                      },
                    })
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-800 bg-[#0D1320] px-3 font-mono text-slate-200 focus:border-indigo-500/60 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="font-medium text-slate-300">
                  Evaluation Sampling (%)
                </span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={draft.monitoring.samplingRatePercent}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      monitoring: {
                        ...draft.monitoring,
                        samplingRatePercent: Math.min(
                          100,
                          Math.max(1, Number(e.target.value) || 100),
                        ),
                      },
                    })
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-800 bg-[#0D1320] px-3 font-mono text-slate-200 focus:border-indigo-500/60 focus:outline-none"
                />
              </label>
            </div>

            <label className="block">
              <span className="font-medium text-slate-300">
                Transcript Retention Window (Days)
              </span>
              <input
                type="number"
                min={7}
                max={365}
                value={draft.monitoring.transcriptRetentionDays}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    monitoring: {
                      ...draft.monitoring,
                      transcriptRetentionDays: Number(e.target.value) || 30,
                    },
                  })
                }
                className="mt-1 h-8 w-full rounded-md border border-slate-800 bg-[#0D1320] px-3 font-mono text-slate-200 focus:border-indigo-500/60 focus:outline-none"
              />
            </label>

            <label className="flex items-center justify-between rounded-md border border-slate-800/80 bg-[#0D1320] px-3 py-2.5 cursor-pointer">
              <div>
                <span className="block font-medium text-slate-200">
                  Mask PII in Preview Feeds
                </span>
                <span className="text-[11px] text-slate-400">
                  Placeholder UI setting for future backend redaction middleware
                </span>
              </div>
              <input
                type="checkbox"
                checked={draft.monitoring.maskSensitivePreview}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    monitoring: {
                      ...draft.monitoring,
                      maskSensitivePreview: e.target.checked,
                    },
                  })
                }
                className="h-4 w-4 accent-indigo-500"
              />
            </label>
          </div>
        </Card>

        {/* Detection Configuration */}
        <Card>
          <CardHeader
            title="Detection Configuration"
            subtitle="Invariant verification strictness and classifier thresholds"
          />
          <div className="space-y-3.5 p-4 text-[12px]">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-300">
                  Classifier Confidence Threshold
                </span>
                <span className="font-mono text-indigo-300">
                  {draft.detection.confidenceThreshold.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={0.99}
                step={0.01}
                value={draft.detection.confidenceThreshold}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    detection: {
                      ...draft.detection,
                      confidenceThreshold: parseFloat(e.target.value),
                    },
                  })
                }
                className="mt-2 w-full accent-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="font-medium text-slate-300">
                  Invariant Strictness
                </span>
                <select
                  value={draft.detection.invariantStrictness}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      detection: {
                        ...draft.detection,
                        invariantStrictness: e.target.value as
                          | 'Standard'
                          | 'Strict'
                          | 'Audit',
                      },
                    })
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-800 bg-[#0D1320] px-2.5 text-slate-200 focus:border-indigo-500/60 focus:outline-none"
                >
                  <option value="Standard">Standard</option>
                  <option value="Strict">Strict</option>
                  <option value="Audit">Audit Only</option>
                </select>
              </label>

              <label className="block">
                <span className="font-medium text-slate-300">
                  Batch Worker Concurrency
                </span>
                <input
                  type="number"
                  min={1}
                  max={256}
                  value={draft.detection.batchConcurrency}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      detection: {
                        ...draft.detection,
                        batchConcurrency: Number(e.target.value) || 32,
                      },
                    })
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-800 bg-[#0D1320] px-3 font-mono text-slate-200 focus:border-indigo-500/60 focus:outline-none"
                />
              </label>
            </div>

            <label className="flex items-center justify-between rounded-md border border-slate-800/80 bg-[#0D1320] px-3 py-2.5 cursor-pointer">
              <div>
                <span className="block font-medium text-slate-200">
                  Auto-Escalate Critical Severity
                </span>
                <span className="text-[11px] text-slate-400">
                  Route critical incidents directly to escalation queue
                </span>
              </div>
              <input
                type="checkbox"
                checked={draft.detection.autoEscalateCritical}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    detection: {
                      ...draft.detection,
                      autoEscalateCritical: e.target.checked,
                    },
                  })
                }
                className="h-4 w-4 accent-indigo-500"
              />
            </label>
          </div>
        </Card>

        {/* Notification Preferences */}
        <Card>
          <CardHeader
            title="Notification Preferences"
            subtitle="Alert routing preferences (frontend placeholder)"
          />
          <div className="space-y-3 p-4 text-[12px]">
            <label className="flex items-center justify-between rounded-md border border-slate-800/80 bg-[#0D1320] px-3 py-2.5 cursor-pointer">
              <span className="font-medium text-slate-200">
                Critical Incident Alerts
              </span>
              <input
                type="checkbox"
                checked={draft.notifications.criticalIncidentAlerts}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    notifications: {
                      ...draft.notifications,
                      criticalIncidentAlerts: e.target.checked,
                    },
                  })
                }
                className="h-4 w-4 accent-indigo-500"
              />
            </label>

            <label className="flex items-center justify-between rounded-md border border-slate-800/80 bg-[#0D1320] px-3 py-2.5 cursor-pointer">
              <span className="font-medium text-slate-200">
                Incident Escalation Alerts
              </span>
              <input
                type="checkbox"
                checked={draft.notifications.escalationAlerts}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    notifications: {
                      ...draft.notifications,
                      escalationAlerts: e.target.checked,
                    },
                  })
                }
                className="h-4 w-4 accent-indigo-500"
              />
            </label>

            <label className="flex items-center justify-between rounded-md border border-slate-800/80 bg-[#0D1320] px-3 py-2.5 cursor-pointer">
              <span className="font-medium text-slate-200">
                Daily Compliance Digest
              </span>
              <input
                type="checkbox"
                checked={draft.notifications.dailyComplianceDigest}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    notifications: {
                      ...draft.notifications,
                      dailyComplianceDigest: e.target.checked,
                    },
                  })
                }
                className="h-4 w-4 accent-indigo-500"
              />
            </label>

            <label className="block">
              <span className="font-medium text-slate-300">
                Alert Webhook / Email Target (Not Connected)
              </span>
              <input
                type="text"
                value={draft.notifications.alertDestination}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    notifications: {
                      ...draft.notifications,
                      alertDestination: e.target.value,
                    },
                  })
                }
                className="mt-1 h-8 w-full rounded-md border border-slate-800 bg-[#0D1320] px-3 font-mono text-[11px] text-slate-300 focus:border-indigo-500/60 focus:outline-none"
              />
            </label>
          </div>
        </Card>
      </div>

      {/* System Information */}
      <Card>
        <CardHeader
          title="System Information & Backend Integration Contract"
          subtitle="Frontend-only release ready to bind to FastAPI REST services"
          action={
            <div className="flex items-center gap-2">
              <Server className="h-3.5 w-3.5 text-indigo-400" />
              <Badge tone="indigo">
                {apiMode === 'simulated' ? 'Simulated Service Mode' : 'Remote API'}
              </Badge>
            </div>
          }
        />
        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-3 text-[12px]">
          <div className="rounded-md border border-slate-800 bg-[#0D1320] p-3">
            <div className="text-[11px] text-slate-500">Application Build</div>
            <div className="mt-1 font-mono text-slate-200">
              INVARIA UI v0.1.0-demo
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              AI Voice Agent Safety &amp; Invariant Verification · Trust every interaction.
            </div>
          </div>

          <div className="rounded-md border border-slate-800 bg-[#0D1320] p-3">
            <div className="text-[11px] text-slate-500">Active Data Source</div>
            <div className="mt-1 font-mono text-indigo-300">{apiBaseUrl}</div>
            <div className="mt-1 text-[11px] text-slate-400">
              No live LLM, SIP telephony, or backend DB connected
            </div>
          </div>

          <div className="rounded-md border border-slate-800 bg-[#0D1320] p-3">
            <div className="text-[11px] text-slate-500">
              Expected FastAPI Endpoints
            </div>
            <div className="mt-1 font-mono text-[11px] text-slate-300 space-y-0.5">
              <div>GET /api/v1/overview?range=24h</div>
              <div>GET /api/v1/conversations/:call_id</div>
              <div>PATCH /api/v1/incidents/:incident_id</div>
              <div>PATCH /api/v1/policies/:policy_id</div>
            </div>
          </div>
        </div>
      </Card>
    </form>
  );
};
