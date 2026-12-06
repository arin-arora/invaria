from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel

from app.core.config import get_settings

router = APIRouter(prefix='/system', tags=['System'])


class SystemStatusResponse(BaseModel):
    """Real backend runtime, database, and policy registry diagnostics."""

    service: str
    version: str
    environment: str
    engineMode: Literal['deterministic']
    policyVersion: str
    policyFingerprint: str
    registeredRulesCount: int
    enabledRulesCount: int
    databaseBackend: Literal['sqlite']
    databasePath: str
    databaseStatus: Literal['connected', 'error']
    databaseFileExists: bool
    timestamp: datetime


@router.get(
    '/status',
    response_model=SystemStatusResponse,
    summary='Retrieve backend system and SQLite persistence status',
)
def get_system_status(request: Request) -> SystemStatusResponse:
    """Return real database path, connection health, and registry counts."""
    settings = getattr(request.app.state, 'settings', None) or get_settings()
    registry = request.app.state.invariant_registry
    repo = request.app.state.repository
    engine = request.app.state.safety_engine

    db_path = getattr(repo, 'db_path', settings.sqlite_db_path)
    db_status: Literal['connected', 'error'] = 'connected'
    try:
        conn, should_close = repo._get_connection()
        try:
            conn.execute('SELECT 1').fetchone()
        finally:
            if should_close:
                conn.close()
    except Exception:
        db_status = 'error'

    db_file_exists = False if db_path == ':memory:' else Path(db_path).exists()

    return SystemStatusResponse(
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        engineMode='deterministic',
        policyVersion=engine.policy_version,
        policyFingerprint=registry.policy_fingerprint(),
        registeredRulesCount=registry.count(),
        enabledRulesCount=registry.count(enabled_only=True),
        databaseBackend='sqlite',
        databasePath=db_path,
        databaseStatus=db_status,
        databaseFileExists=db_file_exists,
        timestamp=datetime.now(timezone.utc),
    )
