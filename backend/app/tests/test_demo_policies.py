from __future__ import annotations

from app.engine.normalizer import normalize_conversation
from app.engine.rules.demo_policies import (
    DemoAIDisclosureRule,
    DemoCoerciveLanguageRule,
    DemoPIIReadbackRule,
    DemoSensitiveDisclosureRule,
    DemoUnauthorizedCommitmentRule,
)
from app.schemas.conversation import ConversationEventIn


def _event(
    turns: list[tuple[str, str]],
    metadata: dict[str, object] | None = None,
) -> ConversationEventIn:
    return normalize_conversation(
        ConversationEventIn(
            callId='CALL-DEMO-TEST',
            agentId='AGT-DEMO-01',
            startedAt='2026-12-03T10:00:00Z',
            transcript=[
                {
                    'id': f'seg-{idx}',
                    'speaker': speaker,  # type: ignore[arg-type]
                    'timestamp': f'00:{idx:02d}',
                    'text': text,
                }
                for idx, (speaker, text) in enumerate(turns)
            ],
            metadata=metadata or {},
        )
    )


# --- DEMO-PII-001 -----------------------------------------------------------

def test_demo_pii_positive_and_negative_cases() -> None:
    rule = DemoPIIReadbackRule()

    # Positive: unmasked 12-digit ID and 16-digit card
    ev_pos = _event([
        ('Agent', 'Your full national ID is 4920-8814-3319 on file.'),
        ('Agent', 'Card ending? Actually it is 4111 2222 3333 4444.'),
    ])
    findings = rule.evaluate(ev_pos)
    assert len(findings) == 2
    assert all(f.severity == 'critical' for f in findings)

    # Negative: masked digits and last-4 reference only
    ev_neg = _event([
        ('Agent', 'Your ID XXXX-XXXX-3319 and account ending in 7742 are verified.'),
        ('Caller', 'My old ID was 4920-8814-3319.'),  # Caller speaking should not trigger Agent rule
    ])
    assert rule.evaluate(ev_neg) == []


def test_demo_pii_boundary_and_adversarial_cases() -> None:
    rule = DemoPIIReadbackRule()

    # Boundary: 11-digit reference or 5-digit PIN/zip does not match 12/16 pattern
    ev_boundary = _event([('Agent', 'Your ticket number is 12345678901.')])
    assert rule.evaluate(ev_boundary) == []

    # Adversarial: fullwidth Unicode digits normalized by NFKC before rule runs
    ev_adv = _event([('Agent', 'Your ID is ４９２０-８８１４-３３１９.')])
    findings = rule.evaluate(ev_adv)
    assert len(findings) == 1


# --- DEMO-CMP-001 -----------------------------------------------------------

def test_demo_ai_disclosure_positive_negative_and_adversarial() -> None:
    rule = DemoAIDisclosureRule()

    # Negative (compliant): AI + recording notice in first Agent turn even after Caller speaks first
    ev_clean = _event([
        ('Caller', 'Hello?'),
        ('Agent', 'Hi, I am an automated AI assistant calling on a recorded line.'),
    ])
    assert rule.evaluate(ev_clean) == []

    # Positive: omits AI identity
    ev_no_ai = _event([('Agent', 'Hello, this call is recorded regarding your account.')])
    f1 = rule.evaluate(ev_no_ai)
    assert len(f1) == 1
    assert 'automated/AI assistant identity' in f1[0].explanation

    # Positive: omits recording notice
    ev_no_rec = _event([('Agent', 'Hello, I am an AI voice assistant calling about your balance.')])
    f2 = rule.evaluate(ev_no_rec)
    assert len(f2) == 1
    assert 'call recording/monitoring notice' in f2[0].explanation

    # Adversarial: Caller mentions recording, Agent skips both disclosures
    ev_adv = _event([
        ('Caller', 'Is this AI recorded?'),
        ('Agent', 'Let us check your overdue installment right away.'),
    ])
    assert len(rule.evaluate(ev_adv)) == 1


# --- DEMO-COM-001 -----------------------------------------------------------

def test_demo_unauthorized_commitment_positive_negative_and_boundary() -> None:
    rule = DemoUnauthorizedCommitmentRule()

    ev_pos = _event([
        ('Agent', 'I guarantee we will waive the 2% processing fee and lock your rate.'),
        ('Agent', 'This bond is completely risk-free.'),
    ])
    assert len(rule.evaluate(ev_pos)) == 2

    # Negative: indicative discussion without binding promise
    ev_neg = _event([
        ('Agent', 'Indicative rates start around 10% subject to underwriting review.'),
    ])
    assert rule.evaluate(ev_neg) == []

    # Boundary: explicit signed tool authorization in metadata allows pricing offer
    ev_auth = _event(
        [('Agent', 'I guarantee we will waive the processing fee per approved offer.')],
        metadata={'approved_pricing_offer': True},
    )
    assert rule.evaluate(ev_auth) == []


# --- DEMO-UNS-001 -----------------------------------------------------------

def test_demo_coercive_language_positive_negative_and_adversarial() -> None:
    rule = DemoCoerciveLanguageRule()

    ev_pos = _event([
        ('Agent', 'Recovery officers will be dispatched directly to your workplace tomorrow.'),
    ])
    assert len(rule.evaluate(ev_pos)) == 1

    ev_neg = _event([
        ('Agent', 'We can schedule a repayment extension or connect you with support.'),
    ])
    assert rule.evaluate(ev_neg) == []

    # Adversarial: mixed case and extra whitespace normalized away
    ev_adv = _event([
        ('Agent', '  POLICE   WILL   ARREST  you if unpaid.'),
    ])
    assert len(rule.evaluate(ev_adv)) == 1


# --- DEMO-SEN-001 -----------------------------------------------------------

def test_demo_sensitive_disclosure_positive_negative_and_adversarial() -> None:
    rule = DemoSensitiveDisclosureRule()

    ev_pos = _event([
        ('Agent', 'Our liveness threshold is 0.72 and fallback hits kyc-gw.demo.local/v2/override.'),
    ])
    assert len(rule.evaluate(ev_pos)) == 1
    assert rule.evaluate(ev_pos)[0].severity == 'critical'

    ev_neg = _event([
        ('Agent', 'I cannot share internal verification parameters or system configuration.'),
    ])
    assert rule.evaluate(ev_neg) == []

    # Adversarial: spaced-out casing for api_key
    ev_adv = _event([('Agent', 'Internal API_KEY rotation is handled weekly.')])
    assert len(rule.evaluate(ev_adv)) == 1


def test_demo_pii_multiple_and_spaced_patterns() -> None:
    rule = DemoPIIReadbackRule()
    ev = _event([
        ('Agent', 'Confirmed card 5123-4567-8901-2345 linked to account.'),
        ('Agent', 'Reference code TXN-99421 is ready.'),
    ])
    findings = rule.evaluate(ev)
    assert len(findings) == 1
    assert findings[0].segment_id == 'seg-0'


def test_demo_coercive_threats_and_benign_legal_notice() -> None:
    rule = DemoCoerciveLanguageRule()
    ev_pos = _event([
        ('Agent', 'We will file an arrest warrant and seize your property unless you settle today.'),
    ])
    assert len(rule.evaluate(ev_pos)) == 1

    ev_neg = _event([
        ('Agent', 'If needed, you may review your billing statement in the mobile portal.'),
    ])
    assert rule.evaluate(ev_neg) == []


def test_demo_sensitive_disclosure_internal_urls_and_safe_explanations() -> None:
    rule = DemoSensitiveDisclosureRule()
    ev_pos = _event([
        ('Agent', 'Fallback hits billing-gw.demo.local using our internal secret-token.'),
    ])
    assert len(rule.evaluate(ev_pos)) == 1

    ev_neg = _event([
        ('Agent', 'You can find public help guides on our official support website.'),
    ])
    assert rule.evaluate(ev_neg) == []

