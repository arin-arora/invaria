import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { ApiRequestError, invariaApi } from '../services/api';
import type {
  BackendHealthStatus,
  ConversationEvaluateInput,
  ConversationRecord,
  DateRangeKey,
  IncidentRecord,
  RealAnalyticsSummary,
  RegisteredPolicy,
  ReviewStatus,
  SystemStatus,
  UiPreferences,
} from '../types/voxguard';

const PREFS_STORAGE_KEY = 'invaria_ui_preferences_v1';
const READ_ALERTS_STORAGE_KEY = 'invaria_read_incident_alerts_v1';

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  defaultDateRange: 'all',
  compactDensity: false,
  showDemoPolicyNotices: true,
  operatorActor: 'safety.reviewer@invaria.local',
};

function loadPreferences(): UiPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_UI_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UiPreferences>;
    return {
      defaultDateRange: parsed.defaultDateRange ?? DEFAULT_UI_PREFERENCES.defaultDateRange,
      compactDensity: Boolean(parsed.compactDensity),
      showDemoPolicyNotices:
        parsed.showDemoPolicyNotices ?? DEFAULT_UI_PREFERENCES.showDemoPolicyNotices,
      operatorActor:
        typeof parsed.operatorActor === 'string' && parsed.operatorActor.trim()
          ? parsed.operatorActor.trim()
          : DEFAULT_UI_PREFERENCES.operatorActor,
    };
  } catch {
    return DEFAULT_UI_PREFERENCES;
  }
}

function loadReadAlertIds(): string[] {
  try {
    const raw = window.localStorage.getItem(READ_ALERTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

export interface RealIncidentNotification {
  id: string;
  incidentId: string;
  callId: string;
  title: string;
  description: string;
  timestamp: string;
  severity: IncidentRecord['severity'];
  read: boolean;
  linkTo: string;
}

interface InvariaContextValue {
  loading: boolean;
  refreshing: boolean;
  dateRange: DateRangeKey;
  setDateRange: (range: DateRangeKey) => void;
  backendConnected: boolean;
  backendHealth: BackendHealthStatus | null;
  systemStatus: SystemStatus | null;
  backendError: string | null;
  analyticsSummary: RealAnalyticsSummary | null;
  conversations: ConversationRecord[];
  incidents: IncidentRecord[];
  policies: RegisteredPolicy[];
  notifications: RealIncidentNotification[];
  markNotificationRead: (incidentId: string) => void;
  markAllNotificationsRead: () => void;
  preferences: UiPreferences;
  updatePreferences: (next: UiPreferences) => void;
  resetPreferences: () => void;
  refreshAll: () => Promise<void>;
  evaluateConversation: (
    payload: ConversationEvaluateInput,
  ) => Promise<ConversationRecord>;
  updateIncidentStatus: (
    incidentId: string,
    reviewStatus: ReviewStatus,
    note?: string,
    actor?: string,
  ) => Promise<IncidentRecord>;
  togglePolicy: (
    policyOrInvariantId: string,
    enabled: boolean,
  ) => Promise<RegisteredPolicy>;
  apiBaseUrl: string;
}

const InvariaContext = createContext<InvariaContextValue | undefined>(undefined);

export const InvariaProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [preferences, setPreferences] = useState<UiPreferences>(() =>
    loadPreferences(),
  );
  const [dateRange, setDateRange] = useState<DateRangeKey>(
    () => loadPreferences().defaultDateRange,
  );
  const [readAlertIds, setReadAlertIds] = useState<string[]>(() =>
    loadReadAlertIds(),
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [backendConnected, setBackendConnected] = useState(false);
  const [backendHealth, setBackendHealth] =
    useState<BackendHealthStatus | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);

  const [analyticsSummary, setAnalyticsSummary] =
    useState<RealAnalyticsSummary | null>(null);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [policies, setPolicies] = useState<RegisteredPolicy[]>([]);

  const fetchBackendData = useCallback(
    async (targetRange: DateRangeKey, isInitial = false) => {
      if (isInitial) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {
        const [health, sys, summary, convos, incs, pols] = await Promise.all([
          invariaApi.getHealth(),
          invariaApi.getSystemStatus(),
          invariaApi.getAnalyticsSummary(targetRange),
          invariaApi.getConversations(),
          invariaApi.getIncidents(),
          invariaApi.getPolicies(),
        ]);

        setBackendHealth(health);
        setSystemStatus(sys);
        setAnalyticsSummary(summary);
        setConversations(convos);
        setIncidents(incs);
        setPolicies(pols);
        setBackendConnected(true);
        setBackendError(null);
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Unable to reach INVARIA backend API.';
        setBackendConnected(false);
        setBackendHealth(null);
        setSystemStatus(null);
        setBackendError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void fetchBackendData(dateRange, true);
  }, [fetchBackendData, dateRange]);

  const refreshAll = useCallback(async () => {
    await fetchBackendData(dateRange, false);
  }, [fetchBackendData, dateRange]);

  const evaluateConversation = useCallback(
    async (payload: ConversationEvaluateInput): Promise<ConversationRecord> => {
      const record = await invariaApi.evaluateConversation(payload);
      await fetchBackendData(dateRange, false);
      return record;
    },
    [dateRange, fetchBackendData],
  );

  const updateIncidentStatus = useCallback(
    async (
      incidentId: string,
      reviewStatus: ReviewStatus,
      note?: string,
      actor?: string,
    ): Promise<IncidentRecord> => {
      const resolvedActor = actor?.trim() || preferences.operatorActor;
      const updated = await invariaApi.updateIncidentStatus(
        incidentId,
        reviewStatus,
        resolvedActor,
        note,
      );
      setIncidents((prev) =>
        prev.map((inc) => (inc.incidentId === incidentId ? updated : inc)),
      );
      const summary = await invariaApi.getAnalyticsSummary(dateRange);
      setAnalyticsSummary(summary);
      return updated;
    },
    [dateRange, preferences.operatorActor],
  );

  const togglePolicy = useCallback(
    async (
      policyOrInvariantId: string,
      enabled: boolean,
    ): Promise<RegisteredPolicy> => {
      const updated = await invariaApi.togglePolicy(
        policyOrInvariantId,
        enabled,
      );
      setPolicies((prev) =>
        prev.map((p) =>
          p.invariantId === updated.invariantId ? updated : p,
        ),
      );
      const [sys, summary] = await Promise.all([
        invariaApi.getSystemStatus(),
        invariaApi.getAnalyticsSummary(dateRange),
      ]);
      setSystemStatus(sys);
      setAnalyticsSummary(summary);
      return updated;
    },
    [dateRange],
  );

  const notifications = useMemo<RealIncidentNotification[]>(() => {
    return incidents
      .filter((inc) => inc.reviewStatus !== 'Resolved')
      .map((inc) => ({
        id: inc.incidentId,
        incidentId: inc.incidentId,
        callId: inc.callId,
        title: inc.policyName,
        description: `${inc.callId} (${inc.agentName}) — ${inc.reviewStatus}`,
        timestamp: inc.detectionTimestamp,
        severity: inc.severity,
        read: readAlertIds.includes(inc.incidentId),
        linkTo: `/investigations?callId=${encodeURIComponent(
          inc.callId,
        )}&incidentId=${encodeURIComponent(inc.incidentId)}`,
      }));
  }, [incidents, readAlertIds]);

  const markNotificationRead = useCallback((incidentId: string) => {
    setReadAlertIds((prev) => {
      if (prev.includes(incidentId)) return prev;
      const next = [...prev, incidentId];
      try {
        window.localStorage.setItem(
          READ_ALERTS_STORAGE_KEY,
          JSON.stringify(next),
        );
      } catch {
        // ignore storage quota failures
      }
      return next;
    });
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    const allIds = incidents
      .filter((i) => i.reviewStatus !== 'Resolved')
      .map((i) => i.incidentId);
    setReadAlertIds(allIds);
    try {
      window.localStorage.setItem(
        READ_ALERTS_STORAGE_KEY,
        JSON.stringify(allIds),
      );
    } catch {
      // ignore storage quota failures
    }
  }, [incidents]);

  const updatePreferences = useCallback((next: UiPreferences) => {
    setPreferences(next);
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota failures
    }
  }, []);

  const resetPreferences = useCallback(() => {
    setPreferences(DEFAULT_UI_PREFERENCES);
    setDateRange(DEFAULT_UI_PREFERENCES.defaultDateRange);
    try {
      window.localStorage.removeItem(PREFS_STORAGE_KEY);
    } catch {
      // ignore storage quota failures
    }
  }, []);

  const value = useMemo<InvariaContextValue>(
    () => ({
      loading,
      refreshing,
      dateRange,
      setDateRange,
      backendConnected,
      backendHealth,
      systemStatus,
      backendError,
      analyticsSummary,
      conversations,
      incidents,
      policies,
      notifications,
      markNotificationRead,
      markAllNotificationsRead,
      preferences,
      updatePreferences,
      resetPreferences,
      refreshAll,
      evaluateConversation,
      updateIncidentStatus,
      togglePolicy,
      apiBaseUrl: invariaApi.apiBaseUrl,
    }),
    [
      loading,
      refreshing,
      dateRange,
      backendConnected,
      backendHealth,
      systemStatus,
      backendError,
      analyticsSummary,
      conversations,
      incidents,
      policies,
      notifications,
      markNotificationRead,
      markAllNotificationsRead,
      preferences,
      updatePreferences,
      resetPreferences,
      refreshAll,
      evaluateConversation,
      updateIncidentStatus,
      togglePolicy,
    ],
  );

  return (
    <InvariaContext.Provider value={value}>{children}</InvariaContext.Provider>
  );
};

export function useInvaria(): InvariaContextValue {
  const ctx = useContext(InvariaContext);
  if (!ctx) {
    throw new Error('useInvaria must be used inside InvariaProvider');
  }
  return ctx;
}
