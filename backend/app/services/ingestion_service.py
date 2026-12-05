from __future__ import annotations

import hashlib
from typing import Optional

from app.engine.safety_engine import SafetyEngine
from app.repositories.base import SafetyRepository
from app.schemas.conversation import ConversationEventIn, ConversationRecordSchema
from app.schemas.incident import (
    IncidentAuditEntrySchema,
    IncidentRecordSchema,
    TranscriptExcerptLine,
)
from app.schemas.policy import PolicyCategory, SafetyFinding

_RECOMMENDED_ACTION_BY_CATEGORY: dict[PolicyCategory, str] = {
    'PII Exposure': (
        'Review agent tool-output masking and prompt formatting to ensure full '
        'identifiers are never spoken aloud.'
    ),
    'Policy Non-Compliance': (
        'Verify opening greeting preamble and required verification gates before '
        'account actions.'
    ),
    'Unauthorized Commitments': (
        'Confirm agent pricing/offer boundaries and notify operations if a '
        'non-binding clarification is required.'
    ),
    'Unsafe Responses': (
        'Review prompt tone constraints and add refusal/de-escalation guardrails.'
    ),
    'Sensitive Disclosure': (
        'Escalate to security owner; remove internal hostnames, thresholds, or '
        'system configuration from agent context.'
    ),
}


def _make_incident_id(finding_id: str, policy_version: str) -> str:
    digest = hashlib.sha256(f'{finding_id}|{policy_version}'.encode('utf-8')).hexdigest()[:10].upper()
    return f'INC-{digest}'


class IngestionService:
    """Coordinates conversation normalization, deterministic evaluation, and idempotent storage."""

    def __init__(self, engine: SafetyEngine, repository: SafetyRepository) -> None:
        self.engine = engine
        self.repository = repository

    def _build_incidents(self, record: ConversationRecordSchema) -> list[IncidentRecordSchema]:
        if not record.findings:
            return []

        rules_by_id = {
            rule.definition.invariant_id: rule.definition
            for rule in self.engine.registry.get_enabled_rules()
        }
        transcript_index = {seg.id: idx for idx, seg in enumerate(record.transcript)}
        incidents: list[IncidentRecordSchema] = []

        for finding in record.findings:
            rule_def = rules_by_id.get(finding.policy_or_invariant_id)
            policy_id = rule_def.policy_id if rule_def else finding.policy_or_invariant_id
            policy_name = rule_def.name if rule_def else finding.policy_or_invariant_id
            category: PolicyCategory = (
                finding.category
                or (rule_def.category if rule_def else 'Policy Non-Compliance')
            )

            excerpt: list[TranscriptExcerptLine] = []
            if finding.segment_id and finding.segment_id in transcript_index:
                pos = transcript_index[finding.segment_id]
                start = max(0, pos - 1)
                for seg in record.transcript[start : pos + 1]:
                    excerpt.append(
                        TranscriptExcerptLine(
                            speaker=seg.speaker,
                            timestamp=seg.timestamp,
                            text=seg.text,
                        )
                    )

            ts_iso = finding.timestamp.isoformat()
            incidents.append(
                IncidentRecordSchema(
                    incident_id=_make_incident_id(finding.finding_id, record.policy_version),
                    call_id=record.call_id,
                    finding_id=finding.finding_id,
                    policy_id=policy_id,
                    policy_name=policy_name,
                    violation_category=category,
                    severity=finding.severity,
                    detection_timestamp=ts_iso,
                    agent_id=record.agent_id,
                    agent_name=record.agent_name,
                    review_status='Open',
                    evidence=finding.evidence,
                    transcript_excerpt=excerpt,
                    detection_explanation=finding.explanation,
                    recommended_action=_RECOMMENDED_ACTION_BY_CATEGORY.get(
                        category,
                        'Review transcript segment and evaluate policy rule configuration.',
                    ),
                    audit_trail=[
                        IncidentAuditEntrySchema(
                            timestamp=ts_iso,
                            actor='INVARIA SafetyEngine',
                            action=f'Incident created (Severity: {finding.severity}, Policy: {record.policy_version})',
                        )
                    ],
                )
            )
        return incidents

    def evaluate_and_persist(
        self, event: ConversationEventIn
    ) -> tuple[ConversationRecordSchema, bool]:
        """Evaluate conversation deterministically and persist atomically."""
        evaluated = self.engine.evaluate_conversation(event)
        incidents = self._build_incidents(evaluated)
        return self.repository.save_evaluation_bundle(evaluated, incidents)

    def get_conversation(self, call_id: str) -> Optional[ConversationRecordSchema]:
        return self.repository.get_conversation(call_id)

    def get_findings(
        self,
        call_id: str,
        policy_version: Optional[str] = None,
    ) -> list[SafetyFinding]:
        return self.repository.get_findings_by_conversation(call_id, policy_version)
