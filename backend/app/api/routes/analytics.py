from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Request
from pydantic import BaseModel

router = APIRouter(prefix='/analytics', tags=['Analytics'])


class AnalyticsSummaryResponse(BaseModel):
    """Summary analytics aggregated directly from persisted SQLite records."""

    totalConversations: int
    compliantConversations: int
    flaggedConversations: int
    totalFindings: int
    totalIncidents: int
    criticalIncidents: int
    complianceRate: float
    severityBreakdown: dict[str, int]
    categoryBreakdown: dict[str, int]
    incidentStatusBreakdown: dict[str, int]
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
def get_analytics_summary(request: Request) -> AnalyticsSummaryResponse:
    """Return real aggregated metrics from persisted SQLite evaluations."""
    repo = request.app.state.repository
    engine = request.app.state.safety_engine
    registry = request.app.state.invariant_registry

    summary = repo.get_analytics_summary()
    return AnalyticsSummaryResponse(
        **summary,
        policyVersion=engine.policy_version,
        registeredRulesCount=registry.count(),
        enabledRulesCount=registry.count(enabled_only=True),
    )
