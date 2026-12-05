from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, Optional

from app.schemas.conversation import ConversationRecordSchema
from app.schemas.incident import IncidentRecordSchema, ReviewStatus
from app.schemas.policy import SafetyFinding


class IdempotencyConflictError(Exception):
    """Raised when the same call_id is submitted with conflicting content under the same policy version."""


class RepositoryError(Exception):
    """Raised on database persistence or transaction failures."""


class SafetyRepository(ABC):
    """Abstract storage boundary so SQLite can be swapped for PostgreSQL later."""

    @abstractmethod
    def save_evaluation_bundle(
        self,
        record: ConversationRecordSchema,
        incidents: list[IncidentRecordSchema],
    ) -> tuple[ConversationRecordSchema, bool]:
        """
        Atomically persist a conversation, its findings, and derived incidents.

        Returns (persisted_record, idempotent_replay).
        """

    @abstractmethod
    def get_conversation(self, call_id: str) -> Optional[ConversationRecordSchema]:
        """Fetch an evaluated conversation by call_id."""

    @abstractmethod
    def get_findings_by_conversation(
        self,
        call_id: str,
        policy_version: Optional[str] = None,
    ) -> list[SafetyFinding]:
        """Retrieve persisted findings for a conversation ID."""

    @abstractmethod
    def list_conversations(self) -> list[ConversationRecordSchema]:
        """List stored conversation records."""

    @abstractmethod
    def list_incidents(
        self,
        severity: Optional[str] = None,
        review_status: Optional[str] = None,
        category: Optional[str] = None,
        agent_id: Optional[str] = None,
        call_id: Optional[str] = None,
    ) -> list[IncidentRecordSchema]:
        """List stored incidents with optional filtering."""

    @abstractmethod
    def get_incident(self, incident_id: str) -> Optional[IncidentRecordSchema]:
        """Fetch a single incident by incident_id."""

    @abstractmethod
    def update_incident_status(
        self,
        incident_id: str,
        review_status: ReviewStatus,
        actor: str,
        note: Optional[str] = None,
    ) -> Optional[IncidentRecordSchema]:
        """Update review status and append an audit trail entry."""

    @abstractmethod
    def get_analytics_summary(self, date_range: str = 'all') -> dict[str, Any]:
        """Aggregate persisted conversation, finding, and incident statistics for a date window."""
