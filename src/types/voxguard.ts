export type Severity = 'critical' | 'high' | 'medium' | 'low';

export type DateRangeKey = '24h' | '7d' | '30d' | '90d' | 'all';

export type ReviewStatus =
  | 'Open'
  | 'Acknowledged'
  | 'Under Review'
  | 'Reviewed'
  | 'Resolved'
  | 'Escalated';

export type PolicyCategory =
  | 'PII Exposure'
  | 'Unsafe Responses'
  | 'Unauthorized Commitments'
  | 'Policy Non-Compliance'
  | 'Sensitive Disclosure';

export type TranscriptSegmentSeverity = 'normal' | 'warning' | 'critical';

export interface TranscriptSegment {
  id: string;
  speaker: 'Agent' | 'Caller';
  timestamp: string;
  text: string;
  classification: TranscriptSegmentSeverity;
  violationId?: string;
  policyId?: string;
  policyName?: string;
  category?: PolicyCategory;
  severity?: Severity;
  evidence?: string;
  explanation?: string;
}

export interface ConversationFinding {
  findingId: string;
  conversationId: string;
  policyOrInvariantId: string;
  severity: Severity;
  explanation: string;
  evidence: string;
  timestamp: string;
  segmentId?: string | null;
  category?: PolicyCategory | null;
  ruleVersion: string;
}

export interface ConversationViolation {
  id: string;
  segmentId: string;
  policyId: string;
  policyName: string;
  category: PolicyCategory;
  severity: Severity;
  evidence: string;
  explanation: string;
  confidence: number;
}

export interface InvariantCheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ConversationRecord {
  callId: string;
  agentId: string;
  agentName: string;
  modelVersion: string;
  promptVersion: string;
  workflow: string;
  channel: string;
  startedAt: string;
  durationSec: number;
  language: string;
  callerRef: string;
  policyProfile: string;
  policyVersion: string;
  policyFingerprint: string;
  evaluationHash: string;
  riskScore: number;
  overallSeverity: Severity | 'none';
  complianceStatus: 'Compliant' | 'Flagged' | 'Violation Confirmed';
  summary: string;
  invariantChecks: InvariantCheckResult[];
  findings: ConversationFinding[];
  violations: ConversationViolation[];
  transcript: TranscriptSegment[];
}

export interface ConversationEvaluateInput {
  callId: string;
  agentId: string;
  agentName: string;
  workflow: string;
  channel?: string;
  startedAt: string;
  durationSec: number;
  language?: string;
  callerRef?: string;
  policyProfile?: string;
  transcript: {
    id: string;
    speaker: 'Agent' | 'Caller';
    timestamp: string;
    text: string;
  }[];
  metadata?: Record<string, unknown>;
}

export interface IncidentAuditEntry {
  timestamp: string;
  actor: string;
  action: string;
  note?: string;
}

export interface IncidentRecord {
  incidentId: string;
  callId: string;
  findingId?: string | null;
  policyId: string;
  policyName: string;
  violationCategory: PolicyCategory;
  severity: Severity;
  detectionTimestamp: string;
  agentId: string;
  agentName: string;
  reviewStatus: ReviewStatus;
  evidence: string;
  transcriptExcerpt: {
    speaker: 'Agent' | 'Caller';
    timestamp: string;
    text: string;
  }[];
  detectionExplanation: string;
  recommendedAction: string;
  auditTrail: IncidentAuditEntry[];
}

export interface RegisteredPolicy {
  invariantId: string;
  policyId: string;
  name: string;
  category: PolicyCategory;
  severity: Severity;
  version: string;
  description: string;
  enabled: boolean;
  isDemoRule: boolean;
  ruleOrigin: 'Demonstration Policy' | 'Core Invariant';
  detectionMethod: 'Deterministic Invariant';
}

export interface BackendHealthStatus {
  status: 'ok';
  service: string;
  version: string;
  environment: string;
  engine_mode: 'deterministic';
  policy_version: string;
  registered_invariants_count: number;
  timestamp: string;
}

export interface SystemStatus {
  service: string;
  version: string;
  environment: string;
  engineMode: 'deterministic';
  policyVersion: string;
  policyFingerprint: string;
  registeredRulesCount: number;
  enabledRulesCount: number;
  databaseBackend: 'sqlite';
  databasePath: string;
  databaseStatus: 'connected' | 'error';
  databaseFileExists: boolean;
  timestamp: string;
}

export interface RealTimeSeriesBucket {
  bucket: string;
  label: string;
  evaluations: number;
  findings: number;
}

export interface RecentEvaluationSummary {
  callId: string;
  agentId: string;
  agentName: string;
  workflow: string;
  complianceStatus: 'Compliant' | 'Flagged' | 'Violation Confirmed';
  overallSeverity: Severity | 'none';
  findingsCount: number;
  policyVersion: string;
  evaluatedAt: string;
}

export interface RecentIncidentSummary {
  incidentId: string;
  callId: string;
  policyId: string;
  policyName: string;
  violationCategory: PolicyCategory;
  severity: Severity;
  reviewStatus: ReviewStatus;
  detectionTimestamp: string;
  agentId: string;
}

export interface RealAnalyticsSummary {
  dateRange: DateRangeKey;
  totalEvaluations: number;
  totalConversations: number;
  compliantConversations: number;
  flaggedConversations: number;
  totalFindings: number;
  totalIncidents: number;
  openIncidents: number;
  criticalIncidents: number;
  complianceRate: number | null;
  complianceRateDefinition: string;
  severityBreakdown: Record<string, number>;
  categoryBreakdown: Record<string, number>;
  incidentStatusBreakdown: Record<string, number>;
  timeSeries: RealTimeSeriesBucket[];
  recentEvaluations: RecentEvaluationSummary[];
  recentIncidents: RecentIncidentSummary[];
  policyVersion: string;
  registeredRulesCount: number;
  enabledRulesCount: number;
  evaluationPrecision: number | null;
  evaluationRecall: number | null;
  evaluationMetricsNote: string;
}

export interface UiPreferences {
  defaultDateRange: DateRangeKey;
  compactDensity: boolean;
  showDemoPolicyNotices: boolean;
  operatorActor: string;
}

export type SeriesXAxis = 'time' | 'category' | 'severity' | 'policy';
export type SeriesYAxis =
  | 'violations'
  | 'conversations'
  | 'incidents'
  | 'complianceRate';

export interface AnalyticsSeriesPoint {
  key: string;
  label: string;
  value: number;
  violationsCount: number;
  conversationsCount: number;
  incidentsCount: number;
}

export interface AnalyticsSeriesResponse {
  dateRange: DateRangeKey;
  xAxis: SeriesXAxis;
  yAxis: SeriesYAxis;
  xLabel: string;
  yLabel: string;
  yUnit: 'count' | '%';
  title: string;
  supported: boolean;
  reason?: string | null;
  points: AnalyticsSeriesPoint[];
}
