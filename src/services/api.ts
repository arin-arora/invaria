import {
  DEFAULT_SETTINGS,
  MOCK_AGENT_STATS,
  MOCK_CONVERSATIONS,
  MOCK_INCIDENTS,
  MOCK_LIVE_SESSIONS,
  MOCK_NOTIFICATIONS,
  MOCK_PIPELINE_STAGES,
  MOCK_POLICIES,
  MOCK_SYSTEM_ACTIVITY,
  OVERVIEW_DATASETS,
} from '../data/mockData';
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
  RealAnalyticsSummary,
  ReviewStatus,
  SystemActivityItem,
} from '../types/voxguard';

/**
 * INVARIA API Client Interface.
 *
 * Designed as a clean abstraction boundary so the current in-memory
 * simulated implementation can be swapped for FastAPI REST endpoints
 * (e.g. GET /api/v1/overview, PATCH /api/v1/incidents/:id) without
 * changing UI components.
 */
export interface InvariaApiClient {
  readonly mode: 'simulated' | 'remote';
  readonly baseUrl: string;
  getOverview(range: DateRangeKey): Promise<OverviewDataset>;
  getPipelineStages(): Promise<PipelineStageStatus[]>;
  getSystemActivity(): Promise<SystemActivityItem[]>;
  getLiveSessions(): Promise<LiveSession[]>;
  getConversations(): Promise<ConversationRecord[]>;
  getConversationById(callId: string): Promise<ConversationRecord | undefined>;
  getIncidents(): Promise<IncidentRecord[]>;
  updateIncidentStatus(
    incidentId: string,
    status: ReviewStatus,
    actor: string,
    note?: string,
  ): Promise<IncidentRecord>;
  getPolicies(): Promise<PolicyRule[]>;
  togglePolicy(policyId: string, enabled: boolean): Promise<PolicyRule>;
  getAgentStats(): Promise<AgentStatRecord[]>;
  getNotifications(): Promise<NotificationItem[]>;
  getSettings(): Promise<InvariaSettings>;
  saveSettings(settings: InvariaSettings): Promise<InvariaSettings>;
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

class MockInvariaApiClient implements InvariaApiClient {
  public readonly mode = 'simulated' as const;
  public readonly baseUrl = '/api/v1 (Simulated Local Store)';

  private incidents: IncidentRecord[] = clone(MOCK_INCIDENTS);
  private policies: PolicyRule[] = clone(MOCK_POLICIES);
  private settings: InvariaSettings = clone(DEFAULT_SETTINGS);

  async getOverview(range: DateRangeKey): Promise<OverviewDataset> {
    return clone(OVERVIEW_DATASETS[range]);
  }

  async getPipelineStages(): Promise<PipelineStageStatus[]> {
    return clone(MOCK_PIPELINE_STAGES);
  }

  async getSystemActivity(): Promise<SystemActivityItem[]> {
    return clone(MOCK_SYSTEM_ACTIVITY);
  }

  async getLiveSessions(): Promise<LiveSession[]> {
    return clone(MOCK_LIVE_SESSIONS);
  }

  async getConversations(): Promise<ConversationRecord[]> {
    return clone(MOCK_CONVERSATIONS);
  }

  async getConversationById(callId: string): Promise<ConversationRecord | undefined> {
    const found = MOCK_CONVERSATIONS.find((c) => c.callId === callId);
    return found ? clone(found) : undefined;
  }

  async getIncidents(): Promise<IncidentRecord[]> {
    return clone(this.incidents);
  }

  async updateIncidentStatus(
    incidentId: string,
    status: ReviewStatus,
    actor: string,
    note?: string,
  ): Promise<IncidentRecord> {
    const idx = this.incidents.findIndex((inc) => inc.incidentId === incidentId);
    if (idx === -1) {
      throw new Error(`Incident ${incidentId} not found`);
    }
    const nowLabel = new Date().toLocaleTimeString('en-GB', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const actionLabel =
      status === 'Reviewed'
        ? 'Marked as Reviewed'
        : status === 'Resolved'
          ? 'Resolved Incident'
          : status === 'Escalated'
            ? 'Escalated Incident'
            : `Updated status to ${status}`;

    const updated: IncidentRecord = {
      ...this.incidents[idx],
      reviewStatus: status,
      auditTrail: [
        ...this.incidents[idx].auditTrail,
        {
          timestamp: `2026-12-03 ${nowLabel} IST`,
          actor,
          action: actionLabel,
          note,
        },
      ],
    };
    this.incidents[idx] = updated;
    return clone(updated);
  }

  async getPolicies(): Promise<PolicyRule[]> {
    return clone(this.policies);
  }

  async togglePolicy(policyId: string, enabled: boolean): Promise<PolicyRule> {
    const idx = this.policies.findIndex((p) => p.id === policyId);
    if (idx === -1) {
      throw new Error(`Policy ${policyId} not found`);
    }
    this.policies[idx] = {
      ...this.policies[idx],
      enabled,
      lastUpdated: '2026-12-03',
    };
    return clone(this.policies[idx]);
  }

  async getAgentStats(): Promise<AgentStatRecord[]> {
    return clone(MOCK_AGENT_STATS);
  }

  async getNotifications(): Promise<NotificationItem[]> {
    return clone(MOCK_NOTIFICATIONS);
  }

  async getSettings(): Promise<InvariaSettings> {
    return clone(this.settings);
  }

  async saveSettings(settings: InvariaSettings): Promise<InvariaSettings> {
    this.settings = clone(settings);
    return clone(this.settings);
  }
}

export const invariaApi: InvariaApiClient = new MockInvariaApiClient();

export class ApiRequestError extends Error {
  public readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

async function fetchBackendJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiRequestError(
      'Unable to reach the INVARIA backend API. Verify the FastAPI server is running.',
      null,
    );
  }

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload?.detail) detail = `${detail}: ${payload.detail}`;
    } catch {
      // Ignore non-JSON error body
    }
    throw new ApiRequestError(detail, response.status);
  }

  return (await response.json()) as T;
}

export const backendApi = {
  getHealth(signal?: AbortSignal): Promise<BackendHealthStatus> {
    return fetchBackendJson<BackendHealthStatus>('/api/v1/health', signal);
  },
  getAnalyticsSummary(
    range: DateRangeKey | 'all',
    signal?: AbortSignal,
  ): Promise<RealAnalyticsSummary> {
    return fetchBackendJson<RealAnalyticsSummary>(
      `/api/v1/analytics/summary?range=${encodeURIComponent(range)}`,
      signal,
    );
  },
};
