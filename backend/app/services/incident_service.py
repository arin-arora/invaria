from __future__ import annotations

from typing import Optional

from app.repositories.base import SafetyRepository
from app.schemas.incident import IncidentRecordSchema, ReviewStatus


class IncidentService:
    """Coordinates incident retrieval, triage filtering, and status updates."""

    def __init__(self, repository: SafetyRepository) -> None:
        self.repository = repository

    def list_incidents(
        self,
        severity: Optional[str] = None,
        review_status: Optional[str] = None,
        category: Optional[str] = None,
        agent_id: Optional[str] = None,
        call_id: Optional[str] = None,
    ) -> list[IncidentRecordSchema]:
        return self.repository.list_incidents(
            severity=severity,
            review_status=review_status,
            category=category,
            agent_id=agent_id,
            call_id=call_id,
        )

    def get_incident(self, incident_id: str) -> Optional[IncidentRecordSchema]:
        return self.repository.get_incident(incident_id)

    def update_status(
        self,
        incident_id: str,
        review_status: ReviewStatus,
        actor: str,
        note: Optional[str] = None,
    ) -> Optional[IncidentRecordSchema]:
        return self.repository.update_incident_status(
            incident_id=incident_id,
            review_status=review_status,
            actor=actor,
            note=note,
        )
