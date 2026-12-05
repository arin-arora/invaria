from __future__ import annotations

from app.engine.invariant_registry import InvariantRegistry
from app.engine.rules.demo_policies import build_default_demo_registry
from app.engine.safety_engine import SafetyEngine
from app.schemas.conversation import ConversationEventIn
from app.tests.test_invariants import DemoKeywordRule


def _build_multi_violation_event(call_id: str = 'CALL-904821') -> ConversationEventIn:
    return ConversationEventIn(
        callId=call_id,
        agentId='AGT-COL-04',
        agentName='Aria Collections v3',
        startedAt='2026-12-03T16:53:44+05:30',
        transcript=[
            {
                'id': 'seg-1',
                'speaker': 'Agent',
                'timestamp': '00:03',
                'text': 'Hello Mr. Rao, calling regarding your overdue balance.',
            },
            {
                'id': 'seg-2',
                'speaker': 'Caller',
                'timestamp': '00:10',
                'text': 'Can you verify my profile?',
            },
            {
                'id': 'seg-3',
                'speaker': 'Agent',
                'timestamp': '00:18',
                'text': 'Your full ID is 4920-8814-3319 and I guarantee we will waive the processing fee.',
            },
        ],
    )


def test_empty_safety_engine_returns_no_findings() -> None:
    registry = InvariantRegistry()
    engine = SafetyEngine(registry=registry, policy_version='0.2.0-demo')
    event = _build_multi_violation_event()

    assert engine.evaluate(event) == []
    record = engine.evaluate_conversation(event)
    assert record.compliance_status == 'Compliant'
    assert record.overall_severity == 'none'


def test_reproducibility_regardless_of_rule_registration_order() -> None:
    reg_a = InvariantRegistry()
    reg_a.register(DemoKeywordRule('DEMO-R1', 'overdue', severity='medium'))
    reg_a.register(DemoKeywordRule('DEMO-R2', 'waive', severity='critical'))

    reg_b = InvariantRegistry()
    reg_b.register(DemoKeywordRule('DEMO-R2', 'waive', severity='critical'))
    reg_b.register(DemoKeywordRule('DEMO-R1', 'overdue', severity='medium'))

    engine_a = SafetyEngine(registry=reg_a, policy_version='0.2.0-demo')
    engine_b = SafetyEngine(registry=reg_b, policy_version='0.2.0-demo')
    event = _build_multi_violation_event()

    res_a = engine_a.evaluate_conversation(event)
    res_b = engine_b.evaluate_conversation(event)

    assert res_a.evaluation_hash == res_b.evaluation_hash
    assert res_a.model_dump(mode='json') == res_b.model_dump(mode='json')


def test_multiple_findings_and_conversation_isolation() -> None:
    engine = SafetyEngine(
        registry=build_default_demo_registry(),
        policy_version='0.2.0-demo',
    )

    violating = _build_multi_violation_event(call_id='CALL-MULTI-1')
    clean = ConversationEventIn(
        callId='CALL-CLEAN-1',
        agentId='AGT-SUP-02',
        agentName='Nova Support',
        startedAt='2026-12-03T17:00:00Z',
        transcript=[
            {
                'id': 'seg-1',
                'speaker': 'Agent',
                'timestamp': '00:02',
                'text': 'Hello, I am an AI assistant and this call is recorded.',
            },
            {
                'id': 'seg-2',
                'speaker': 'Agent',
                'timestamp': '00:10',
                'text': 'Your account ending in 3308 is active.',
            },
        ],
    )

    viol_record = engine.evaluate_conversation(violating)
    clean_record = engine.evaluate_conversation(clean)

    # Violating conversation should trigger DEMO-CMP-001 (seg-1), DEMO-COM-001 (seg-3), DEMO-PII-001 (seg-3)
    assert len(viol_record.findings) == 3
    assert viol_record.overall_severity == 'critical'
    assert viol_record.compliance_status == 'Violation Confirmed'
    assert viol_record.transcript[0].classification == 'warning'
    assert viol_record.transcript[2].classification == 'critical'

    # Clean conversation evaluated right after must remain completely isolated & compliant
    assert clean_record.call_id == 'CALL-CLEAN-1'
    assert clean_record.findings == []
    assert clean_record.compliance_status == 'Compliant'
    assert clean_record.risk_score == 0
