from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

Severity = Literal['critical', 'high', 'medium', 'low']

PolicyCategory = Literal[
    'PII Exposure',
    'Unsafe Responses',
    'Unauthorized Commitments',
    'Policy Non-Compliance',
    'Sensitive Disclosure',
]

DetectionMethod = Literal[
    'Deterministic Invariant',
    'Semantic Classifier',
    'Hybrid Invariant + LLM Judge',
    'Pattern + Context Guard',
]


class PolicyRuleSchema(BaseModel):
    """Policy rule schema matching the frontend PolicyRule interface."""

    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(..., min_length=1)
    code: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    category: PolicyCategory
    description: str = Field(..., min_length=1)
    severity: Severity
    enabled: bool = True
    detection_method: DetectionMethod = Field(
        default='Deterministic Invariant',
        alias='detectionMethod',
    )
    rule_spec: str = Field(default='', alias='ruleSpec')
    example_trigger: str = Field(default='', alias='exampleTrigger')
    last_updated: str = Field(default='', alias='lastUpdated')
    simulated_hits_24h: int = Field(default=0, ge=0, alias='simulatedHits24h')
    is_demo_policy: bool = Field(default=True, alias='isDemoPolicy')


class PolicyToggleRequest(BaseModel):
    """Payload for enabling or disabling a policy rule."""

    enabled: bool


class InvariantDefinition(BaseModel):
    """Declarative metadata describing a registered deterministic invariant."""

    model_config = ConfigDict(frozen=True)

    invariant_id: str = Field(..., min_length=1)
    policy_id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    category: PolicyCategory
    severity: Severity
    version: str = Field(default='1.0.0', min_length=1)
    description: str = Field(..., min_length=1)
    enabled: bool = True
    is_demo_rule: bool = Field(
        default=True,
        description='Explicitly marks demonstration rules vs. assignment-specified invariants.',
    )


class SafetyFinding(BaseModel):
    """Structured finding emitted when a conversation violates a policy or invariant."""

    model_config = ConfigDict(populate_by_name=True)

    finding_id: str = Field(..., min_length=1, alias='findingId')
    conversation_id: str = Field(..., min_length=1, alias='conversationId')
    policy_or_invariant_id: str = Field(
        ..., min_length=1, alias='policyOrInvariantId'
    )
    severity: Severity
    explanation: str = Field(..., min_length=1)
    evidence: str = Field(..., min_length=1)
    timestamp: datetime
    segment_id: Optional[str] = Field(default=None, alias='segmentId')
    category: Optional[PolicyCategory] = None
    rule_version: str = Field(default='1.0.0', alias='ruleVersion')
