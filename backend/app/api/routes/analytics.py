from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Query, Request
from pydantic import BaseModel

router = APIRouter(prefix='/analytics', tags=['Analytics'])

DateRangeParam = Literal['24h', '7d', '30d', '90d', 'all']


class TimeSeriesBucket(BaseModel):
    """Real evaluation activity bucket aggregated from persisted runs."""

    bucket: str
    label: str
    evaluations: int
    findings: int


class RecentEvaluationSummary(BaseModel):
    """Lightweight summary of a recent persisted evaluation run."""

    callId: str
    agentId: str
    agentName: str
    workflow: str
    complianceStatus: str
    overallSeverity: str
    findingsCount: int
    policyVersion: str
    evaluatedAt: str


class RecentIncidentSummary(BaseModel):
    """Lightweight summary of a recent persisted safety incident."""

    incidentId: str
    callId: str
    policyId: str
    policyName: str
    violationCategory: str
    severity: str
    reviewStatus: str
    detectionTimestamp: str
    agentId: str


class AnalyticsSummaryResponse(BaseModel):
    """Summary analytics aggregated directly from persisted SQLite records."""

    dateRange: DateRangeParam
    totalEvaluations: int
    totalConversations: int
    compliantConversations: int
    flaggedConversations: int
    totalFindings: int
    totalIncidents: int
    openIncidents: int
    criticalIncidents: int
    complianceRate: Optional[float] = None
    complianceRateDefinition: str
    severityBreakdown: dict[str, int]
    categoryBreakdown: dict[str, int]
    incidentStatusBreakdown: dict[str, int]
    timeSeries: list[TimeSeriesBucket]
    recentEvaluations: list[RecentEvaluationSummary]
    recentIncidents: list[RecentIncidentSummary]
    policyVersion: str
    registeredRulesCount: int
    enabledRulesCount: int
    evaluationPrecision: Optional[float] = None
    evaluationRecall: Optional[float] = None
    evaluationMetricsNote: str


@router.get(
    '/summary',
    response_model=AnalyticsSummaryResponse,
    summary='Retrieve aggregated safety analytics from persisted evaluations',
)
def get_analytics_summary(
    request: Request,
    date_range: DateRangeParam = Query(default='all', alias='range'),
) -> AnalyticsSummaryResponse:
    """Return real aggregated metrics from persisted SQLite evaluations."""
    repo = request.app.state.repository
    engine = request.app.state.safety_engine
    registry = request.app.state.invariant_registry

    summary = repo.get_analytics_summary(date_range=date_range)
    return AnalyticsSummaryResponse(
        **summary,
        policyVersion=engine.policy_version,
        registeredRulesCount=registry.count(),
        enabledRulesCount=registry.count(enabled_only=True),
    )
