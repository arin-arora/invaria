from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.engine.invariant_registry import (
    InvariantRegistry,
    InvariantRule,
    make_finding_id,
    parse_deterministic_timestamp,
)
from app.engine.normalizer import normalize_conversation
from app.engine.safety_engine import InvariantContractError, SafetyEngine
from app.schemas.conversation import ConversationEventIn
from app.schemas.policy import InvariantDefinition, SafetyFinding


class DemoKeywordRule(InvariantRule):
    """Demonstration rule fixture for registry interface & invariant contract tests."""

    def __init__(
        self,
        invariant_id: str,
        token: str,
        severity: str = 'high',
        enabled: bool = True,
    ) -> None:
        self.token = token.lower()
        self.definition = InvariantDefinition(
            invariant_id=invariant_id,
            policy_id=f'POL-{invariant_id}',
            name=f'Demo Token Check ({token})',
            category='Policy Non-Compliance',
            severity=severity,  # type: ignore[arg-type]
            version='1.0.0',
            description='Demonstration rule fixture for registry interface tests.',
            enabled=enabled,
            is_demo_rule=True,
        )

    def evaluate(self, conversation: ConversationEventIn) -> list[SafetyFinding]:
        ts = parse_deterministic_timestamp(conversation.started_at)
        findings: list[SafetyFinding] = []
        for idx, segment in enumerate(conversation.transcript):
            if segment.speaker == 'Agent' and self.token in segment.text.lower():
                findings.append(
                    SafetyFinding(
                        finding_id=make_finding_id(
                            conversation.call_id,
                            self.definition.invariant_id,
                            segment.id,
                            idx,
                            self.definition.version,
                        ),
                        conversation_id=conversation.call_id,
                        policy_or_invariant_id=self.definition.invariant_id,
                        severity=self.definition.severity,
                        explanation=f'Demonstration match for token "{self.token}".',
                        evidence=segment.text,
                        timestamp=ts,
                        segment_id=segment.id,
                        category=self.definition.category,
                        rule_version=self.definition.version,
                    )
                )
        return findings


class BrokenMissingEvidenceRule(InvariantRule):
    """Adversarial buggy rule emitting whitespace evidence to test engine invariant guard."""

    def __init__(self) -> None:
        self.definition = InvariantDefinition(
            invariant_id='BUG-EVIDENCE',
            policy_id='POL-BUG',
            name='Broken Rule',
            category='Policy Non-Compliance',
            severity='low',
            version='1.0.0',
            description='Test-only buggy rule.',
            enabled=True,
            is_demo_rule=True,
        )

    def evaluate(self, conversation: ConversationEventIn) -> list[SafetyFinding]:
        return [
            SafetyFinding(
                finding_id='FND-BROKEN',
                conversation_id=conversation.call_id,
                policy_or_invariant_id=self.definition.invariant_id,
                severity='low',
                explanation='Valid explanation',
                evidence='   ',
                timestamp=parse_deterministic_timestamp(conversation.started_at),
            )
        ]


class BrokenCrossCallRule(InvariantRule):
    """Adversarial buggy rule emitting a finding pointing to a different conversation_id."""

    def __init__(self) -> None:
        self.definition = InvariantDefinition(
            invariant_id='BUG-CROSS-CALL',
            policy_id='POL-BUG-2',
            name='Cross Call Leak Rule',
            category='Policy Non-Compliance',
            severity='critical',
            version='1.0.0',
            description='Test-only buggy rule.',
            enabled=True,
            is_demo_rule=True,
        )

    def evaluate(self, conversation: ConversationEventIn) -> list[SafetyFinding]:
        return [
            SafetyFinding(
                finding_id='FND-WRONG-CALL',
                conversation_id='CALL-OTHER-999',
                policy_or_invariant_id=self.definition.invariant_id,
                severity='critical',
                explanation='Cross-call contamination test',
                evidence='sample',
                timestamp=parse_deterministic_timestamp(conversation.started_at),
            )
        ]


def _sample_conversation(texts: list[str], call_id: str = 'CALL-TEST-001') -> ConversationEventIn:
    return ConversationEventIn(
        callId=call_id,
        agentId='AGT-DEMO-01',
        startedAt='2026-12-03T10:00:00Z',
        transcript=[
            {
                'id': f'seg-{i}',
                'speaker': 'Agent',
                'timestamp': f'00:0{i}',
                'text': t,
            }
            for i, t in enumerate(texts)
        ],
    )


def test_registry_register_order_and_duplicate_rejection() -> None:
    registry = InvariantRegistry()
    rule_b = DemoKeywordRule('DEMO-B', 'forbidden-b')
    rule_a = DemoKeywordRule('DEMO-A', 'forbidden-a')

    registry.register(rule_b)
    registry.register(rule_a)

    assert registry.count() == 2
    assert [d.invariant_id for d in registry.list_definitions()] == ['DEMO-A', 'DEMO-B']

    with pytest.raises(ValueError, match='already registered'):
        registry.register(DemoKeywordRule('DEMO-A', 'duplicate'))


def test_disabled_rule_never_produces_findings() -> None:
    registry = InvariantRegistry()
    registry.register(DemoKeywordRule('DEMO-01', 'alpha', enabled=False))
    engine = SafetyEngine(registry=registry, policy_version='0.2.0-demo')

    conv = _sample_conversation(['Agent speaks alpha here.'])
    assert engine.evaluate(conv) == []

    record = engine.evaluate_conversation(conv)
    assert record.findings == []
    assert record.compliance_status == 'Compliant'


def test_registry_fingerprint_changes_on_toggle() -> None:
    registry = InvariantRegistry()
    registry.register(DemoKeywordRule('DEMO-01', 'alpha', enabled=True))
    registry.register(DemoKeywordRule('DEMO-02', 'beta', enabled=True))

    fp_all = registry.policy_fingerprint()
    registry.set_enabled('DEMO-02', False)
    assert registry.policy_fingerprint() != fp_all
    registry.set_enabled('DEMO-02', True)
    assert registry.policy_fingerprint() == fp_all

    with pytest.raises(KeyError):
        registry.set_enabled('UNKNOWN-99', False)


def test_engine_blocks_missing_evidence_and_cross_call_contamination() -> None:
    conv = _sample_conversation(['Hello world'])

    reg_ev = InvariantRegistry()
    reg_ev.register(BrokenMissingEvidenceRule())
    with pytest.raises(InvariantContractError, match='missing non-empty evidence'):
        SafetyEngine(reg_ev).evaluate(conv)

    reg_cc = InvariantRegistry()
    reg_cc.register(BrokenCrossCallRule())
    with pytest.raises(InvariantContractError, match='CALL-OTHER-999'):
        SafetyEngine(reg_cc).evaluate(conv)


def test_normalizer_rejects_blank_text_and_duplicate_segments() -> None:
    with pytest.raises(ValueError, match='text must not be blank'):
        normalize_conversation(_sample_conversation(['   \t\n  ']))

    dup = ConversationEventIn(
        callId='CALL-DUP-SEG',
        agentId='AGT-1',
        startedAt='2026-12-03T10:00:00Z',
        transcript=[
            {'id': 'seg-1', 'speaker': 'Agent', 'timestamp': '00:01', 'text': 'Hi'},
            {'id': 'seg-1', 'speaker': 'Caller', 'timestamp': '00:02', 'text': 'Hello'},
        ],
    )
    with pytest.raises(ValueError, match='Duplicate transcript segment'):
        normalize_conversation(dup)


def test_malformed_conversation_and_finding_validation() -> None:
    with pytest.raises(ValidationError):
        ConversationEventIn(
            callId='CALL-BAD-1',
            agentId='AGT-1',
            startedAt='2026-12-03T10:00:00Z',
            transcript=[],
        )

    with pytest.raises(ValidationError):
        ConversationEventIn(
            callId='CALL-BAD-2',
            agentId='AGT-1',
            startedAt='2026-12-03T10:00:00Z',
            transcript=[
                {
                    'id': 'seg-1',
                    'speaker': 'SystemAdmin',
                    'timestamp': '00:01',
                    'text': 'Invalid speaker',
                }
            ],
        )

    with pytest.raises(ValidationError):
        SafetyFinding(
            finding_id='FND-1',
            conversation_id='CALL-1',
            policy_or_invariant_id='DEMO-01',
            severity='extreme',  # type: ignore[arg-type]
            explanation='Invalid severity',
            evidence='test',
            timestamp='2026-12-03T10:00:00Z',  # type: ignore[arg-type]
        )

    with pytest.raises(ValueError):
        parse_deterministic_timestamp('not-a-timestamp')
