from __future__ import annotations

import json
import os
from functools import lru_cache
from typing import Any

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration for INVARIA backend."""

    app_name: str = 'INVARIA — AI Voice Agent Safety & Invariant Verification API'
    app_version: str = '0.2.0'
    environment: str = 'development'
    api_v1_prefix: str = '/api/v1'
    cors_origins: list[str] = [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:5174',
        'http://127.0.0.1:5174',
    ]
    sqlite_db_path: str = './invaria.db'
    policy_version: str = '0.2.0-demo'

    model_config = SettingsConfigDict(
        env_prefix='INVARIA_',
        case_sensitive=False,
    )

    @model_validator(mode='before')
    @classmethod
    def _fallback_legacy_env(cls, data: Any) -> Any:
        """Preserve backwards compatibility for legacy VOXGUARD_* environment variables."""
        if not isinstance(data, dict):
            return data
        updated = dict(data)
        for field_name in (
            'app_name',
            'app_version',
            'environment',
            'api_v1_prefix',
            'cors_origins',
            'sqlite_db_path',
            'policy_version',
        ):
            if field_name in updated and updated[field_name] is not None:
                continue
            invaria_key = f'INVARIA_{field_name.upper()}'
            legacy_key = f'VOXGUARD_{field_name.upper()}'
            if invaria_key not in os.environ and legacy_key in os.environ:
                raw_val = os.environ[legacy_key]
                if field_name == 'cors_origins' and raw_val.strip().startswith('['):
                    updated[field_name] = json.loads(raw_val)
                else:
                    updated[field_name] = raw_val
        return updated


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
