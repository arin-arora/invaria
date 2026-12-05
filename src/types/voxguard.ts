export type Severity = 'critical' | 'high' | 'medium' | 'low';

export type DateRangeKey = '24h' | '7d' | '30d' | '90d';

export type SessionStatus =
  | 'Processing'
  | 'Completed'
  | 'Flagged'
  | 'Requires Review';

export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export type ReviewStatus =
  | 'Open'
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

export interface OverviewKPIs {
  totalCallsMonitored: number;
  callsAnalyzed: number;
  policyViolations: number;
  criticalIncidents: number;
  complianceRate: number;
  avgProcessingLatencyMs: number;
  deltas: {
    totalCalls: string;
    callsAnalyzed: string;
    policyViolations: string;
    criticalIncidents: string;
    complianceRate: string;
    latency: string;
  };
}

export interface TimeSeriesPoint {
  label: string;
  callsMonitored: number;
  callsAnalyzed: number;
  violations: number;
  criticalViolations: number;
}

export interface SeverityBreakdownPoint {
  severity: Severity;
  label: string;
  count: number;
  color: string;
}

export interface CategoryBreakdownPoint {
  category: PolicyCategory;
  shortLabel: string;
  count: number;
  criticalCount: number;
}

export interface PipelineStageStatus {
  id: string;
  name: string;
  description: string;
  status: 'Operational' | 'Degraded' | 'Simulated';
  throughputPerMin: string;
  avgLatencyMs: number;
  queueDepth: number;
}

export interface SystemActivityItem {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  type: 'detection' | 'review' | 'policy' | 'system';
}

export interface LiveSession {
  callId: string;
  agentId: string;
  agentName: string;
  workflow: string;
  startTime: string;
  durationSec: number;
  status: SessionStatus;
  riskLevel: RiskLevel;
  violationCount: number;
  pipelineStage: string;
  language: string;
}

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
  riskScore: number;
  overallSeverity: Severity | 'none';
  complianceStatus: 'Compliant' | 'Flagged' | 'Violation Confirmed';
  summary: string;
  invariantChecks: InvariantCheckResult[];
  violations: ConversationViolation[];
  transcript: TranscriptSegment[];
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

export interface PolicyRule {
  id: string;
  code: string;
  name: string;
  category: PolicyCategory;
  description: string;
  severity: Severity;
  enabled: boolean;
  detectionMethod:
    | 'Deterministic Invariant'
    | 'Semantic Classifier'
    | 'Hybrid Invariant + LLM Judge'
    | 'Pattern + Context Guard';
  ruleSpec: string;
  exampleTrigger: string;
  lastUpdated: string;
  simulatedHits24h: number;
  isDemoPolicy: boolean;
}

export interface AgentStatRecord {
  agentId: string;
  agentName: string;
  workflow: string;
  callsMonitored: number;
  violations: number;
  criticalIncidents: number;
  complianceRate: number;
  avgLatencyMs: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  severity: Severity | 'info';
  read: boolean;
  linkTo: string;
}

export interface InvariaSettings {
  general: {
    workspaceName: string;
    environmentLabel: string;
    timezone: string;
    defaultDateRange: DateRangeKey;
    compactTables: boolean;
  };
  monitoring: {
    targetDailyVolume: number;
    samplingRatePercent: number;
    transcriptRetentionDays: number;
    maskSensitivePreview: boolean;
  };
  detection: {
    confidenceThreshold: number;
    autoEscalateCritical: boolean;
    invariantStrictness: 'Standard' | 'Strict' | 'Audit';
    batchConcurrency: number;
  };
  notifications: {
    criticalIncidentAlerts: boolean;
    escalationAlerts: boolean;
    dailyComplianceDigest: boolean;
    alertDestination: string;
  };
}

/** @deprecated Use InvariaSettings */
export type VoxGuardSettings = InvariaSettings;

export interface OverviewDataset {
  kpis: OverviewKPIs;
  timeSeries: TimeSeriesPoint[];
  severityBreakdown: SeverityBreakdownPoint[];
  categoryBreakdown: CategoryBreakdownPoint[];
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
  dateRange: DateRangeKey | 'all';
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
