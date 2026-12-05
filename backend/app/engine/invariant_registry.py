from __future__ import annotations

import hashlib
import json
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Optional

from app.schemas.conversation import ConversationEventIn
from app.schemas.policy import InvariantDefinition, SafetyFinding


def make_finding_id(
    conversation_id: str,
    invariant_id: str,
    segment_id: Optional[str],
    index: int,
    rule_version: str = '1.0.0',
) -> str:
    """Create a deterministic, reproducible Finding ID from rule inputs."""
    raw = f'{conversation_id}|{invariant_id}|{segment_id or ""}|{index}|{rule_version}'
    digest = hashlib.sha256(raw.encode('utf-8')).hexdigest()[:12].upper()
    return f'FND-{digest}'


def parse_deterministic_timestamp(started_at: str) -> datetime:
    """Parse an ISO-8601 datetime string into UTC deterministically."""
    normalized = started_at.strip()
    if 'T' not in normalized and ' ' not in normalized:
        raise ValueError(
            f'Timestamp "{started_at}" must include both date and time components.'
        )
    if normalized.endswith('Z'):
        normalized = normalized[:-1] + '+00:00'
    dt = datetime.fromisoformat(normalized)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class InvariantRule(ABC):
    """Abstract base interface for deterministic INVARIA invariant rules."""

    definition: InvariantDefinition

    @abstractmethod
    def evaluate(self, conversation: ConversationEventIn) -> list[SafetyFinding]:
        """Evaluate a conversation event deterministically and return zero or more findings."""


class InvariantRegistry:
    """Modular registry for managing and querying deterministic safety invariants."""

    def __init__(self) -> None:
        self._rules: dict[str, InvariantRule] = {}

    def register(self, rule: InvariantRule) -> None:
        """Register an invariant rule; rejects duplicate invariant IDs."""
        inv_id = rule.definition.invariant_id
        if inv_id in self._rules:
            raise ValueError(f'Invariant "{inv_id}" is already registered.')
        self._rules[inv_id] = rule

    def unregister(self, invariant_id: str) -> bool:
        """Remove a rule by invariant_id. Returns True if removed."""
        return self._rules.pop(invariant_id, None) is not None

    def set_enabled(self, invariant_id: str, enabled: bool) -> InvariantDefinition:
        """Toggle an invariant rule's enabled flag and return updated definition."""
        rule = self._rules.get(invariant_id)
        if rule is None:
            raise KeyError(f'Invariant "{invariant_id}" is not registered.')
        rule.definition = rule.definition.model_copy(update={'enabled': enabled})
        return rule.definition

    def get(self, invariant_id: str) -> Optional[InvariantRule]:
        """Fetch a registered rule by invariant_id."""
        return self._rules.get(invariant_id)

    def list_definitions(self, enabled_only: bool = False) -> list[InvariantDefinition]:
        """List registered invariant definitions in deterministic ID order."""
        items = [
            self._rules[key].definition
            for key in sorted(self._rules.keys())
        ]
        if enabled_only:
            return [d for d in items if d.enabled]
        return items

    def get_enabled_rules(self) -> list[InvariantRule]:
        """Return enabled invariant rules sorted deterministically by invariant_id."""
        return [
            self._rules[key]
            for key in sorted(self._rules.keys())
            if self._rules[key].definition.enabled
        ]

    def count(self, enabled_only: bool = False) -> int:
        """Return number of registered (or enabled) invariant rules."""
        return len(self.list_definitions(enabled_only=enabled_only))

    def policy_fingerprint(self) -> str:
        """Compute a reproducible SHA-256 fingerprint of active rule metadata and versions."""
        payload = [
            {
                'invariant_id': d.invariant_id,
                'policy_id': d.policy_id,
                'category': d.category,
                'version': d.version,
                'severity': d.severity,
                'is_demo_rule': d.is_demo_rule,
            }
            for d in self.list_definitions(enabled_only=True)
        ]
        serialized = json.dumps(payload, sort_keys=True, separators=(',', ':'))
        return hashlib.sha256(serialized.encode('utf-8')).hexdigest()[:16]
