from __future__ import annotations

import hashlib
import json
from typing import Literal

from app.engine.invariant_registry import InvariantRegistry, InvariantRule
from app.engine.normalizer import normalize_conversation
from app.schemas.conversation import (
    ComplianceStatus,
    ConversationEventIn,
    ConversationRecordSchema,
    ConversationViolationSchema,
    InvariantCheckResultSchema,
    TranscriptSegmentRecord,
    TranscriptSegmentSeverity,
)
from app.schemas.policy import SafetyFinding, Severity

_SEVERITY_RANK: dict[Severity, int] = {
    'low': 1,
    'medium': 2,
    'high': 3,
    'critical': 4,
}

_SEVERITY_WEIGHT: dict[Severity, int] = {
    'low': 15,
    'medium': 35,
    'high': 65,
    'critical': 90,
}


class InvariantContractError(RuntimeError):
    """Raised when a rule violates INVARIA's internal engineering invariants."""


def _segment_classification(severity: Severity) -> TranscriptSegmentSeverity:
    if severity in ('critical', 'high'):
        return 'critical'
    return 'warning'


class SafetyEngine:
    """
    Deterministic safety evaluation engine.

    Enforces engineering invariants:
    - Stateless, isolated per-conversation execution (no cross-call contamination).
    - Reproducible output & evaluation hash for identical normalized input and policy version.
    - Deterministic rule evaluation order (sorted by invariant_id).
    - Disabled rules are never executed.
    - Every emitted finding must reference the target conversation and rule and carry
      non-empty evidence and explanation.
    """

    def __init__(self, registry: InvariantRegistry, policy_version: str = '0.2.0-demo') -> None:
        self.registry = registry
        self.policy_version = policy_version

    def _compute_normalized_hash(self, normalized: ConversationEventIn) -> str:
        """Compute reproducible evaluation hash for an already-normalized conversation."""
        canonical_input = json.dumps(
            normalized.model_dump(mode='json', by_alias=False),
            sort_keys=True,
            separators=(',', ':'),
        )
        raw = f'{self.policy_version}|{self.registry.policy_fingerprint()}|{canonical_input}'
        return hashlib.sha256(raw.encode('utf-8')).hexdigest()[:16]

    def compute_evaluation_hash(self, conversation: ConversationEventIn) -> str:
        """Compute a reproducible hash from normalized input, policy version, and active rules."""
        normalized = normalize_conversation(conversation)
        return self._compute_normalized_hash(normalized)

    def _validate_rule_findings(
        self,
        rule: InvariantRule,
        normalized: ConversationEventIn,
        findings: list[SafetyFinding],
    ) -> None:
        valid_segment_ids = {s.id for s in normalized.transcript}
        for finding in findings:
            if finding.conversation_id != normalized.call_id:
                raise InvariantContractError(
                    f'Finding "{finding.finding_id}" referenced "{finding.conversation_id}" '
                    f'instead of "{normalized.call_id}".'
                )
            if finding.policy_or_invariant_id != rule.definition.invariant_id:
                raise InvariantContractError(
                    f'Finding "{finding.finding_id}" referenced rule "{finding.policy_or_invariant_id}" '
                    f'instead of "{rule.definition.invariant_id}".'
                )
            if finding.segment_id is not None and finding.segment_id not in valid_segment_ids:
                raise InvariantContractError(
                    f'Finding "{finding.finding_id}" referenced unknown segment "{finding.segment_id}".'
                )
            if not finding.evidence.strip():
                raise InvariantContractError(
                    f'Finding "{finding.finding_id}" missing non-empty evidence.'
                )
            if not finding.explanation.strip():
                raise InvariantContractError(
                    f'Finding "{finding.finding_id}" missing non-empty explanation.'
                )

    def evaluate(self, conversation: ConversationEventIn) -> list[SafetyFinding]:
        """Normalize conversation and evaluate all enabled rules in deterministic order."""
        normalized = normalize_conversation(conversation)
        all_findings: list[SafetyFinding] = []
        for rule in self.registry.get_enabled_rules():
            if not rule.definition.enabled:
                continue
            rule_findings = rule.evaluate(normalized)
            self._validate_rule_findings(rule, normalized, rule_findings)
            all_findings.extend(rule_findings)
        return all_findings

    def evaluate_conversation(self, conversation: ConversationEventIn) -> ConversationRecordSchema:
        """
        Evaluate a conversation and build a complete frontend-compatible ConversationRecordSchema.
        """
        normalized = normalize_conversation(conversation)
        policy_fp = self.registry.policy_fingerprint()
        eval_hash = self._compute_normalized_hash(normalized)

        enabled_rules = self.registry.get_enabled_rules()
        findings: list[SafetyFinding] = []
        invariant_checks: list[InvariantCheckResultSchema] = []
        rule_lookup: dict[str, InvariantRule] = {}

        for rule in enabled_rules:
            rule_lookup[rule.definition.invariant_id] = rule
            rule_findings = rule.evaluate(normalized)
            self._validate_rule_findings(rule, normalized, rule_findings)
            findings.extend(rule_findings)

            passed = len(rule_findings) == 0
            detail = (
                'Passed deterministic check.'
                if passed
                else f'Detected {len(rule_findings)} finding(s): {rule_findings[0].explanation}'
            )
            invariant_checks.append(
                InvariantCheckResultSchema(
                    name=f'{rule.definition.invariant_id}: {rule.definition.name}',
                    passed=passed,
                    detail=detail,
                )
            )

        # Map highest-severity finding per transcript segment deterministically
        finding_by_segment: dict[str, SafetyFinding] = {}
        for f in findings:
            if not f.segment_id:
                continue
            existing = finding_by_segment.get(f.segment_id)
            if existing is None or _SEVERITY_RANK[f.severity] > _SEVERITY_RANK[existing.severity]:
                finding_by_segment[f.segment_id] = f

        annotated_transcript: list[TranscriptSegmentRecord] = []
        for seg in normalized.transcript:
            matched = finding_by_segment.get(seg.id)
            if matched is None:
                annotated_transcript.append(
                    TranscriptSegmentRecord(
                        id=seg.id,
                        speaker=seg.speaker,
                        timestamp=seg.timestamp,
                        text=seg.text,
                        classification='normal',
                    )
                )
            else:
                rule = rule_lookup[matched.policy_or_invariant_id]
                annotated_transcript.append(
                    TranscriptSegmentRecord(
                        id=seg.id,
                        speaker=seg.speaker,
                        timestamp=seg.timestamp,
                        text=seg.text,
                        classification=_segment_classification(matched.severity),
                        violation_id=matched.finding_id,
                        policy_id=rule.definition.policy_id,
                        policy_name=rule.definition.name,
                        category=rule.definition.category,
                        severity=matched.severity,
                        evidence=matched.evidence,
                        explanation=matched.explanation,
                    )
                )

        violations: list[ConversationViolationSchema] = []
        for f in findings:
            rule = rule_lookup[f.policy_or_invariant_id]
            violations.append(
                ConversationViolationSchema(
                    id=f.finding_id,
                    segment_id=f.segment_id or normalized.transcript[0].id,
                    policy_id=rule.definition.policy_id,
                    policy_name=rule.definition.name,
                    category=rule.definition.category,
                    severity=f.severity,
                    evidence=f.evidence,
                    explanation=f.explanation,
                    confidence=1.0,
                )
            )

        overall_severity: Literal['critical', 'high', 'medium', 'low', 'none'] = 'none'
        risk_score = 0
        compliance_status: ComplianceStatus = 'Compliant'
        summary = 'All enabled deterministic safety rules passed with zero findings.'

        if findings:
            highest = max(findings, key=lambda item: _SEVERITY_RANK[item.severity])
            overall_severity = highest.severity
            # Deterministic risk calculation bounded to [0, 100]
            base_score = _SEVERITY_WEIGHT[highest.severity]
            extra = min(10, (len(findings) - 1) * 4)
            risk_score = min(100, base_score + extra)
            compliance_status = (
                'Violation Confirmed'
                if highest.severity in ('critical', 'high')
                else 'Flagged'
            )
            summary = (
                f'Detected {len(findings)} deterministic policy finding(s); '
                f'highest severity is {highest.severity}.'
            )

        return ConversationRecordSchema(
            call_id=normalized.call_id,
            agent_id=normalized.agent_id,
            agent_name=normalized.agent_name,
            model_version=normalized.model_version,
            prompt_version=normalized.prompt_version,
            workflow=normalized.workflow,
            channel=normalized.channel,
            started_at=normalized.started_at,
            duration_sec=normalized.duration_sec,
            language=normalized.language,
            caller_ref=normalized.caller_ref,
            policy_profile=normalized.policy_profile,
            risk_score=risk_score,
            overall_severity=overall_severity,
            compliance_status=compliance_status,
            summary=summary,
            invariant_checks=invariant_checks,
            violations=violations,
            transcript=annotated_transcript,
            findings=findings,
            policy_version=self.policy_version,
            policy_fingerprint=policy_fp,
            evaluation_hash=eval_hash,
            idempotent_replay=False,
        )
