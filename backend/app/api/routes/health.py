from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel

from app.core.config import get_settings

router = APIRouter(tags=['Health'])


class HealthResponse(BaseModel):
    """Structured health check response for INVARIA API."""

    status: Literal['ok']
    service: str
    version: str
    environment: str
    engine_mode: Literal['deterministic']
    policy_version: str
    registered_invariants_count: int
    timestamp: datetime


@router.get('/health', response_model=HealthResponse, summary='Health Check')
def health_check(request: Request) -> HealthResponse:
    """Return service liveness, deterministic engine mode, and invariant registry count."""
    settings = getattr(request.app.state, 'settings', None) or get_settings()
    registry = getattr(request.app.state, 'invariant_registry', None)
    count = registry.count() if registry is not None else 0
    return HealthResponse(
        status='ok',
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        engine_mode='deterministic',
        policy_version=settings.policy_version,
        registered_invariants_count=count,
        timestamp=datetime.now(timezone.utc),
    )
