from __future__ import annotations

import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.repositories.sqlite_repository import SQLiteSafetyRepository


def test_policies_list_and_toggle() -> None:
    app = create_app(
        settings=Settings(sqlite_db_path=':memory:'),
        repository=SQLiteSafetyRepository(':memory:'),
    )
    client = TestClient(app)

    list_resp = client.get('/api/v1/policies')
    assert list_resp.status_code == 200
    policies = list_resp.json()
    assert len(policies) == 6
    assert all(p['isDemoRule'] is True for p in policies)
    assert all(p['ruleOrigin'] == 'Demonstration Policy' for p in policies)
    assert all(p['enabled'] is True for p in policies)

    target_policy_id = policies[0]['policyId']
    disable_resp = client.patch(
        f'/api/v1/policies/{target_policy_id}',
        json={'enabled': False},
    )
    assert disable_resp.status_code == 200
    assert disable_resp.json()['enabled'] is False

    # Analytics summary reflects enabledRulesCount decrement
    summary_resp = client.get('/api/v1/analytics/summary?range=all')
    assert summary_resp.status_code == 200
    assert summary_resp.json()['registeredRulesCount'] == 6
    assert summary_resp.json()['enabledRulesCount'] == 5

    # Unknown policy returns 404
    missing_resp = client.patch(
        '/api/v1/policies/NONEXISTENT-999',
        json={'enabled': True},
    )
    assert missing_resp.status_code == 404


def test_system_status_endpoint(tmp_path: Path) -> None:
    db_file = tmp_path / 'status_test.db'
    app = create_app(
        settings=Settings(sqlite_db_path=str(db_file)),
        repository=SQLiteSafetyRepository(str(db_file)),
    )
    client = TestClient(app)

    resp = client.get('/api/v1/system/status')
    assert resp.status_code == 200
    payload = resp.json()
    assert payload['engineMode'] == 'deterministic'
    assert payload['databaseBackend'] == 'sqlite'
    assert payload['databaseStatus'] == 'connected'
    assert payload['databasePath'] == str(db_file)
    assert payload['databaseFileExists'] is True
    assert payload['registeredRulesCount'] == 6
    assert payload['enabledRulesCount'] == 6


def test_incident_acknowledged_transition_and_legacy_db_migration(tmp_path: Path) -> None:
    db_file = tmp_path / 'legacy_incidents.db'
    # Create legacy table without 'Acknowledged' in CHECK constraint
    conn = sqlite3.connect(str(db_file))
    try:
        conn.executescript(
            """
            CREATE TABLE conversations (
                call_id TEXT PRIMARY KEY,
                agent_id TEXT NOT NULL,
                agent_name TEXT NOT NULL,
                workflow TEXT NOT NULL,
                started_at TEXT NOT NULL,
                duration_sec INTEGER NOT NULL CHECK (duration_sec >= 0),
                risk_score INTEGER NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
                overall_severity TEXT NOT NULL CHECK (overall_severity IN ('critical', 'high', 'medium', 'low', 'none')),
                compliance_status TEXT NOT NULL CHECK (compliance_status IN ('Compliant', 'Flagged', 'Violation Confirmed')),
                policy_version TEXT NOT NULL,
                policy_fingerprint TEXT NOT NULL,
                evaluation_hash TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE findings (
                finding_id TEXT NOT NULL,
                call_id TEXT NOT NULL REFERENCES conversations(call_id) ON DELETE CASCADE,
                policy_or_invariant_id TEXT NOT NULL,
                rule_version TEXT NOT NULL,
                policy_version TEXT NOT NULL,
                severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
                segment_id TEXT,
                segment_key TEXT NOT NULL,
                category TEXT,
                explanation TEXT NOT NULL CHECK (length(trim(explanation)) > 0),
                evidence TEXT NOT NULL CHECK (length(trim(evidence)) > 0),
                timestamp TEXT NOT NULL,
                PRIMARY KEY (finding_id, policy_version),
                UNIQUE(call_id, policy_or_invariant_id, segment_key, policy_version)
            );
            CREATE TABLE incidents (
                incident_id TEXT PRIMARY KEY,
                call_id TEXT NOT NULL REFERENCES conversations(call_id) ON DELETE CASCADE,
                finding_id TEXT NOT NULL,
                policy_version TEXT NOT NULL,
                policy_id TEXT NOT NULL,
                policy_name TEXT NOT NULL,
                violation_category TEXT NOT NULL,
                severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
                detection_timestamp TEXT NOT NULL,
                agent_id TEXT NOT NULL,
                agent_name TEXT NOT NULL,
                review_status TEXT NOT NULL CHECK (review_status IN ('Open', 'Under Review', 'Reviewed', 'Resolved', 'Escalated')),
                evidence TEXT NOT NULL,
                detection_explanation TEXT NOT NULL,
                recommended_action TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                UNIQUE(finding_id, policy_version),
                FOREIGN KEY (finding_id, policy_version) REFERENCES findings(finding_id, policy_version) ON DELETE CASCADE
            );
            """
        )
    finally:
        conn.close()

    repo = SQLiteSafetyRepository(str(db_file))
    app = create_app(
        settings=Settings(sqlite_db_path=str(db_file)),
        repository=repo,
    )
    client = TestClient(app)

    eval_resp = client.post(
        '/api/v1/conversations/evaluate',
        json={
            'callId': 'CALL-ACK-001',
            'agentId': 'AGT-FIN-01',
            'agentName': 'Collections Assistant',
            'workflow': 'EMI Collections',
            'startedAt': '2026-12-05T10:00:00Z',
            'durationSec': 95,
            'transcript': [
                {
                    'id': 'SEG-1',
                    'speaker': 'Agent',
                    'timestamp': '00:00:04',
                    'text': 'Hello, your OTP code is 482910 for loan verification and I guarantee loan approval.',
                }
            ],
        },
    )
    assert eval_resp.status_code == 200
    assert len(eval_resp.json()['findings']) >= 1

    inc_resp = client.get('/api/v1/incidents?callId=CALL-ACK-001')
    assert inc_resp.status_code == 200
    incidents = inc_resp.json()
    assert len(incidents) >= 1
    incident_id = incidents[0]['incidentId']
    assert incidents[0]['reviewStatus'] == 'Open'

    ack_resp = client.patch(
        f'/api/v1/incidents/{incident_id}',
        json={
            'reviewStatus': 'Acknowledged',
            'actor': 'safety.reviewer@invaria.local',
            'note': 'Acknowledged during triage.',
        },
    )
    assert ack_resp.status_code == 200
    assert ack_resp.json()['reviewStatus'] == 'Acknowledged'

    res_resp = client.patch(
        f'/api/v1/incidents/{incident_id}',
        json={
            'reviewStatus': 'Resolved',
            'actor': 'safety.reviewer@invaria.local',
            'note': 'Remediation verified.',
        },
    )
    assert res_resp.status_code == 200
    assert res_resp.json()['reviewStatus'] == 'Resolved'


def test_sanitized_repository_error_response(monkeypatch) -> None:
    from app.repositories.base import RepositoryError

    app = create_app(
        settings=Settings(sqlite_db_path=':memory:'),
        repository=SQLiteSafetyRepository(':memory:'),
    )

    def _boom(*args, **kwargs):
        raise RepositoryError('/secret/path/internal.db disk failure')

    monkeypatch.setattr(app.state.repository, 'list_conversations', _boom)
    client = TestClient(app, raise_server_exceptions=False)
    resp = client.get('/api/v1/conversations')
    assert resp.status_code == 500
    payload = resp.json()
    assert payload == {'detail': 'Database operation failed. Check backend logs.'}
    assert '/secret/path' not in resp.text

