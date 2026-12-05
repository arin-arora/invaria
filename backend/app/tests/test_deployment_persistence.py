from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_app


def test_sqlite_env_var_configuration(tmp_path, monkeypatch) -> None:
    db_path = str(tmp_path / 'data' / 'invaria.db')
    monkeypatch.setenv('INVARIA_SQLITE_DB_PATH', db_path)
    monkeypatch.setenv('INVARIA_ENVIRONMENT', 'production')
    get_settings.cache_clear()
    try:
        cfg = Settings()
        assert cfg.sqlite_db_path == db_path
        assert cfg.environment == 'production'
    finally:
        get_settings.cache_clear()


def test_legacy_voxguard_env_var_backwards_compatibility(tmp_path, monkeypatch) -> None:
    db_path = str(tmp_path / 'legacy' / 'voxguard.db')
    monkeypatch.delenv('INVARIA_SQLITE_DB_PATH', raising=False)
    monkeypatch.delenv('INVARIA_ENVIRONMENT', raising=False)
    monkeypatch.setenv('VOXGUARD_SQLITE_DB_PATH', db_path)
    monkeypatch.setenv('VOXGUARD_ENVIRONMENT', 'staging')
    get_settings.cache_clear()
    try:
        cfg = Settings()
        assert cfg.sqlite_db_path == db_path
        assert cfg.environment == 'staging'
    finally:
        get_settings.cache_clear()


def test_sqlite_persistence_across_app_restart(tmp_path) -> None:
    db_file = str(tmp_path / 'persistent' / 'invaria.db')

    # Instance 1: evaluate conversation and update incident status
    app1 = create_app(settings=Settings(sqlite_db_path=db_file, environment='production'))
    client1 = TestClient(app1)

    health1 = client1.get('/health')
    assert health1.status_code == 200
    assert health1.json()['environment'] == 'production'
    assert health1.json()['service'] == 'INVARIA — AI Voice Agent Safety & Invariant Verification API'

    eval_res = client1.post(
        '/api/v1/conversations/evaluate',
        json={
            'callId': 'CALL-RESTART-001',
            'agentId': 'AGT-COL-04',
            'startedAt': '2026-12-03T10:00:00Z',
            'transcript': [
                {
                    'id': 'seg-1',
                    'speaker': 'Agent',
                    'timestamp': '00:02',
                    'text': 'Your full ID is 4920-8814-3319.',
                }
            ],
        },
    )
    assert eval_res.status_code == 200
    incidents = client1.get('/api/v1/incidents?callId=CALL-RESTART-001').json()
    assert len(incidents) == 2
    inc_id = incidents[0]['incidentId']
    patch_res = client1.patch(
        f'/api/v1/incidents/{inc_id}',
        json={'reviewStatus': 'Reviewed', 'actor': 'Ops Lead'},
    )
    assert patch_res.status_code == 200

    # Simulate container/process restart with brand-new app instance on same DB path
    del client1
    del app1

    app2 = create_app(settings=Settings(sqlite_db_path=db_file, environment='production'))
    client2 = TestClient(app2)

    conv_res = client2.get('/api/v1/conversations/CALL-RESTART-001')
    assert conv_res.status_code == 200
    assert conv_res.json()['callId'] == 'CALL-RESTART-001'
    assert len(conv_res.json()['findings']) == 2

    inc_after = client2.get(f'/api/v1/incidents/{inc_id}').json()
    assert inc_after['reviewStatus'] == 'Reviewed'

    summary = client2.get('/api/v1/analytics/summary').json()
    assert summary['totalConversations'] == 1
    assert summary['totalIncidents'] == 2
