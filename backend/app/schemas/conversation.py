from __future__ import annotations

import json
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.policy import PolicyCategory, SafetyFinding, Severity

SpeakerRole = Literal['Agent', 'Caller']
TranscriptSegmentSeverity = Literal['normal', 'warning', 'critical']
ComplianceStatus = Literal['Compliant', 'Flagged', 'Violation Confirmed']


class TranscriptSegmentInput(BaseModel):
    """Single conversation turn submitted for safety verification."""

    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(..., min_length=1, max_length=128)
    speaker: SpeakerRole
    timestamp: str = Field(..., min_length=1, max_length=64)
    text: str = Field(..., min_length=1, max_length=8000)


class TranscriptSegmentRecord(TranscriptSegmentInput):
    """Annotated transcript segment matching frontend TranscriptSegment."""

    classification: TranscriptSegmentSeverity = 'normal'
    violation_id: Optional[str] = Field(default=None, alias='violationId')
    policy_id: Optional[str] = Field(default=None, alias='policyId')
    policy_name: Optional[str] = Field(default=None, alias='policyName')
    category: Optional[PolicyCategory] = None
    severity: Optional[Severity] = None
    evidence: Optional[str] = None
    explanation: Optional[str] = None


class ConversationEventIn(BaseModel):
    """Inbound voice-agent conversation event for deterministic evaluation."""

    model_config = ConfigDict(populate_by_name=True)

    call_id: str = Field(..., min_length=1, max_length=128, alias='callId')
    agent_id: str = Field(..., min_length=1, max_length=128, alias='agentId')
    agent_name: str = Field(default='Voice Agent', max_length=256, alias='agentName')
    model_version: str = Field(default='unknown', max_length=128, alias='modelVersion')
    prompt_version: str = Field(default='unknown', max_length=128, alias='promptVersion')
    workflow: str = Field(default='General', max_length=256)
    channel: str = Field(default='Simulated', max_length=128)
    started_at: str = Field(..., min_length=1, max_length=64, alias='startedAt')
    duration_sec: int = Field(default=0, ge=0, le=86400, alias='durationSec')
    language: str = Field(default='en-IN', max_length=64)
    caller_ref: str = Field(default='MASKED', max_length=128, alias='callerRef')
    policy_profile: str = Field(default='Default Guard', max_length=256, alias='policyProfile')
    transcript: list[TranscriptSegmentInput] = Field(..., min_length=1, max_length=500)
    metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator('metadata')
    @classmethod
    def validate_metadata_size(cls, value: dict[str, Any]) -> dict[str, Any]:
        if len(value) > 50:
            raise ValueError('metadata cannot contain more than 50 keys.')
        serialized = json.dumps(value, default=str)
        if len(serialized) > 16384:
            raise ValueError('metadata serialized payload exceeds 16384 bytes.')
        return value


class InvariantCheckResultSchema(BaseModel):
    """Per-invariant pass/fail check summary matching frontend InvariantCheckResult."""

    name: str = Field(..., min_length=1)
    passed: bool
    detail: str = Field(..., min_length=1)


class ConversationViolationSchema(BaseModel):
    """Violation projection compatible with frontend ConversationViolation."""

    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(..., min_length=1)
    segment_id: str = Field(..., min_length=1, alias='segmentId')
    policy_id: str = Field(..., min_length=1, alias='policyId')
    policy_name: str = Field(..., min_length=1, alias='policyName')
    category: PolicyCategory
    severity: Severity
    evidence: str = Field(..., min_length=1)
    explanation: str = Field(..., min_length=1)
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)


class ConversationRecordSchema(BaseModel):
    """Full evaluated conversation record compatible with frontend ConversationRecord."""

    model_config = ConfigDict(populate_by_name=True)

    call_id: str = Field(..., min_length=1, alias='callId')
    agent_id: str = Field(..., min_length=1, alias='agentId')
    agent_name: str = Field(..., alias='agentName')
    model_version: str = Field(..., alias='modelVersion')
    prompt_version: str = Field(..., alias='promptVersion')
    workflow: str
    channel: str
    started_at: str = Field(..., alias='startedAt')
    duration_sec: int = Field(..., ge=0, alias='durationSec')
    language: str
    caller_ref: str = Field(..., alias='callerRef')
    policy_profile: str = Field(..., alias='policyProfile')
    risk_score: int = Field(..., ge=0, le=100, alias='riskScore')
    overall_severity: Literal['critical', 'high', 'medium', 'low', 'none'] = Field(
        ..., alias='overallSeverity'
    )
    compliance_status: ComplianceStatus = Field(..., alias='complianceStatus')
    summary: str
    invariant_checks: list[InvariantCheckResultSchema] = Field(
        default_factory=list, alias='invariantChecks'
    )
    violations: list[ConversationViolationSchema] = Field(default_factory=list)
    transcript: list[TranscriptSegmentRecord] = Field(default_factory=list)
    findings: list[SafetyFinding] = Field(default_factory=list)
    policy_version: str = Field(default='0.1.0-init', alias='policyVersion')
    policy_fingerprint: Optional[str] = Field(default=None, alias='policyFingerprint')
    evaluation_hash: Optional[str] = Field(default=None, alias='evaluationHash')
    idempotent_replay: bool = Field(default=False, alias='idempotentReplay')
