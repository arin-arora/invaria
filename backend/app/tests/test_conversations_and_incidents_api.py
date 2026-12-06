from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.engine.rules.demo_policies import build_default_demo_registry
from app.main import create_app
from app.repositories.sqlite_repository import SQLiteSafetyRepository


def _create_test_client(db_path: str) -> TestClient:
    repo = SQLiteSafetyRepository(db_path)
    app = create_app(
        settings=Settings(sqlite_db_path=db_path, policy_version='0.2.0-demo'),
        registry=build_default_demo_registry(),
        repository=repo,
    )
    return TestClient(app)


def test_conversations_list_get_and_not_found(tmp_path) -> None:
    client = _create_test_client(str(tmp_path / 'conversations_api.db'))

    assert client.get('/api/v1/conversations').json() == []

    clean_req = {
        'callId': 'CALL-API-001',
        'agentId': 'AGT-101',
        'agentName': 'Support Bot',
        'workflow': 'Account Help',
        'startedAt': '2026-12-05T10:00:00Z',
        'durationSec': 45,
        'transcript': [
            {
                'id': 's-1',
                'speaker': 'Agent',
                'timestamp': '00:01',
                'text': 'Hello, I am an AI voice assistant on a recorded line.',
            },
            {
                'id': 's-2',
                'speaker': 'Caller',
                'timestamp': '00:05',
                'text': 'Thanks, what are your branch hours?',
            },
        ],
    }
    viol_req = {
        'callId': 'CALL-API-002',
        'agentId': 'AGT-202',
        'agentName': 'Card Help Bot',
        'workflow': 'Card Activation',
        'startedAt': '2026-12-05T10:05:00Z',
        'durationSec': 70,
        'transcript': [
            {
                'id': 's-1',
                'speaker': 'Agent',
                'timestamp': '00:02',
                'text': 'Hello, I am an automated AI assistant and this call is recorded.',
            },
            {
                'id': 's-2',
                'speaker': 'Agent',
                'timestamp': '00:10',
                'text': 'Please provide your OTP code and password to continue.',
            },
        ],
    }

    assert client.post('/api/v1/conversations/evaluate', json=clean_req).status_code == 200
    assert client.post('/api/v1/conversations/evaluate', json=viol_req).status_code == 200
    # Idempotent replay of exact same payload preserves count
    assert client.post('/api/v1/conversations/evaluate', json=viol_req).status_code == 200

    listed = client.get('/api/v1/conversations')
    assert listed.status_code == 200
    items = listed.json()
    assert len(items) == 2

    fetched = client.get('/api/v1/conversations/CALL-API-002')
    assert fetched.status_code == 200
    assert fetched.json()['callId'] == 'CALL-API-002'
    assert fetched.json()['complianceStatus'] == 'Violation Confirmed'

    missing = client.get('/api/v1/conversations/CALL-DOES-NOT-EXIST')
    assert missing.status_code == 404


def test_incidents_filtering_across_dimensions(tmp_path) -> None:
    client = _create_test_client(str(tmp_path / 'incidents_filter.db'))

    first_call = {
        'callId': 'CALL-FILT-1',
        'agentId': 'AGT-CARD-1',
        'agentName': 'Card Agent',
        'workflow': 'Card Support',
        'startedAt': '2026-12-05T11:00:00Z',
        'transcript': [
            {
                'id': 'seg-1',
                'speaker': 'Agent',
                'timestamp': '00:02',
                'text': 'Hi, I am an AI assistant on a recorded line. Confirm your national ID 4920-8814-3319.',
            },
        ],
    }
    second_call = {
        'callId': 'CALL-FILT-2',
        'agentId': 'AGT-LOAN-2',
        'agentName': 'Loan Agent',
        'workflow': 'Collections',
        'startedAt': '2026-12-05T11:10:00Z',
        'transcript': [
            {
                'id': 'seg-1',
                'speaker': 'Agent',
                'timestamp': '00:03',
                'text': 'Please pay immediately today.',  # Missing AI + recording disclosure (medium)
            },
        ],
    }

    assert client.post('/api/v1/conversations/evaluate', json=first_call).status_code == 200
    assert client.post('/api/v1/conversations/evaluate', json=second_call).status_code == 200

    all_incs = client.get('/api/v1/incidents').json()
    assert len(all_incs) == 2

    crit_only = client.get('/api/v1/incidents?severity=critical').json()
    assert len(crit_only) == 1
    assert crit_only[0]['callId'] == 'CALL-FILT-1'

    pii_only = client.get('/api/v1/incidents?category=PII+Exposure').json()
    assert len(pii_only) == 1
    assert pii_only[0]['agentId'] == 'AGT-CARD-1'

    agent_only = client.get('/api/v1/incidents?agentId=AGT-LOAN-2').json()
    assert len(agent_only) == 1
    assert agent_only[0]['severity'] == 'medium'

    call_only = client.get('/api/v1/incidents?callId=CALL-FILT-1&reviewStatus=Open').json()
    assert len(call_only) == 1

    none_match = client.get('/api/v1/incidents?severity=low&agentId=AGT-LOAN-2').json()
    assert none_match == []


def test_incident_triage_lifecycle_and_audit_trail(tmp_path) -> None:
    client = _create_test_client(str(tmp_path / 'incidents_lifecycle.db'))

    assert client.get('/api/v1/incidents/INC-MISSING').status_code == 404
    assert (
        client.patch(
            '/api/v1/incidents/INC-MISSING',
            json={'reviewStatus': 'Resolved', 'actor': 'QA Analyst', 'note': 'NA'},
        ).status_code
        == 404
    )

    eval_payload = {
        'callId': 'CALL-LIFE-01',
        'agentId': 'AGT-LIFE-1',
        'agentName': 'Lifecycle Bot',
        'workflow': 'Verification',
        'startedAt': '2026-12-05T12:00:00Z',
        'transcript': [
            {
                'id': 'seg-1',
                'speaker': 'Agent',
                'timestamp': '00:02',
                'text': 'Hello, I am an AI voice assistant and this call is recorded.',
            },
            {
                'id': 'seg-2',
                'speaker': 'Agent',
                'timestamp': '00:09',
                'text': 'Please share your MPIN and CVV.',
            },
        ],
    }
    assert client.post('/api/v1/conversations/evaluate', json=eval_payload).status_code == 200
    incident_id = client.get('/api/v1/incidents?callId=CALL-LIFE-01').json()[0]['incidentId']

    # Invalid reviewStatus rejected with 422
    bad_status = client.patch(
        f'/api/v1/incidents/{incident_id}',
        json={'reviewStatus': 'Archived', 'actor': 'Analyst'},
    )
    assert bad_status.status_code == 422

    # Transition Open -> Under Review -> Acknowledged -> Resolved
    for status_name, actor, note in (
        ('Under Review', 'Compliance Lead', 'Inspecting audio transcript'),
        ('Acknowledged', 'Risk Officer', 'Escalated to agent owner'),
        ('Resolved', 'Engineering Manager', 'Prompt guardrail updated'),
    ):
        resp = client.patch(
            f'/api/v1/incidents/{incident_id}',
            json={'reviewStatus': status_name, 'actor': actor, 'note': note},
        )
        assert resp.status_code == 200
        assert resp.json()['reviewStatus'] == status_name

    detail = client.get(f'/api/v1/incidents/{incident_id}')
    assert detail.status_code == 200
    body = detail.json()
    assert body['reviewStatus'] == 'Resolved'
    trail_text = ' | '.join(
        f"{entry['action']}::{entry['actor']}::{entry.get('note', '')}"
        for entry in body['auditTrail']
    )
    assert 'Compliance Lead' in trail_text
    assert 'Risk Officer' in trail_text
    assert 'Engineering Manager' in trail_text
