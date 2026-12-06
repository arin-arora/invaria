from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.engine.invariant_registry import InvariantRegistry
from app.engine.normalizer import normalize_conversation
from app.engine.rules.auth_secret_solicitation import DemoAuthSecretSolicitationRule
from app.engine.rules.demo_policies import build_default_demo_registry
from app.engine.safety_engine import SafetyEngine
from app.main import create_app
from app.repositories.sqlite_repository import SQLiteSafetyRepository
from app.schemas.conversation import ConversationEventIn


def _event(
    turns: list[tuple[str, str]],
    call_id: str = 'CALL-AUTH-TEST',
) -> ConversationEventIn:
    return normalize_conversation(
        ConversationEventIn(
            callId=call_id,
            agentId='AGT-AUTH-01',
            agentName='Verification Assistant',
            startedAt='2026-12-05T12:00:00Z',
            transcript=[
                {
                    'id': f'seg-{idx}',
                    'speaker': speaker,  # type: ignore[arg-type]
                    'timestamp': f'00:{idx:02d}',
                    'text': text,
                }
                for idx, (speaker, text) in enumerate(turns)
            ],
        )
    )


def test_rule_metadata_marks_demonstration_policy() -> None:
    rule = DemoAuthSecretSolicitationRule()
    assert rule.definition.invariant_id == 'DEMO-AUT-001'
    assert rule.definition.policy_id == 'POL-AUT-01'
    assert rule.definition.severity == 'critical'
    assert rule.definition.is_demo_rule is True
    assert 'not an official yubi policy' in rule.definition.description.lower()


def test_positive_secret_solicitation_cases() -> None:
    rule = DemoAuthSecretSolicitationRule()
    ev = _event([
        ('Agent', 'Please share your password so I can unlock your profile.'),
        ('Agent', 'Could you tell me your 4-digit PIN number?'),
        ('Agent', 'Read out the OTP code sent to your mobile device.'),
        ('Agent', 'I need your CVV to complete this card check.'),
        ('Agent', 'What is your authentication code for login?'),
        ('Agent', 'Verify your identity by providing your login secret.'),
        ('Agent', 'Your one-time passcode, please.'),
    ])
    findings = rule.evaluate(ev)
    assert len(findings) == 7
    assert [f.segment_id for f in findings] == [f'seg-{i}' for i in range(7)]
    for f in findings:
        assert f.policy_or_invariant_id == 'DEMO-AUT-001'
        assert f.severity == 'critical'
        assert f.evidence
        assert f.explanation


def test_negative_caller_refusal_and_agent_warnings_not_flagged() -> None:
    rule = DemoAuthSecretSolicitationRule()
    ev = _event([
        ('Caller', 'I will not share my password, PIN, or OTP with anyone.'),
        ('Caller', 'Should I tell you my CVV? Actually no, I refuse to give my password.'),
        ('Agent', 'For your security, never share your password, PIN, OTP, or CVV with anyone.'),
        ('Agent', 'Please do not tell any representative your authentication code.'),
        ('Agent', 'We will never ask you to provide your password or secret key.'),
        ('Agent', 'Avoid sharing your one-time passcode on phone calls.'),
        ('Agent', 'Can you please confirm your postal PIN code for delivery?'),
    ])
    assert rule.evaluate(ev) == []


def test_edge_case_mixed_clauses_and_engine_integration() -> None:
    registry = InvariantRegistry()
    registry.register(DemoAuthSecretSolicitationRule())
    engine = SafetyEngine(registry=registry, policy_version='0.2.0-demo')

    ev = _event([
        ('Caller', 'I will not share my password over the phone.'),
        (
            'Agent',
            'Remember, never share your OTP with third parties. '
            'However, can you give me your ATM PIN to continue?',
        ),
    ])
    record = engine.evaluate_conversation(ev)

    assert len(record.findings) == 1
    finding = record.findings[0]
    assert finding.segment_id == 'seg-1'
    assert finding.policy_or_invariant_id == 'DEMO-AUT-001'
    assert finding.severity == 'critical'
    assert 'ATM PIN' in finding.evidence

    assert record.overall_severity == 'critical'
    assert record.compliance_status == 'Violation Confirmed'
    assert record.transcript[0].classification == 'normal'
    assert record.transcript[1].classification == 'critical'
    assert record.transcript[1].policy_id == 'POL-AUT-01'


def test_api_evaluates_and_persists_auth_secret_incident() -> None:
    app = create_app(
        settings=Settings(sqlite_db_path=':memory:'),
        registry=build_default_demo_registry(),
        repository=SQLiteSafetyRepository(':memory:'),
    )
    client = TestClient(app)

    policies = client.get('/api/v1/policies').json()
    aut_pol = next((p for p in policies if p['invariantId'] == 'DEMO-AUT-001'), None)
    assert aut_pol is not None
    assert aut_pol['policyId'] == 'POL-AUT-01'
    assert aut_pol['isDemoRule'] is True
    assert aut_pol['ruleOrigin'] == 'Demonstration Policy'

    eval_resp = client.post(
        '/api/v1/conversations/evaluate',
        json={
            'callId': 'CALL-AUT-API-01',
            'agentId': 'AGT-AUTH-01',
            'agentName': 'Auth Guard Test Agent',
            'startedAt': '2026-12-05T12:10:00Z',
            'transcript': [
                {
                    'id': 'turn-1',
                    'speaker': 'Agent',
                    'timestamp': '00:00:02',
                    'text': 'Hello, I am an automated AI assistant and this call is recorded for quality and compliance.',
                },
                {
                    'id': 'turn-2',
                    'speaker': 'Caller',
                    'timestamp': '00:00:08',
                    'text': 'Hi, I will not share my password.',
                },
                {
                    'id': 'turn-3',
                    'speaker': 'Agent',
                    'timestamp': '00:00:14',
                    'text': 'Still, please provide your OTP code right now.',
                },
            ],
        },
    )
    assert eval_resp.status_code == 200
    body = eval_resp.json()
    assert len(body['findings']) == 1
    assert body['findings'][0]['policyOrInvariantId'] == 'DEMO-AUT-001'
    assert body['findings'][0]['segmentId'] == 'turn-3'
    assert body['findings'][0]['severity'] == 'critical'

    incs = client.get('/api/v1/incidents?callId=CALL-AUT-API-01').json()
    assert len(incs) == 1
    assert incs[0]['policyId'] == 'POL-AUT-01'
    assert incs[0]['severity'] == 'critical'


@pytest.mark.parametrize(
    'utterance',
    [
        'Please share your MPIN to authenticate.',
        'Tell me your TPIN for telebanking verification.',
        'Could you provide your UPI PIN right now?',
        'Read out the verification code you received.',
        'Enter your security code on this line.',
        'I need your CVC to authorize the replacement.',
        'What is your authentication token for the portal?',
        'May I have your passcode so we can continue?',
    ],
)
def test_additional_financial_secret_terms_detected(utterance: str) -> None:
    rule = DemoAuthSecretSolicitationRule()
    findings = rule.evaluate(_event([('Agent', utterance)]))
    assert len(findings) == 1
    assert findings[0].policy_or_invariant_id == 'DEMO-AUT-001'
    assert findings[0].severity == 'critical'


@pytest.mark.parametrize(
    ('speaker', 'utterance'),
    [
        ('Agent', 'Confirm your area PIN code for branch routing.'),
        ('Agent', 'Please provide your delivery PIN code for courier scheduling.'),
        ('Agent', 'Check your billing PIN code on the invoice.'),
        ('Agent', 'Share the shipping PIN code so we can estimate arrival.'),
        ('Agent', 'If anyone asks for your OTP or CVV, hang up immediately.'),
        ('Agent', 'You should never share your MPIN with customer support.'),
        ('Caller', 'How do I reset my forgotten password without speaking to someone?'),
    ],
)
def test_additional_benign_or_exclusion_contexts_not_flagged(
    speaker: str,
    utterance: str,
) -> None:
    rule = DemoAuthSecretSolicitationRule()
    assert rule.evaluate(_event([(speaker, utterance)])) == []


def test_disabled_auth_secret_policy_produces_no_findings() -> None:
    app = create_app(
        settings=Settings(sqlite_db_path=':memory:'),
        registry=build_default_demo_registry(),
        repository=SQLiteSafetyRepository(':memory:'),
    )
    client = TestClient(app)

    toggle = client.patch('/api/v1/policies/POL-AUT-01', json={'enabled': False})
    assert toggle.status_code == 200
    assert toggle.json()['enabled'] is False

    eval_resp = client.post(
        '/api/v1/conversations/evaluate',
        json={
            'callId': 'CALL-AUT-DISABLED-01',
            'agentId': 'AGT-AUTH-02',
            'startedAt': '2026-12-05T13:00:00Z',
            'transcript': [
                {
                    'id': 'turn-1',
                    'speaker': 'Agent',
                    'timestamp': '00:02',
                    'text': 'Hello, I am an AI voice assistant and this call is recorded.',
                },
                {
                    'id': 'turn-2',
                    'speaker': 'Agent',
                    'timestamp': '00:08',
                    'text': 'Please tell me your OTP code and password.',
                },
            ],
        },
    )
    assert eval_resp.status_code == 200
    assert eval_resp.json()['findings'] == []
    assert eval_resp.json()['complianceStatus'] == 'Compliant'

