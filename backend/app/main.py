from __future__ import annotations

import logging
from typing import Optional

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import analytics, conversations, health, incidents, policies, system
from app.core.config import Settings, get_settings
from app.engine.invariant_registry import InvariantRegistry
from app.engine.rules.demo_policies import build_default_demo_registry
from app.engine.safety_engine import SafetyEngine
from app.repositories.base import RepositoryError, SafetyRepository
from app.repositories.sqlite_repository import SQLiteSafetyRepository
from app.services.incident_service import IncidentService
from app.services.ingestion_service import IngestionService

logger = logging.getLogger('invaria.api')


def create_app(
    settings: Optional[Settings] = None,
    registry: Optional[InvariantRegistry] = None,
    repository: Optional[SafetyRepository] = None,
) -> FastAPI:
    """Create and configure the INVARIA FastAPI application."""
    cfg = settings or get_settings()

    application = FastAPI(
        title=cfg.app_name,
        version=cfg.app_version,
        description=(
            'INVARIA — AI Voice Agent Safety & Invariant Verification Platform. '
            'Trust every interaction.'
        ),
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        allow_credentials=False,
        allow_methods=['GET', 'POST', 'PATCH', 'OPTIONS'],
        allow_headers=['Content-Type', 'Authorization'],
    )

    active_registry = registry if registry is not None else build_default_demo_registry()
    active_repo = (
        repository
        if repository is not None
        else SQLiteSafetyRepository(db_path=cfg.sqlite_db_path)
    )
    engine = SafetyEngine(
        registry=active_registry,
        policy_version=cfg.policy_version,
    )

    application.state.settings = cfg
    application.state.invariant_registry = active_registry
    application.state.safety_engine = engine
    application.state.repository = active_repo
    application.state.ingestion_service = IngestionService(
        engine=engine,
        repository=active_repo,
    )
    application.state.incident_service = IncidentService(repository=active_repo)

    # Root health check and versioned API routes
    application.include_router(health.router)
    application.include_router(health.router, prefix=cfg.api_v1_prefix)
    application.include_router(conversations.router, prefix=cfg.api_v1_prefix)
    application.include_router(incidents.router, prefix=cfg.api_v1_prefix)
    application.include_router(analytics.router, prefix=cfg.api_v1_prefix)
    application.include_router(policies.router, prefix=cfg.api_v1_prefix)
    application.include_router(system.router, prefix=cfg.api_v1_prefix)

    @application.exception_handler(RepositoryError)
    async def repository_error_handler(
        request: Request, exc: RepositoryError
    ) -> JSONResponse:
        logger.exception(
            'Repository error handling %s %s', request.method, request.url.path
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={'detail': 'Database operation failed. Check backend logs.'},
        )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(
        request: Request, exc: Exception
    ) -> JSONResponse:
        logger.exception(
            'Unhandled backend error handling %s %s', request.method, request.url.path
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={'detail': 'Internal backend server error.'},
        )

    return application


app = create_app()
