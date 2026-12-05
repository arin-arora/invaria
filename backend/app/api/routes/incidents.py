from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, HTTPException, Query, Request, status

from app.schemas.incident import IncidentRecordSchema, IncidentStatusUpdateRequest
from app.services.incident_service import IncidentService

router = APIRouter(prefix='/incidents', tags=['Incidents'])


def _get_incident_service(request: Request) -> IncidentService:
    return request.app.state.incident_service


@router.get(
    '',
    response_model=list[IncidentRecordSchema],
    response_model_by_alias=True,
    summary='List persisted safety incidents',
)
def list_incidents(
    request: Request,
    severity: Optional[str] = Query(default=None),
    review_status: Optional[str] = Query(default=None, alias='reviewStatus'),
    category: Optional[str] = Query(default=None),
    agent_id: Optional[str] = Query(default=None, alias='agentId'),
    call_id: Optional[str] = Query(default=None, alias='callId'),
) -> list[IncidentRecordSchema]:
    """List incidents with optional filtering by severity, status, category, agent, or call."""
    service = _get_incident_service(request)
    return service.list_incidents(
        severity=severity,
        review_status=review_status,
        category=category,
        agent_id=agent_id,
        call_id=call_id,
    )


@router.get(
    '/{incident_id}',
    response_model=IncidentRecordSchema,
    response_model_by_alias=True,
    summary='Retrieve a safety incident by ID',
)
def get_incident(
    incident_id: str,
    request: Request,
) -> IncidentRecordSchema:
    """Fetch full incident details including evidence, excerpt, and audit trail."""
    service = _get_incident_service(request)
    inc = service.get_incident(incident_id)
    if inc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f'Incident "{incident_id}" not found.',
        )
    return inc


@router.patch(
    '/{incident_id}',
    response_model=IncidentRecordSchema,
    response_model_by_alias=True,
    summary='Update incident review status',
)
def update_incident(
    incident_id: str,
    payload: IncidentStatusUpdateRequest,
    request: Request,
) -> IncidentRecordSchema:
    """Update incident review status and append an audit trail record."""
    service = _get_incident_service(request)
    updated = service.update_status(
        incident_id=incident_id,
        review_status=payload.review_status,
        actor=payload.actor,
        note=payload.note,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f'Incident "{incident_id}" not found.',
        )
    return updated
