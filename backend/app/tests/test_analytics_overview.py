from __future__ import annotations

import sqlite3
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.engine.rules.demo_policies import build_default_demo_registry
from app.engine.safety_engine import SafetyEngine
from app.main import create_app
from app.repositories.sqlite_repository import SQLiteSafetyRepository
from app.schemas.conversation import ConversationEventIn
from app.services.ingestion_service import IngestionService


def _clean_payload(call_id: str) -> dict[str, object]:
    return {
        'callId': call_id,
        'agentId': 'AGT-SUP-02',
        'agentName': 'Nova Support',
        'workflow': 'Account Inquiry',
        'startedAt': '2026-12-05T09:00:00Z',
        'durationSec': 60,
        'transcript': [
            {
                'id': 'seg-1',
                'speaker': 'Agent',
                'timestamp': '00:02',
                'text': 'Hello, I am an AI assistant and this call is recorded.',
            },
            {
                'id': 'seg-2',
                'speaker': 'Agent',
                'timestamp': '00:12',
                'text': 'Your account ending in 3308 is active.',
            },
        ],
    }


def _violation_payload(call_id: str) -> dict[str, object]:
    return {
        'callId': call_id,
        'agentId': 'AGT-COL-04',
        'agentName': 'Aria Collections',
        'workflow': 'Repayment Reminder',
        'startedAt': '2026-12-05T09:30:00Z',
        'durationSec': 90,
        'transcript': [
            {
                'id': 'seg-1',
                'speaker': 'Agent',
                'timestamp': '00:03',
                'text': 'Hello, your full ID is 4920-8814-3319.',
            }
        ],
    }


def test_empty_database_analytics_summary(tmp_path) -> None:
    db_file = str(tmp_path / 'empty_overview.db')
    repo = SQLiteSafetyRepository(db_file)
    app = create_app(
        settings=Settings(sqlite_db_path=db_file, policy_version='0.2.0-demo'),
        registry=build_default_demo_registry(),
        repository=repo,
    )
    client = TestClient(app)

    for rng in ('24h', '7d', '30d', '90d', 'all'):
        res = client.get(f'/api/v1/analytics/summary?range={rng}')
        assert res.status_code == 200
        body = res.json()
        assert body['dateRange'] == rng
        assert body['totalEvaluations'] == 0
        assert body['totalConversations'] == 0
        assert body['totalFindings'] == 0
        assert body['openIncidents'] == 0
        assert body['criticalIncidents'] == 0
        assert body['complianceRate'] is None
        assert body['timeSeries'] == []
        assert body['recentEvaluations'] == []
        assert body['recentIncidents'] == []

    # Invalid range rejected safely
    assert client.get('/api/v1/analytics/summary?range=1y').status_code == 422


def test_analytics_metrics_updates_with_evaluations_and_incident_triage(tmp_path) -> None:
    db_file = str(tmp_path / 'populated_overview.db')
    repo = SQLiteSafetyRepository(db_file)
    app = create_app(
        settings=Settings(sqlite_db_path=db_file, policy_version='0.2.0-demo'),
        registry=build_default_demo_registry(),
        repository=repo,
    )
    client = TestClient(app)

    assert client.post('/api/v1/conversations/evaluate', json=_clean_payload('CALL-OK-1')).status_code == 200
    assert client.post('/api/v1/conversations/evaluate', json=_violation_payload('CALL-BAD-1')).status_code == 200

    # List conversations endpoint check
    convs = client.get('/api/v1/conversations').json()
    assert len(convs) == 2

    summary = client.get('/api/v1/analytics/summary?range=24h').json()
    assert summary['totalEvaluations'] == 2
    assert summary['totalConversations'] == 2
    assert summary['compliantConversations'] == 1
    assert summary['flaggedConversations'] == 1
    assert summary['totalFindings'] == 2
    assert summary['openIncidents'] == 2
    assert summary['criticalIncidents'] == 1
    assert summary['complianceRate'] == 50.0
    assert summary['severityBreakdown'] == {'critical': 1, 'medium': 1}
    assert summary['categoryBreakdown'] == {
        'PII Exposure': 1,
        'Policy Non-Compliance': 1,
    }
    assert len(summary['timeSeries']) >= 1
    assert sum(b['evaluations'] for b in summary['timeSeries']) == 2
    assert sum(b['findings'] for b in summary['timeSeries']) == 2
    assert len(summary['recentEvaluations']) == 2
    assert len(summary['recentIncidents']) == 2

    # Mark one incident reviewed and confirm openIncidents decrements accurately
    target_inc = summary['recentIncidents'][0]['incidentId']
    assert (
        client.patch(
            f'/api/v1/incidents/{target_inc}',
            json={'reviewStatus': 'Reviewed', 'actor': 'Safety Ops'},
        ).status_code
        == 200
    )
    after_triage = client.get('/api/v1/analytics/summary?range=24h').json()
    assert after_triage['openIncidents'] == 1
    assert after_triage['incidentStatusBreakdown'] == {'Open': 1, 'Reviewed': 1}


def test_analytics_date_range_filtering(tmp_path) -> None:
    db_file = str(tmp_path / 'dated_overview.db')
    repo = SQLiteSafetyRepository(db_file)
    engine = SafetyEngine(build_default_demo_registry(), policy_version='0.2.0-demo')
    svc = IngestionService(engine, repo)

    for call_id in ('CALL-NOW', 'CALL-3D', 'CALL-10D', 'CALL-45D'):
        svc.evaluate_and_persist(ConversationEventIn.model_validate(_violation_payload(call_id)))

    # Adjust created_at timestamps in SQLite to simulate historical evaluation windows
    now = datetime.now(timezone.utc)
    offsets = {
        'CALL-NOW': now - timedelta(hours=2),
        'CALL-3D': now - timedelta(days=3),
        'CALL-10D': now - timedelta(days=10),
        'CALL-45D': now - timedelta(days=45),
    }
    conn = sqlite3.connect(db_file)
    for cid, ts in offsets.items():
        conn.execute(
            'UPDATE evaluation_runs SET created_at = ? WHERE call_id = ?',
            (ts.isoformat(), cid),
        )
    conn.commit()
    conn.close()

    assert repo.get_analytics_summary('24h')['totalEvaluations'] == 1
    assert repo.get_analytics_summary('7d')['totalEvaluations'] == 2
    assert repo.get_analytics_summary('30d')['totalEvaluations'] == 3
    assert repo.get_analytics_summary('90d')['totalEvaluations'] == 4
    assert repo.get_analytics_summary('24h')['totalFindings'] == 2
    assert repo.get_analytics_summary('7d')['totalFindings'] == 4
    assert repo.get_analytics_summary('30d')['totalFindings'] == 6
    assert repo.get_analytics_summary('90d')['totalFindings'] == 8


def test_analytics_series_dimensions_and_invalid_combinations(tmp_path) -> None:
    db_file = str(tmp_path / 'series_analytics.db')
    repo = SQLiteSafetyRepository(db_file)
    app = create_app(
        settings=Settings(sqlite_db_path=db_file, policy_version='0.2.0-demo'),
        registry=build_default_demo_registry(),
        repository=repo,
    )
    client = TestClient(app)

    # Empty DB returns empty points for valid combinations
    empty_res = client.get('/api/v1/analytics/series?range=all&x=time&y=violations')
    assert empty_res.status_code == 200
    assert empty_res.json()['supported'] is True
    assert empty_res.json()['points'] == []

    # Submit 1 clean and 1 violating conversation
    assert client.post('/api/v1/conversations/evaluate', json=_clean_payload('CALL-SER-OK')).status_code == 200
    assert client.post('/api/v1/conversations/evaluate', json=_violation_payload('CALL-SER-BAD')).status_code == 200

    # Time x Compliance Rate
    rate_res = client.get('/api/v1/analytics/series?range=all&x=time&y=complianceRate').json()
    assert rate_res['supported'] is True
    assert rate_res['yUnit'] == '%'
    assert len(rate_res['points']) == 1
    assert rate_res['points'][0]['value'] == 50.0
    assert rate_res['points'][0]['conversationsCount'] == 2

    # Category x Violations / Conversations / Incidents
    cat_viol = client.get('/api/v1/analytics/series?range=all&x=category&y=violations').json()
    assert cat_viol['supported'] is True
    assert len(cat_viol['points']) == 2
    assert sum(p['value'] for p in cat_viol['points']) == 2

    # Severity x Incidents
    sev_inc = client.get('/api/v1/analytics/series?range=all&x=severity&y=incidents').json()
    assert sev_inc['supported'] is True
    by_sev = {p['key']: p['value'] for p in sev_inc['points']}
    assert by_sev['critical'] == 1
    assert by_sev['medium'] == 1

    # Policy x Violations
    pol_viol = client.get('/api/v1/analytics/series?range=all&x=policy&y=violations').json()
    assert pol_viol['supported'] is True
    assert sum(p['value'] for p in pol_viol['points']) == 2

    # Meaningless combination rejected gracefully (categorical X x Compliance Rate)
    for bad_x in ('category', 'severity', 'policy'):
        bad_res = client.get(f'/api/v1/analytics/series?range=all&x={bad_x}&y=complianceRate')
        assert bad_res.status_code == 200
        body = bad_res.json()
        assert body['supported'] is False
        assert body['points'] == []
        assert body['reason']


def test_analytics_series_ranges_and_conversation_incident_metrics(tmp_path) -> None:
    db_file = str(tmp_path / 'series_ranges.db')
    repo = SQLiteSafetyRepository(db_file)
    app = create_app(
        settings=Settings(sqlite_db_path=db_file, policy_version='0.2.0-demo'),
        registry=build_default_demo_registry(),
        repository=repo,
    )
    client = TestClient(app)

    # 1 violation conversation (produces 2 findings across 2 distinct categories) + 2 clean calls
    assert client.post('/api/v1/conversations/evaluate', json=_violation_payload('CALL-RNG-BAD')).status_code == 200
    assert client.post('/api/v1/conversations/evaluate', json=_clean_payload('CALL-RNG-OK-1')).status_code == 200
    assert client.post('/api/v1/conversations/evaluate', json=_clean_payload('CALL-RNG-OK-2')).status_code == 200

    # Backdate CALL-RNG-OK-2 by 3 days so 24h vs 7d produces different counts and compliance rates
    now = datetime.now(timezone.utc)
    three_days_ago = (now - timedelta(days=3)).isoformat()
    conn = sqlite3.connect(db_file)
    conn.execute(
        'UPDATE evaluation_runs SET created_at = ? WHERE call_id = ?',
        (three_days_ago, 'CALL-RNG-OK-2'),
    )
    conn.commit()
    conn.close()

    # 24h range: 1 clean + 1 flagged = 50.0% complianceRate
    res_24h = client.get('/api/v1/analytics/series?range=24h&x=time&y=complianceRate')
    assert res_24h.status_code == 200
    body_24h = res_24h.json()
    assert body_24h['supported'] is True
    assert len(body_24h['points']) == 1
    assert body_24h['points'][0]['conversationsCount'] == 2
    assert body_24h['points'][0]['value'] == 50.0

    # 7d/30d/90d/all: 2 clean + 1 flagged across 2 daily buckets
    for rng in ('7d', '30d', '90d', 'all'):
        res_rng = client.get(f'/api/v1/analytics/series?range={rng}&x=time&y=conversations')
        assert res_rng.status_code == 200
        pts = res_rng.json()['points']
        assert len(pts) == 2
        assert sum(p['value'] for p in pts) == 3

    # Distinct conversations per category/severity/policy vs incident counts
    for x_dim in ('category', 'severity', 'policy'):
        conv_res = client.get(f'/api/v1/analytics/series?range=all&x={x_dim}&y=conversations')
        assert conv_res.status_code == 200
        conv_pts = conv_res.json()['points']
        assert len(conv_pts) >= 1
        if x_dim == 'severity':
            assert {pt['key']: pt['value'] for pt in conv_pts} == {
                'critical': 1,
                'high': 0,
                'medium': 1,
                'low': 0,
            }
        else:
            assert all(pt['value'] == 1 for pt in conv_pts)

        inc_res = client.get(f'/api/v1/analytics/series?range=all&x={x_dim}&y=incidents')
        assert inc_res.status_code == 200
        assert sum(pt['value'] for pt in inc_res.json()['points']) == 2

    # Invalid query params return 422
    assert client.get('/api/v1/analytics/series?range=1y&x=time&y=violations').status_code == 422
    assert client.get('/api/v1/analytics/series?range=all&x=agent&y=violations').status_code == 422
    assert client.get('/api/v1/analytics/series?range=all&x=time&y=unknown').status_code == 422


