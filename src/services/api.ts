import type {
  AnalyticsSeriesResponse,
  BackendHealthStatus,
  ConversationEvaluateInput,
  ConversationRecord,
  DateRangeKey,
  IncidentRecord,
  RealAnalyticsSummary,
  RegisteredPolicy,
  ReviewStatus,
  SeriesXAxis,
  SeriesYAxis,
  SystemStatus,
} from '../types/voxguard';

const CONFIGURED_BASE_URL = (
  import.meta.env.VITE_INVARIA_API_URL || ''
).replace(/\/$/, '');

const REQUEST_TIMEOUT_MS = 8000;

export class ApiRequestError extends Error {
  readonly status?: number;
  readonly isNetworkError: boolean;

  constructor(
    message: string,
    options?: { status?: number; isNetworkError?: boolean },
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = options?.status;
    this.isNetworkError = options?.isNetworkError ?? false;
  }
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${CONFIGURED_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = `Backend returned HTTP ${response.status}`;
      try {
        const errorBody = (await response.json()) as { detail?: unknown };
        if (typeof errorBody.detail === 'string' && errorBody.detail.trim()) {
          detail = errorBody.detail;
        } else if (Array.isArray(errorBody.detail) && errorBody.detail.length > 0) {
          detail = JSON.stringify(errorBody.detail[0]);
        }
      } catch {
        // Keep HTTP status detail
      }
      throw new ApiRequestError(detail, {
        status: response.status,
        isNetworkError: false,
      });
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ApiRequestError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiRequestError(
        `Request timed out after ${REQUEST_TIMEOUT_MS / 1000}s while contacting the INVARIA API.`,
        { isNetworkError: true },
      );
    }
    throw new ApiRequestError(
      err instanceof Error
        ? `Unable to reach the INVARIA backend API (${err.message}).`
        : 'Unable to reach the INVARIA backend API.',
      { isNetworkError: true },
    );
  } finally {
    window.clearTimeout(timeout);
  }
}

export const invariaApi = {
  apiBaseUrl: CONFIGURED_BASE_URL || '/api/v1 (via Vite proxy)',

  getHealth(): Promise<BackendHealthStatus> {
    return apiRequest<BackendHealthStatus>('/api/v1/health');
  },

  getSystemStatus(): Promise<SystemStatus> {
    return apiRequest<SystemStatus>('/api/v1/system/status');
  },

  getAnalyticsSummary(
    range: DateRangeKey = 'all',
  ): Promise<RealAnalyticsSummary> {
    return apiRequest<RealAnalyticsSummary>(
      `/api/v1/analytics/summary?range=${encodeURIComponent(range)}`,
    );
  },

  getAnalyticsSeries(
    range: DateRangeKey = 'all',
    xAxis: SeriesXAxis = 'time',
    yAxis: SeriesYAxis = 'violations',
  ): Promise<AnalyticsSeriesResponse> {
    const qs = new URLSearchParams({
      range,
      x: xAxis,
      y: yAxis,
    });
    return apiRequest<AnalyticsSeriesResponse>(
      `/api/v1/analytics/series?${qs.toString()}`,
    );
  },

  getConversations(): Promise<ConversationRecord[]> {
    return apiRequest<ConversationRecord[]>('/api/v1/conversations');
  },

  getConversation(callId: string): Promise<ConversationRecord> {
    return apiRequest<ConversationRecord>(
      `/api/v1/conversations/${encodeURIComponent(callId)}`,
    );
  },

  evaluateConversation(
    payload: ConversationEvaluateInput,
  ): Promise<ConversationRecord> {
    return apiRequest<ConversationRecord>('/api/v1/conversations/evaluate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getIncidents(params?: {
    severity?: string;
    reviewStatus?: string;
    callId?: string;
  }): Promise<IncidentRecord[]> {
    const query = new URLSearchParams();
    if (params?.severity) query.set('severity', params.severity);
    if (params?.reviewStatus) query.set('reviewStatus', params.reviewStatus);
    if (params?.callId) query.set('callId', params.callId);
    const qs = query.toString();
    return apiRequest<IncidentRecord[]>(
      `/api/v1/incidents${qs ? `?${qs}` : ''}`,
    );
  },

  getIncident(incidentId: string): Promise<IncidentRecord> {
    return apiRequest<IncidentRecord>(
      `/api/v1/incidents/${encodeURIComponent(incidentId)}`,
    );
  },

  updateIncidentStatus(
    incidentId: string,
    reviewStatus: ReviewStatus,
    actor: string,
    note?: string,
  ): Promise<IncidentRecord> {
    return apiRequest<IncidentRecord>(
      `/api/v1/incidents/${encodeURIComponent(incidentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          reviewStatus,
          actor,
          note: note?.trim() ? note.trim() : undefined,
        }),
      },
    );
  },

  getPolicies(): Promise<RegisteredPolicy[]> {
    return apiRequest<RegisteredPolicy[]>('/api/v1/policies');
  },

  togglePolicy(
    policyOrInvariantId: string,
    enabled: boolean,
  ): Promise<RegisteredPolicy> {
    return apiRequest<RegisteredPolicy>(
      `/api/v1/policies/${encodeURIComponent(policyOrInvariantId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      },
    );
  },
};
