from __future__ import annotations

import sqlite3

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.engine.rules.demo_policies import build_default_demo_registry
from app.engine.safety_engine import SafetyEngine
from app.main import create_app
from app.repositories.base import IdempotencyConflictError, RepositoryError
from app.repositories.sqlite_repository import SQLiteSafetyRepository
from app.schemas.conversation import ConversationEventIn
from app.services.ingestion_service import IngestionService


def _sample_payload(
    call_id: str = 'CALL-INT-001',
    text_override: str | None = None,
) -> dict[str, object]:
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
                'text': text_override
                or 'Hello Mr. Rao, calling about your overdue balance.',
            },
            {
                'id': 'seg-2',
                'speaker': 'Agent',
                'timestamp': '00:20',
                'text': 'Your full ID is 4920-8814-3319.',
            },
        ],
    }


def test_api_evaluate_get_incidents_and_analytics_flow(tmp_path) -> None:
    db_file = str(tmp_path / 'invaria_test.db')
    repo = SQLiteSafetyRepository(db_path=db_file)
    app = create_app(
        settings=Settings(sqlite_db_path=db_file, policy_version='0.2.0-demo'),
        registry=build_default_demo_registry(),
        repository=repo,
    )
    client = TestClient(app)

    # 1. Evaluate conversation
    res = client.post('/api/v1/conversations/evaluate', json=_sample_payload('CALL-API-1'))
    assert res.status_code == 200
    body = res.json()
    assert body['callId'] == 'CALL-API-1'
    assert body['idempotentReplay'] is False
    assert len(body['findings']) == 2
    assert body['overallSeverity'] == 'critical'

    # 2. Retrieve conversation by ID
    get_res = client.get('/api/v1/conversations/CALL-API-1')
    assert get_res.status_code == 200
    assert get_res.json()['evaluationHash'] == body['evaluationHash']

    # 3. Missing conversation returns 404
    assert client.get('/api/v1/conversations/DOES-NOT-EXIST').status_code == 404

    # 4. List & filter incidents
    inc_list = client.get('/api/v1/incidents').json()
    assert len(inc_list) == 2

    crit_list = client.get('/api/v1/incidents?severity=critical').json()
    assert len(crit_list) == 1
    inc_id = crit_list[0]['incidentId']

    # 5. Get single incident & update reviewStatus
    inc_detail = client.get(f'/api/v1/incidents/{inc_id}')
    assert inc_detail.status_code == 200
    assert inc_detail.json()['reviewStatus'] == 'Open'

    patch_res = client.patch(
        f'/api/v1/incidents/{inc_id}',
        json={'reviewStatus': 'Reviewed', 'actor': 'QA Analyst', 'note': 'Confirmed PII'},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()['reviewStatus'] == 'Reviewed'
    assert len(patch_res.json()['auditTrail']) == 2

    assert client.get('/api/v1/incidents/INC-MISSING').status_code == 404

    # 6. Analytics summary reflects real persisted counts and null precision/recall
    summary = client.get('/api/v1/analytics/summary').json()
    assert summary['totalConversations'] == 1
    assert summary['flaggedConversations'] == 1
    assert summary['totalFindings'] == 2
    assert summary['totalIncidents'] == 2
    assert summary['criticalIncidents'] == 1
    assert summary['complianceRate'] == 0.0
    assert summary['evaluationPrecision'] is None
    assert summary['evaluationRecall'] is None


def test_duplicate_ingestion_idempotency_and_conflict(tmp_path) -> None:
    db_file = str(tmp_path / 'idempotent.db')
    repo = SQLiteSafetyRepository(db_path=db_file)
    app = create_app(
        settings=Settings(sqlite_db_path=db_file, policy_version='0.2.0-demo'),
        repository=repo,
    )
    client = TestClient(app)

    payload = _sample_payload('CALL-IDEMP-1')
    first = client.post('/api/v1/conversations/evaluate', json=payload)
    assert first.status_code == 200
    assert first.json()['idempotentReplay'] is False

    # Replay identical payload: must return stored evaluation without duplicating rows
    second = client.post('/api/v1/conversations/evaluate', json=payload)
    assert second.status_code == 200
    assert second.json()['idempotentReplay'] is True

    persisted_findings = repo.get_findings_by_conversation('CALL-IDEMP-1')
    assert len(persisted_findings) == 2
    assert len(repo.list_incidents(call_id='CALL-IDEMP-1')) == 2

    # Mutated payload for same callId under same policy version returns 409 Conflict
    mutated = _sample_payload('CALL-IDEMP-1', text_override='Different opening utterance.')
    conflict = client.post('/api/v1/conversations/evaluate', json=mutated)
    assert conflict.status_code == 409


def test_re_evaluation_under_new_policy_version_preserves_findings(tmp_path) -> None:
    db_file = str(tmp_path / 'policy_versions.db')
    repo = SQLiteSafetyRepository(db_path=db_file)
    registry = build_default_demo_registry()

    event = ConversationEventIn.model_validate(_sample_payload('CALL-VER-1'))
    svc_v1 = IngestionService(SafetyEngine(registry, policy_version='0.2.0-demo'), repo)
    svc_v2 = IngestionService(SafetyEngine(registry, policy_version='0.3.0-demo'), repo)

    rec1, replay1 = svc_v1.evaluate_and_persist(event)
    assert replay1 is False
    assert rec1.policy_version == '0.2.0-demo'

    rec2, replay2 = svc_v2.evaluate_and_persist(event)
    assert replay2 is False
    assert rec2.policy_version == '0.3.0-demo'

    v1_findings = repo.get_findings_by_conversation('CALL-VER-1', policy_version='0.2.0-demo')
    v2_findings = repo.get_findings_by_conversation('CALL-VER-1', policy_version='0.3.0-demo')
    assert len(v1_findings) == 2
    assert len(v2_findings) == 2


def test_transaction_failure_rolls_back_atomically(tmp_path, monkeypatch) -> None:
    db_file = str(tmp_path / 'rollback.db')
    repo = SQLiteSafetyRepository(db_path=db_file)
    service = IngestionService(
        SafetyEngine(build_default_demo_registry(), policy_version='0.2.0-demo'),
        repo,
    )
    event = ConversationEventIn.model_validate(_sample_payload('CALL-ROLLBACK-1'))
    evaluated = service.engine.evaluate_conversation(event)
    incidents = service._build_incidents(evaluated)

    def failing_insert(*args, **kwargs):
        raise sqlite3.IntegrityError('Simulated mid-transaction constraint failure')

    monkeypatch.setattr(repo, '_insert_findings_and_incidents', failing_insert)

    with pytest.raises(RepositoryError, match='SQLite transaction failed'):
        repo.save_evaluation_bundle(evaluated, incidents)

    # Verify rollback left zero partial conversation/finding/incident rows
    assert repo.get_conversation('CALL-ROLLBACK-1') is None
    assert repo.get_findings_by_conversation('CALL-ROLLBACK-1') == []
    assert repo.list_incidents(call_id='CALL-ROLLBACK-1') == []


def test_malformed_api_request_returns_422(tmp_path) -> None:
    db_file = str(tmp_path / 'malformed.db')
    repo = SQLiteSafetyRepository(db_path=db_file)
    app = create_app(
        settings=Settings(sqlite_db_path=db_file),
        repository=repo,
    )
    client = TestClient(app)

    # Blank transcript text fails normalizer ValueError -> 422
    bad_payload = _sample_payload('CALL-BAD-API', text_override='   ')
    res = client.post('/api/v1/conversations/evaluate', json=bad_payload)
    assert res.status_code == 422

    # Missing required callId fails Pydantic validation -> 422
    res_missing = client.post('/api/v1/conversations/evaluate', json={'agentId': 'AGT-1'})
    assert res_missing.status_code == 422
