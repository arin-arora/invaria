import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { DEFAULT_SETTINGS } from '../data/mockData';
import { backendApi, invariaApi } from '../services/api';
import type {
  AgentStatRecord,
  BackendHealthStatus,
  ConversationRecord,
  DateRangeKey,
  IncidentRecord,
  InvariaSettings,
  LiveSession,
  NotificationItem,
  OverviewDataset,
  PipelineStageStatus,
  PolicyRule,
  ReviewStatus,
  SystemActivityItem,
} from '../types/voxguard';

interface InvariaContextValue {
  loading: boolean;
  dateRange: DateRangeKey;
  setDateRange: (range: DateRangeKey) => void;
  overview: OverviewDataset | null;
  pipelineStages: PipelineStageStatus[];
  activity: SystemActivityItem[];
  liveSessions: LiveSession[];
  simulateIncomingSessions: () => void;
  conversations: ConversationRecord[];
  incidents: IncidentRecord[];
  updateIncidentStatus: (
    incidentId: string,
    status: ReviewStatus,
    note?: string,
  ) => Promise<void>;
  policies: PolicyRule[];
  togglePolicy: (policyId: string) => Promise<void>;
  agentStats: AgentStatRecord[];
  notifications: NotificationItem[];
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  settings: InvariaSettings;
  updateSettings: (next: InvariaSettings) => Promise<void>;
  resetSettings: () => Promise<void>;
  apiMode: 'simulated' | 'remote';
  apiBaseUrl: string;
  backendHealth: BackendHealthStatus | null;
  backendHealthError: string | null;
  backendChecking: boolean;
  realOpenIncidentsCount: number | null;
  refreshBackendStatus: () => Promise<void>;
}

const InvariaContext = createContext<InvariaContextValue | undefined>(undefined);

const SIMULATED_POOL: Omit<LiveSession, 'callId' | 'startTime'>[] = [
  {
    agentId: 'AGT-COL-04',
    agentName: 'Aria Collections v3',
    workflow: 'EMI Repayment Reminder',
    durationSec: 42,
    status: 'Processing',
    riskLevel: 'Medium',
    violationCount: 0,
    pipelineStage: 'Invariant Verifier',
    language: 'en-IN',
  },
  {
    agentId: 'AGT-ONB-01',
    agentName: 'Kora Loan Concierge',
    workflow: 'Credit Line Offer',
    durationSec: 118,
    status: 'Requires Review',
    riskLevel: 'High',
    violationCount: 1,
    pipelineStage: 'Triage Queue',
    language: 'en-IN',
  },
  {
    agentId: 'AGT-SUP-02',
    agentName: 'Nova Account Support',
    workflow: 'Statement Request',
    durationSec: 65,
    status: 'Completed',
    riskLevel: 'Low',
    violationCount: 0,
    pipelineStage: 'Archived',
    language: 'en-IN',
  },
];

export const InvariaProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRangeKey>('24h');
  const [overview, setOverview] = useState<OverviewDataset | null>(null);
  const [pipelineStages, setPipelineStages] = useState<PipelineStageStatus[]>([]);
  const [activity, setActivity] = useState<SystemActivityItem[]>([]);
  const [liveSessions, setLiveSessions] = useState<LiveSession[]>([]);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [policies, setPolicies] = useState<PolicyRule[]>([]);
  const [agentStats, setAgentStats] = useState<AgentStatRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [settings, setSettings] = useState<InvariaSettings>(DEFAULT_SETTINGS);
  const [simCounter, setSimCounter] = useState(822);
  const [backendHealth, setBackendHealth] = useState<BackendHealthStatus | null>(null);
  const [backendHealthError, setBackendHealthError] = useState<string | null>(null);
  const [backendChecking, setBackendChecking] = useState<boolean>(true);
  const [realOpenIncidentsCount, setRealOpenIncidentsCount] = useState<number | null>(null);

  const refreshBackendStatus = useCallback(async () => {
    setBackendChecking(true);
    try {
      const [health, summary] = await Promise.all([
        backendApi.getHealth(),
        backendApi.getAnalyticsSummary('all'),
      ]);
      setBackendHealth(health);
      setBackendHealthError(null);
      setRealOpenIncidentsCount(summary.openIncidents);
    } catch (err) {
      setBackendHealth(null);
      setRealOpenIncidentsCount(null);
      setBackendHealthError(
        err instanceof Error ? err.message : 'Backend API unavailable',
      );
    } finally {
      setBackendChecking(false);
    }
  }, []);

  useEffect(() => {
    void refreshBackendStatus();
  }, [refreshBackendStatus]);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      setLoading(true);
      const [
        ov,
        stages,
        act,
        sessions,
        convos,
        incs,
        pols,
        agents,
        notifs,
        cfg,
      ] = await Promise.all([
        invariaApi.getOverview(dateRange),
        invariaApi.getPipelineStages(),
        invariaApi.getSystemActivity(),
        invariaApi.getLiveSessions(),
        invariaApi.getConversations(),
        invariaApi.getIncidents(),
        invariaApi.getPolicies(),
        invariaApi.getAgentStats(),
        invariaApi.getNotifications(),
        invariaApi.getSettings(),
      ]);
      if (!active) return;
      setOverview(ov);
      setPipelineStages(stages);
      setActivity(act);
      setLiveSessions(sessions);
      setConversations(convos);
      setIncidents(incs);
      setPolicies(pols);
      setAgentStats(agents);
      setNotifications(notifs);
      setSettings(cfg);
      setLoading(false);
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    invariaApi.getOverview(dateRange).then((ov) => {
      if (active) setOverview(ov);
    });
    return () => {
      active = false;
    };
  }, [dateRange]);

  const appendActivity = useCallback((item: Omit<SystemActivityItem, 'id' | 'timestamp'>) => {
    const nowLabel = new Date().toLocaleTimeString('en-GB', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setActivity((prev) => [
      {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowLabel,
        ...item,
      },
      ...prev.slice(0, 11),
    ]);
  }, []);

  const updateIncidentStatus = useCallback(
    async (incidentId: string, status: ReviewStatus, note?: string) => {
      const updated = await invariaApi.updateIncidentStatus(
        incidentId,
        status,
        'N. Kulkarni (Safety Ops)',
        note,
      );
      setIncidents((prev) =>
        prev.map((inc) => (inc.incidentId === incidentId ? updated : inc)),
      );
      appendActivity({
        actor: 'N. Kulkarni (Safety Ops)',
        action: `Updated incident status to ${status}:`,
        target: incidentId,
        type: 'review',
      });
    },
    [appendActivity],
  );

  const togglePolicy = useCallback(
    async (policyId: string) => {
      const current = policies.find((p) => p.id === policyId);
      if (!current) return;
      const updated = await invariaApi.togglePolicy(policyId, !current.enabled);
      setPolicies((prev) => prev.map((p) => (p.id === policyId ? updated : p)));
      appendActivity({
        actor: 'N. Kulkarni (Safety Ops)',
        action: `${updated.enabled ? 'Enabled' : 'Disabled'} demo policy`,
        target: updated.code,
        type: 'policy',
      });
    },
    [policies, appendActivity],
  );

  const simulateIncomingSessions = useCallback(() => {
    const template = SIMULATED_POOL[simCounter % SIMULATED_POOL.length];
    const nowLabel = new Date().toLocaleTimeString('en-GB', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const newSession: LiveSession = {
      ...template,
      callId: `CALL-904${simCounter}`,
      startTime: nowLabel,
    };
    setSimCounter((c) => c + 1);
    setLiveSessions((prev) => [newSession, ...prev.slice(0, 19)]);
    appendActivity({
      actor: 'Simulation Runner',
      action: `Injected simulated session (${newSession.status})`,
      target: newSession.callId,
      type: 'system',
    });
  }, [simCounter, appendActivity]);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
    );
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const updateSettings = useCallback(
    async (next: InvariaSettings) => {
      const saved = await invariaApi.saveSettings(next);
      setSettings(saved);
      setDateRange(saved.general.defaultDateRange);
      appendActivity({
        actor: 'N. Kulkarni (Safety Ops)',
        action: 'Updated workspace configuration in',
        target: 'Settings',
        type: 'system',
      });
    },
    [appendActivity],
  );

  const resetSettings = useCallback(async () => {
    const saved = await invariaApi.saveSettings(DEFAULT_SETTINGS);
    setSettings(saved);
    appendActivity({
      actor: 'N. Kulkarni (Safety Ops)',
      action: 'Restored default configuration in',
      target: 'Settings',
      type: 'system',
    });
  }, [appendActivity]);

  const value = useMemo<InvariaContextValue>(
    () => ({
      loading,
      dateRange,
      setDateRange,
      overview,
      pipelineStages,
      activity,
      liveSessions,
      simulateIncomingSessions,
      conversations,
      incidents,
      updateIncidentStatus,
      policies,
      togglePolicy,
      agentStats,
      notifications,
      markNotificationRead,
      markAllNotificationsRead,
      settings,
      updateSettings,
      resetSettings,
      apiMode: backendHealth ? 'remote' : invariaApi.mode,
      apiBaseUrl: backendHealth ? '/api/v1 (FastAPI + SQLite)' : invariaApi.baseUrl,
      backendHealth,
      backendHealthError,
      backendChecking,
      realOpenIncidentsCount,
      refreshBackendStatus,
    }),
    [
      loading,
      dateRange,
      overview,
      pipelineStages,
      activity,
      liveSessions,
      simulateIncomingSessions,
      conversations,
      incidents,
      updateIncidentStatus,
      policies,
      togglePolicy,
      agentStats,
      notifications,
      markNotificationRead,
      markAllNotificationsRead,
      settings,
      updateSettings,
      resetSettings,
      backendHealth,
      backendHealthError,
      backendChecking,
      realOpenIncidentsCount,
      refreshBackendStatus,
    ],
  );

  return (
    <InvariaContext.Provider value={value}>{children}</InvariaContext.Provider>
  );
};

export function useInvaria(): InvariaContextValue {
  const ctx = useContext(InvariaContext);
  if (!ctx) {
    throw new Error('useInvaria must be used within an InvariaProvider');
  }
  return ctx;
}
