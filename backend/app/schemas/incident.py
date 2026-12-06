from __future__ import annotations

from typing import Optional, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.conversation import SpeakerRole
from app.schemas.policy import PolicyCategory, Severity

ReviewStatus = Literal[
    'Open',
    'Acknowledged',
    'Under Review',
    'Reviewed',
    'Resolved',
    'Escalated',
]


class TranscriptExcerptLine(BaseModel):
    """Single excerpt turn shown in incident details."""

    speaker: SpeakerRole
    timestamp: str
    text: str


class IncidentAuditEntrySchema(BaseModel):
    """Audit trail entry matching frontend IncidentAuditEntry."""

    timestamp: str
    actor: str
    action: str
    note: Optional[str] = None


class IncidentRecordSchema(BaseModel):
    """Incident schema compatible with frontend IncidentRecord."""

    model_config = ConfigDict(populate_by_name=True)

    incident_id: str = Field(..., min_length=1, alias='incidentId')
    call_id: str = Field(..., min_length=1, alias='callId')
    finding_id: Optional[str] = Field(default=None, alias='findingId')
    policy_id: str = Field(..., min_length=1, alias='policyId')
    policy_name: str = Field(..., min_length=1, alias='policyName')
    violation_category: PolicyCategory = Field(..., alias='violationCategory')
    severity: Severity
    detection_timestamp: str = Field(..., alias='detectionTimestamp')
    agent_id: str = Field(..., min_length=1, alias='agentId')
    agent_name: str = Field(..., alias='agentName')
    review_status: ReviewStatus = Field(default='Open', alias='reviewStatus')
    evidence: str = Field(..., min_length=1)
    transcript_excerpt: list[TranscriptExcerptLine] = Field(
        default_factory=list, alias='transcriptExcerpt'
    )
    detection_explanation: str = Field(..., alias='detectionExplanation')
    recommended_action: str = Field(..., alias='recommendedAction')
    audit_trail: list[IncidentAuditEntrySchema] = Field(
        default_factory=list, alias='auditTrail'
    )


class IncidentStatusUpdateRequest(BaseModel):
    """Payload to update an incident's review status."""

    model_config = ConfigDict(populate_by_name=True)

    review_status: ReviewStatus = Field(..., alias='reviewStatus')
    actor: str = Field(default='Safety Operator', min_length=1, max_length=128)
    note: Optional[str] = Field(default=None, max_length=2000)

    @field_validator('actor')
    @classmethod
    def validate_actor_non_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError('actor must not be blank.')
        return stripped

    @field_validator('note')
    @classmethod
    def normalize_note(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None
