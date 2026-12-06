from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Query, Request
from pydantic import BaseModel

router = APIRouter(prefix='/analytics', tags=['Analytics'])

DateRangeParam = Literal['24h', '7d', '30d', '90d', 'all']
SeriesXAxis = Literal['time', 'category', 'severity', 'policy']
SeriesYAxis = Literal['violations', 'conversations', 'incidents', 'complianceRate']


class AnalyticsSeriesPoint(BaseModel):
    """Single aggregated point for the interactive two-axis compliance graph."""

    key: str
    label: str
    value: float
    violationsCount: int
    conversationsCount: int
    incidentsCount: int


class AnalyticsSeriesResponse(BaseModel):
    """Structured multi-dimensional series aggregated from persisted SQLite data."""

    dateRange: DateRangeParam
    xAxis: SeriesXAxis
    yAxis: SeriesYAxis
    xLabel: str
    yLabel: str
    yUnit: Literal['count', '%']
    title: str
    supported: bool
    reason: Optional[str] = None
    points: list[AnalyticsSeriesPoint]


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


@router.get(
    '/series',
    response_model=AnalyticsSeriesResponse,
    summary='Retrieve dynamically grouped compliance analytics series',
)
def get_analytics_series(
    request: Request,
    date_range: DateRangeParam = Query(default='all', alias='range'),
    x_axis: SeriesXAxis = Query(default='time', alias='x'),
    y_axis: SeriesYAxis = Query(default='violations', alias='y'),
) -> AnalyticsSeriesResponse:
    """Return read-only aggregated series for selectable X/Y axes and time window."""
    repo = request.app.state.repository
    registry = request.app.state.invariant_registry
    policy_labels = {
        defn.invariant_id: defn.name.replace('Demo ', '', 1)
        for defn in registry.list_definitions()
    }
    series = repo.get_analytics_series(
        date_range=date_range,
        x_axis=x_axis,
        y_axis=y_axis,
        policy_labels=policy_labels,
    )
    return AnalyticsSeriesResponse(**series)
