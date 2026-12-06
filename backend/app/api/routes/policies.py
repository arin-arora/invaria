from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel

from app.engine.invariant_registry import InvariantRegistry
from app.schemas.policy import InvariantDefinition, PolicyCategory, PolicyToggleRequest, Severity

router = APIRouter(prefix='/policies', tags=['Policies'])


class RegisteredPolicySchema(BaseModel):
    """Registered deterministic rule metadata exposed cleanly to the frontend."""

    invariantId: str
    policyId: str
    name: str
    category: PolicyCategory
    severity: Severity
    version: str
    description: str
    enabled: bool
    isDemoRule: bool
    ruleOrigin: Literal['Demonstration Policy', 'Core Invariant']
    detectionMethod: Literal['Deterministic Invariant']


def _to_registered_policy(defn: InvariantDefinition) -> RegisteredPolicySchema:
    return RegisteredPolicySchema(
        invariantId=defn.invariant_id,
        policyId=defn.policy_id,
        name=defn.name,
        category=defn.category,
        severity=defn.severity,
        version=defn.version,
        description=defn.description,
        enabled=defn.enabled,
        isDemoRule=defn.is_demo_rule,
        ruleOrigin='Demonstration Policy' if defn.is_demo_rule else 'Core Invariant',
        detectionMethod='Deterministic Invariant',
    )


def _find_invariant_id(
    registry: InvariantRegistry, policy_or_invariant_id: str
) -> Optional[str]:
    if registry.get(policy_or_invariant_id) is not None:
        return policy_or_invariant_id
    for defn in registry.list_definitions():
        if defn.policy_id == policy_or_invariant_id:
            return defn.invariant_id
    return None


@router.get(
    '',
    response_model=list[RegisteredPolicySchema],
    summary='List registered safety policies and invariants',
)
def list_policies(request: Request) -> list[RegisteredPolicySchema]:
    """Return all registered rules sorted deterministically by invariant ID."""
    registry: InvariantRegistry = request.app.state.invariant_registry
    return [_to_registered_policy(d) for d in registry.list_definitions()]


@router.patch(
    '/{policy_or_invariant_id}',
    response_model=RegisteredPolicySchema,
    summary='Enable or disable a registered safety policy',
)
def toggle_policy(
    policy_or_invariant_id: str,
    body: PolicyToggleRequest,
    request: Request,
) -> RegisteredPolicySchema:
    """Toggle a registered rule by invariantId or policyId."""
    registry: InvariantRegistry = request.app.state.invariant_registry
    target_id = _find_invariant_id(registry, policy_or_invariant_id)
    if target_id is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f'Policy "{policy_or_invariant_id}" not found.',
        )
    updated = registry.set_enabled(target_id, body.enabled)
    return _to_registered_policy(updated)
