from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.engine.invariant_registry import InvariantRegistry
from app.main import create_app
from app.repositories.sqlite_repository import SQLiteSafetyRepository


def test_health_root_endpoint() -> None:
    app = create_app(
        settings=Settings(sqlite_db_path=':memory:'),
        repository=SQLiteSafetyRepository(':memory:'),
    )
    client = TestClient(app)

    response = client.get('/health')
    assert response.status_code == 200
    payload = response.json()

    assert payload['status'] == 'ok'
    assert payload['engine_mode'] == 'deterministic'
    assert payload['registered_invariants_count'] == 6
    assert payload['policy_version'] == '0.2.0-demo'
    assert 'timestamp' in payload


def test_health_v1_endpoint_with_custom_registry() -> None:
    app = create_app(
        settings=Settings(sqlite_db_path=':memory:', policy_version='custom-test'),
        registry=InvariantRegistry(),
        repository=SQLiteSafetyRepository(':memory:'),
    )
    client = TestClient(app)

    response = client.get('/api/v1/health')
    assert response.status_code == 200
    payload = response.json()

    assert payload['status'] == 'ok'
    assert payload['service'] == 'INVARIA — AI Voice Agent Safety & Invariant Verification API'
    assert payload['registered_invariants_count'] == 0
    assert payload['policy_version'] == 'custom-test'
