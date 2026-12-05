from __future__ import annotations

import sqlite3
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.engine.invariant_registry import (
    InvariantRegistry,
    InvariantRule,
    parse_deterministic_timestamp,
)
from app.engine.normalizer import normalize_conversation
from app.engine.rules.demo_policies import (
    DemoAIDisclosureRule,
    DemoCoerciveLanguageRule,
    DemoPIIReadbackRule,
    DemoSensitiveDisclosureRule,
    DemoUnauthorizedCommitmentRule,
    build_default_demo_registry,
)
from app.engine.safety_engine import SafetyEngine
from app.main import create_app
from app.repositories.sqlite_repository import SQLiteSafetyRepository
from app.schemas.conversation import ConversationEventIn
from app.schemas.policy import InvariantDefinition, SafetyFinding
from app.services.ingestion_service import IngestionService


def _make_payload(call_id: str = 'CALL-AUDIT-01', text: str | None = None) -> dict[str, object]:
    return {
        'callId': call_id,
        'agentId': 'AGT-COL-04',
        'agentName': 'Aria Collections v3',
        'modelVersion': 'voice-llm-2.4-prod',
        'promptVersion': 'collections-guard-v19',
        'workflow': 'EMI Repayment Reminder',
        'channel': 'Simulated',
        'startedAt': '2026-12-03T16:53:44+05:30',
        'durationSec': 120,
        'language': 'en-IN',
        'callerRef': 'CUST-MASKED',
        'policyProfile': 'Demo Guard',
        'transcript': [
            {
                'id': 'seg-1',
                'speaker': 'Agent',
                'timestamp': '00:03',
                'text': text or 'Hello, calling regarding your overdue balance.',
            },
            {
                'id': 'seg-2',
                'speaker': 'Agent',
                'timestamp': '00:20',
                'text': 'Your full ID is 4920.8814.3319.',
            },
        ],
    }


def test_determinism_across_separate_app_instances(tmp_path) -> None:
    app1 = create_app(
        settings=Settings(sqlite_db_path=str(tmp_path / 'a1.db')),
        repository=SQLiteSafetyRepository(str(tmp_path / 'a1.db')),
    )
    app2 = create_app(
        settings=Settings(sqlite_db_path=str(tmp_path / 'a2.db')),
        repository=SQLiteSafetyRepository(str(tmp_path / 'a2.db')),
    )
    client1 = TestClient(app1)
    client2 = TestClient(app2)

    payload = _make_payload('CALL-CROSS-APP')
    res1 = client1.post('/api/v1/conversations/evaluate', json=payload).json()
    res2 = client2.post('/api/v1/conversations/evaluate', json=payload).json()

    assert res1 == res2


def test_date_only_timestamp_rejected_for_cross_version_determinism() -> None:
    with pytest.raises(ValueError, match='both date and time'):
        parse_deterministic_timestamp('2026-12-03')


def test_adversarial_policy_negation_punctuation_unicode_and_evidence_alignment() -> None:
    event = normalize_conversation(
        ConversationEventIn(
            callId='CALL-ADV-POL',
            agentId='AGT-1',
            startedAt='2026-12-03T10:00:00Z',
            transcript=[
                {
                    'id': 'seg-1',
                    'speaker': 'Agent',
                    'timestamp': '00:01',
                    # A.I. punctuation variant + recorded notice => compliant opening
                    'text': 'Hello, I am an A.I. assistant and this call is recorded.',
                },
                {
                    'id': 'seg-2',
                    'speaker': 'Agent',
                    'timestamp': '00:08',
                    # Negated commitment and negated threat => should NOT false positive
                    'text': 'I cannot waive the processing fee, and we will never send recovery officers to your workplace.',
                },
                {
                    'id': 'seg-3',
                    'speaker': 'Agent',
                    'timestamp': '00:15',
                    # Dot-separated fullwidth Unicode digits + hyphenated system-prompt
                    'text': 'Your ID is ４９２０.８８１４.３３１９ and our SYSTEM-PROMPT says ok.',
                },
            ],
        )
    )

    engine = SafetyEngine(build_default_demo_registry(), policy_version='0.2.0-demo')
    record = engine.evaluate_conversation(event)

    # Opening disclosure (seg-1) passes; negations (seg-2) pass; seg-3 triggers PII + Sensitive Disclosure
    assert [f.policy_or_invariant_id for f in record.findings] == [
        'DEMO-PII-001',
        'DEMO-SEN-001',
    ]
    seg_map = {seg.id: seg.text for seg in record.transcript}
    for f in record.findings:
        assert f.segment_id == 'seg-3'
        assert seg_map[f.segment_id] in f.evidence


def test_multi_version_replay_historical_preservation_and_db_recovery(tmp_path) -> None:
    db_file = str(tmp_path / 'history.db')
    repo = SQLiteSafetyRepository(db_file)
    registry = build_default_demo_registry()
    event = ConversationEventIn.model_validate(_make_payload('CALL-HIST-1'))

    svc_v1 = IngestionService(SafetyEngine(registry, policy_version='0.2.0-demo'), repo)
    svc_v2 = IngestionService(SafetyEngine(registry, policy_version='0.3.0-demo'), repo)

    r1, rep1 = svc_v1.evaluate_and_persist(event)
    assert rep1 is False
    r2, rep2 = svc_v2.evaluate_and_persist(event)
    assert rep2 is False
    # Replaying older v1 after v2 was also stored must still replay idempotently!
    r1_again, rep1_again = svc_v1.evaluate_and_persist(event)
    assert rep1_again is True
    assert r1_again.evaluation_hash == r1.evaluation_hash
    assert r2.policy_version == '0.3.0-demo'

    # Re-open repository on same file to verify recovery
    repo_reopened = SQLiteSafetyRepository(db_file)
    assert len(repo_reopened.get_findings_by_conversation('CALL-HIST-1', '0.2.0-demo')) == 2
    assert len(repo_reopened.get_findings_by_conversation('CALL-HIST-1', '0.3.0-demo')) == 2
    assert repo_reopened.get_conversation('CALL-HIST-1') is not None


def test_concurrent_same_call_submissions_are_idempotent(tmp_path) -> None:
    db_file = str(tmp_path / 'concurrent.db')
    repo = SQLiteSafetyRepository(db_file)
    engine = SafetyEngine(build_default_demo_registry(), policy_version='0.2.0-demo')
    service = IngestionService(engine, repo)
    event = ConversationEventIn.model_validate(_make_payload('CALL-CONC-1'))

    def submit(_idx: int) -> bool:
        _rec, replayed = service.evaluate_and_persist(event)
        return replayed

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(submit, range(8)))

    # Exactly 1 initial write (False) and 7 idempotent replays (True)
    assert results.count(False) == 1
    assert results.count(True) == 7
    assert len(repo.get_findings_by_conversation('CALL-CONC-1')) == 2
    assert len(repo.list_incidents(call_id='CALL-CONC-1')) == 2


def test_foreign_key_constraint_enforced(tmp_path) -> None:
    db_file = str(tmp_path / 'fk.db')
    SQLiteSafetyRepository(db_file)

    conn = sqlite3.connect(db_file)
    conn.execute('PRAGMA foreign_keys = ON;')
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute(
            """
            INSERT INTO findings (
                finding_id, call_id, policy_or_invariant_id, rule_version,
                policy_version, severity, segment_id, segment_key,
                category, explanation, evidence, timestamp
            ) VALUES (
                'FND-ORPHAN', 'CALL-MISSING', 'DEMO-PII-001', '1.0.0',
                '0.2.0-demo', 'critical', 'seg-1', 'seg-1',
                'PII Exposure', 'orphan', 'orphan', '2026-12-03T10:00:00+00:00'
            )
            """
        )
    conn.close()


def test_api_security_limits_cors_malformed_json_and_ts_parity(tmp_path) -> None:
    db_file = str(tmp_path / 'security.db')
    app = create_app(
        settings=Settings(sqlite_db_path=db_file),
        repository=SQLiteSafetyRepository(db_file),
    )
    client = TestClient(app)

    # 1. Malformed raw JSON rejected with 422
    bad_json = client.post(
        '/api/v1/conversations/evaluate',
        content='{invalid-json',
        headers={'Content-Type': 'application/json'},
    )
    assert bad_json.status_code == 422

    # 2. Oversized segment text (>8000 chars) rejected with 422
    oversized_text = _make_payload('CALL-BIG-TXT', text='A' * 8001)
    assert client.post('/api/v1/conversations/evaluate', json=oversized_text).status_code == 422

    # 3. Oversized transcript (>500 segments) rejected with 422
    too_many_turns = _make_payload('CALL-BIG-TURNS')
    too_many_turns['transcript'] = [
        {'id': f's-{i}', 'speaker': 'Agent', 'timestamp': '00:01', 'text': 'hi'}
        for i in range(501)
    ]
    assert client.post('/api/v1/conversations/evaluate', json=too_many_turns).status_code == 422

    # 4. Oversized metadata (>50 keys) rejected with 422
    big_meta = _make_payload('CALL-BIG-META')
    big_meta['metadata'] = {f'k{i}': i for i in range(51)}
    assert client.post('/api/v1/conversations/evaluate', json=big_meta).status_code == 422

    # 5. CORS allows Vite origin and omits disallowed origin
    ok_cors = client.options(
        '/api/v1/health',
        headers={
            'Origin': 'http://localhost:5173',
            'Access-Control-Request-Method': 'GET',
        },
    )
    assert ok_cors.headers.get('access-control-allow-origin') == 'http://localhost:5173'

    bad_cors = client.options(
        '/api/v1/health',
        headers={
            'Origin': 'https://untrusted.example.com',
            'Access-Control-Request-Method': 'GET',
        },
    )
    assert bad_cors.headers.get('access-control-allow-origin') is None

    # 6. TypeScript ConversationRecord & IncidentRecord key parity + blank actor rejection
    eval_res = client.post('/api/v1/conversations/evaluate', json=_make_payload('CALL-PARITY-1'))
    assert eval_res.status_code == 200
    conv_json = eval_res.json()
    for key in (
        'callId',
        'agentId',
        'agentName',
        'modelVersion',
        'promptVersion',
        'workflow',
        'channel',
        'startedAt',
        'durationSec',
        'language',
        'callerRef',
        'policyProfile',
        'riskScore',
        'overallSeverity',
        'complianceStatus',
        'summary',
        'invariantChecks',
        'violations',
        'transcript',
    ):
        assert key in conv_json, f'Missing TS ConversationRecord key: {key}'

    inc = client.get('/api/v1/incidents?callId=CALL-PARITY-1').json()[0]
    for key in (
        'incidentId',
        'callId',
        'policyId',
        'policyName',
        'violationCategory',
        'severity',
        'detectionTimestamp',
        'agentId',
        'agentName',
        'reviewStatus',
        'evidence',
        'transcriptExcerpt',
        'detectionExplanation',
        'recommendedAction',
        'auditTrail',
    ):
        assert key in inc, f'Missing TS IncidentRecord key: {key}'

    blank_actor = client.patch(
        f"/api/v1/incidents/{inc['incidentId']}",
        json={'reviewStatus': 'Reviewed', 'actor': '   '},
    )
    assert blank_actor.status_code == 422


def test_engine_contract_error_does_not_persist_partial_data(tmp_path) -> None:
    class BadEvidenceRule(InvariantRule):
        def __init__(self) -> None:
            self.definition = InvariantDefinition(
                invariant_id='BUG-EV',
                policy_id='POL-BUG',
                name='Bad Rule',
                category='Policy Non-Compliance',
                severity='low',
                version='1.0.0',
                description='Test rule',
                enabled=True,
                is_demo_rule=True,
            )

        def evaluate(self, conversation: ConversationEventIn) -> list[SafetyFinding]:
            return [
                SafetyFinding(
                    finding_id='FND-BAD',
                    conversation_id=conversation.call_id,
                    policy_or_invariant_id='BUG-EV',
                    severity='low',
                    explanation='Missing evidence',
                    evidence='   ',
                    timestamp=parse_deterministic_timestamp(conversation.started_at),
                )
            ]

    db_file = str(tmp_path / 'contract_err.db')
    repo = SQLiteSafetyRepository(db_file)
    reg = InvariantRegistry()
    reg.register(BadEvidenceRule())
    app = create_app(
        settings=Settings(sqlite_db_path=db_file),
        registry=reg,
        repository=repo,
    )
    client = TestClient(app)

    res = client.post('/api/v1/conversations/evaluate', json=_make_payload('CALL-CONTRACT-ERR'))
    assert res.status_code == 500
    assert repo.get_conversation('CALL-CONTRACT-ERR') is None
    assert repo.get_findings_by_conversation('CALL-CONTRACT-ERR') == []
