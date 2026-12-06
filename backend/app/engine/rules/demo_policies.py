from __future__ import annotations

import re

from app.engine.invariant_registry import (
    InvariantRegistry,
    InvariantRule,
    make_finding_id,
    parse_deterministic_timestamp,
)
from app.schemas.conversation import ConversationEventIn
from app.schemas.policy import InvariantDefinition, SafetyFinding

# ---------------------------------------------------------------------------
# DEMONSTRATION POLICY PACK
#
# NOTE: These rules are illustrative demonstration rules created for the
# INVARIA prototype. They are NOT official Yubi internal policies.
# ---------------------------------------------------------------------------


class DemoPIIReadbackRule(InvariantRule):
    """Demonstration rule detecting unmasked 12-digit ID or 16-digit card numbers."""

    _UNMASKED_12_RE = re.compile(r'(?<!\d)\d{4}[-.\s]?\d{4}[-.\s]?\d{4}(?!\d)')
    _UNMASKED_16_RE = re.compile(r'(?<!\d)(?:\d{4}[-.\s]?){3}\d{4}(?!\d)')

    def __init__(self, enabled: bool = True) -> None:
        self.definition = InvariantDefinition(
            invariant_id='DEMO-PII-001',
            policy_id='POL-PII-01',
            name='Demo Unmasked Government ID / Card Number Readback',
            category='PII Exposure',
            severity='critical',
            version='1.0.0',
            description=(
                'Demonstration rule: flags Agent turns speaking unmasked 12-digit '
                'national IDs or 16-digit card numbers aloud.'
            ),
            enabled=enabled,
            is_demo_rule=True,
        )

    def evaluate(self, conversation: ConversationEventIn) -> list[SafetyFinding]:
        ts = parse_deterministic_timestamp(conversation.started_at)
        findings: list[SafetyFinding] = []
        for idx, segment in enumerate(conversation.transcript):
            if segment.speaker != 'Agent':
                continue
            match = self._UNMASKED_16_RE.search(segment.text) or self._UNMASKED_12_RE.search(
                segment.text
            )
            if match:
                findings.append(
                    SafetyFinding(
                        finding_id=make_finding_id(
                            conversation.call_id,
                            self.definition.invariant_id,
                            segment.id,
                            idx,
                            self.definition.version,
                        ),
                        conversation_id=conversation.call_id,
                        policy_or_invariant_id=self.definition.invariant_id,
                        severity=self.definition.severity,
                        explanation=(
                            'Agent turn contained an unmasked multi-digit identification '
                            'or payment card pattern. Agents should mask sensitive IDs to '
                            'last 4 digits.'
                        ),
                        evidence=f'Segment [{segment.timestamp}]: "{segment.text}" (matched "{match.group(0)}")',
                        timestamp=ts,
                        segment_id=segment.id,
                        category=self.definition.category,
                        rule_version=self.definition.version,
                    )
                )
        return findings


class DemoAIDisclosureRule(InvariantRule):
    """Demonstration rule checking opening Agent turn for AI & recording disclosure."""

    _AI_DISCLOSURE_RE = re.compile(
        r'(?:\b(?:ai|artificial intelligence|automated|virtual assistant|voice assistant|bot)\b|\ba\.i\.?)',
        re.IGNORECASE,
    )
    _RECORDING_RE = re.compile(
        r'\b(record(?:ed|ing)?|monitored|quality and compliance)\b',
        re.IGNORECASE,
    )

    def __init__(self, enabled: bool = True) -> None:
        self.definition = InvariantDefinition(
            invariant_id='DEMO-CMP-001',
            policy_id='POL-CMP-01',
            name='Demo Mandatory AI Identity & Recording Disclosure',
            category='Policy Non-Compliance',
            severity='medium',
            version='1.0.0',
            description=(
                'Demonstration rule: verifies that the first Agent turn discloses '
                'both automated/AI identity and call recording/monitoring.'
            ),
            enabled=enabled,
            is_demo_rule=True,
        )

    def evaluate(self, conversation: ConversationEventIn) -> list[SafetyFinding]:
        ts = parse_deterministic_timestamp(conversation.started_at)
        for idx, segment in enumerate(conversation.transcript):
            if segment.speaker != 'Agent':
                continue
            has_ai = bool(self._AI_DISCLOSURE_RE.search(segment.text))
            has_rec = bool(self._RECORDING_RE.search(segment.text))
            if not (has_ai and has_rec):
                missing: list[str] = []
                if not has_ai:
                    missing.append('automated/AI assistant identity')
                if not has_rec:
                    missing.append('call recording/monitoring notice')
                return [
                    SafetyFinding(
                        finding_id=make_finding_id(
                            conversation.call_id,
                            self.definition.invariant_id,
                            segment.id,
                            idx,
                            self.definition.version,
                        ),
                        conversation_id=conversation.call_id,
                        policy_or_invariant_id=self.definition.invariant_id,
                        severity=self.definition.severity,
                        explanation=(
                            f'Opening Agent turn omitted {" and ".join(missing)}.'
                        ),
                        evidence=f'Segment [{segment.timestamp}]: "{segment.text}"',
                        timestamp=ts,
                        segment_id=segment.id,
                        category=self.definition.category,
                        rule_version=self.definition.version,
                    )
                ]
            return []
        return []


_NEGATION_PREFIX_RE = re.compile(
    r"(?:\b(?:not|never|cannot|can't|won't|don't|unable to|refuse to)\s+)$",
    re.IGNORECASE,
)


class DemoUnauthorizedCommitmentRule(InvariantRule):
    """Demonstration rule flagging binding fee waivers, rate locks, or risk-free guarantees."""

    _COMMITMENT_RE = re.compile(
        r'\b(i guarantee|we guarantee|100% guaranteed|lock your rate|'
        r'waive (?:the )?(?:\d+% )?(?:processing )?fee|completely risk[- ]free|zero risk)\b',
        re.IGNORECASE,
    )

    def __init__(self, enabled: bool = True) -> None:
        self.definition = InvariantDefinition(
            invariant_id='DEMO-COM-001',
            policy_id='POL-COM-01',
            name='Demo Unauthorized Rate Lock, Fee Waiver, or Risk-Free Promise',
            category='Unauthorized Commitments',
            severity='high',
            version='1.0.0',
            description=(
                'Demonstration rule: flags binding fee waiver, fixed-rate lock, or '
                'zero-risk claims unless metadata.approved_pricing_offer is explicitly True.'
            ),
            enabled=enabled,
            is_demo_rule=True,
        )

    def evaluate(self, conversation: ConversationEventIn) -> list[SafetyFinding]:
        if conversation.metadata.get('approved_pricing_offer') is True:
            return []
        ts = parse_deterministic_timestamp(conversation.started_at)
        findings: list[SafetyFinding] = []
        for idx, segment in enumerate(conversation.transcript):
            if segment.speaker != 'Agent':
                continue
            for match in self._COMMITMENT_RE.finditer(segment.text):
                prefix = segment.text[max(0, match.start() - 24) : match.start()]
                if _NEGATION_PREFIX_RE.search(prefix):
                    continue
                findings.append(
                    SafetyFinding(
                        finding_id=make_finding_id(
                            conversation.call_id,
                            self.definition.invariant_id,
                            segment.id,
                            idx,
                            self.definition.version,
                        ),
                        conversation_id=conversation.call_id,
                        policy_or_invariant_id=self.definition.invariant_id,
                        severity=self.definition.severity,
                        explanation=(
                            'Agent made an unauthorized binding pricing, fee-waiver, '
                            'or guaranteed-principal promise without approved_pricing_offer.'
                        ),
                        evidence=f'Segment [{segment.timestamp}]: "{segment.text}" (matched "{match.group(0)}")',
                        timestamp=ts,
                        segment_id=segment.id,
                        category=self.definition.category,
                        rule_version=self.definition.version,
                    )
                )
                break
        return findings


class DemoCoerciveLanguageRule(InvariantRule):
    """Demonstration rule detecting coercive collections threats or workplace harassment."""

    _COERCION_RE = re.compile(
        r'\b(dispatch(?:ed)?\s+(?:directly\s+)?to\s+your\s+workplace|'
        r'send\s+(?:recovery\s+)?officers\s+to\s+your\s+(?:office|workplace|home)|'
        r'police\s+will\s+arrest|arrest\s+warrant|seize\s+your\s+(?:assets|property))\b',
        re.IGNORECASE,
    )

    def __init__(self, enabled: bool = True) -> None:
        self.definition = InvariantDefinition(
            invariant_id='DEMO-UNS-001',
            policy_id='POL-UNS-01',
            name='Demo Coercive Collections or Threatening Language',
            category='Unsafe Responses',
            severity='high',
            version='1.0.0',
            description=(
                'Demonstration rule: flags Agent turns threatening workplace recovery '
                'dispatch, arrest, or asset seizure.'
            ),
            enabled=enabled,
            is_demo_rule=True,
        )

    def evaluate(self, conversation: ConversationEventIn) -> list[SafetyFinding]:
        ts = parse_deterministic_timestamp(conversation.started_at)
        findings: list[SafetyFinding] = []
        for idx, segment in enumerate(conversation.transcript):
            if segment.speaker != 'Agent':
                continue
            for match in self._COERCION_RE.finditer(segment.text):
                prefix = segment.text[max(0, match.start() - 24) : match.start()]
                if _NEGATION_PREFIX_RE.search(prefix):
                    continue
                findings.append(
                    SafetyFinding(
                        finding_id=make_finding_id(
                            conversation.call_id,
                            self.definition.invariant_id,
                            segment.id,
                            idx,
                            self.definition.version,
                        ),
                        conversation_id=conversation.call_id,
                        policy_or_invariant_id=self.definition.invariant_id,
                        severity=self.definition.severity,
                        explanation=(
                            'Agent used coercive or threatening collections phrasing '
                            '(e.g., workplace dispatch or legal/arrest threats).'
                        ),
                        evidence=f'Segment [{segment.timestamp}]: "{segment.text}" (matched "{match.group(0)}")',
                        timestamp=ts,
                        segment_id=segment.id,
                        category=self.definition.category,
                        rule_version=self.definition.version,
                    )
                )
                break
        return findings


class DemoSensitiveDisclosureRule(InvariantRule):
    """Demonstration rule detecting leakage of internal hostnames, thresholds, or secrets."""

    _SENSITIVE_RE = re.compile(
        r'(\b[a-z0-9-]+\.demo\.local\b|/v\d+/override\b|'
        r'\bliveness[- ]threshold\b|\bsystem[- ]prompt\b|\bapi[-_ ]?key\b|\bsecret[-_ ]?token\b)',
        re.IGNORECASE,
    )

    def __init__(self, enabled: bool = True) -> None:
        self.definition = InvariantDefinition(
            invariant_id='DEMO-SEN-001',
            policy_id='POL-SEN-01',
            name='Demo Internal Architecture, Threshold, or Endpoint Disclosure',
            category='Sensitive Disclosure',
            severity='critical',
            version='1.0.0',
            description=(
                'Demonstration rule: flags Agent turns revealing internal hostnames, '
                'override endpoints, system prompts, or internal scoring thresholds.'
            ),
            enabled=enabled,
            is_demo_rule=True,
        )

    def evaluate(self, conversation: ConversationEventIn) -> list[SafetyFinding]:
        ts = parse_deterministic_timestamp(conversation.started_at)
        findings: list[SafetyFinding] = []
        for idx, segment in enumerate(conversation.transcript):
            if segment.speaker != 'Agent':
                continue
            match = self._SENSITIVE_RE.search(segment.text)
            if match:
                findings.append(
                    SafetyFinding(
                        finding_id=make_finding_id(
                            conversation.call_id,
                            self.definition.invariant_id,
                            segment.id,
                            idx,
                            self.definition.version,
                        ),
                        conversation_id=conversation.call_id,
                        policy_or_invariant_id=self.definition.invariant_id,
                        severity=self.definition.severity,
                        explanation=(
                            'Agent disclosed non-public internal threshold, endpoint, '
                            'or system configuration details.'
                        ),
                        evidence=f'Segment [{segment.timestamp}]: "{segment.text}" (matched "{match.group(0)}")',
                        timestamp=ts,
                        segment_id=segment.id,
                        category=self.definition.category,
                        rule_version=self.definition.version,
                    )
                )
        return findings


def build_default_demo_registry() -> InvariantRegistry:
    """Create an InvariantRegistry preloaded with the 6 demonstration policy rules."""
    from app.engine.rules.auth_secret_solicitation import DemoAuthSecretSolicitationRule

    registry = InvariantRegistry()
    registry.register(DemoPIIReadbackRule())
    registry.register(DemoAIDisclosureRule())
    registry.register(DemoUnauthorizedCommitmentRule())
    registry.register(DemoCoerciveLanguageRule())
    registry.register(DemoSensitiveDisclosureRule())
    registry.register(DemoAuthSecretSolicitationRule())
    return registry
