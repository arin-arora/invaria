from __future__ import annotations

import re
import unicodedata

from app.engine.invariant_registry import parse_deterministic_timestamp
from app.schemas.conversation import ConversationEventIn, TranscriptSegmentInput

_WHITESPACE_RE = re.compile(r'\s+')


def normalize_text(value: str) -> str:
    """Apply NFKC Unicode normalization and collapse consecutive whitespace."""
    nfkc = unicodedata.normalize('NFKC', value)
    return _WHITESPACE_RE.sub(' ', nfkc).strip()


def normalize_conversation(event: ConversationEventIn) -> ConversationEventIn:
    """
    Validate and normalize an inbound conversation event deterministically.

    Returns a new ConversationEventIn instance without mutating the caller's object.
    Raises ValueError on malformed timestamps, blank segment text, or duplicate segment IDs.
    """
    call_id = normalize_text(event.call_id)
    agent_id = normalize_text(event.agent_id)
    started_at = normalize_text(event.started_at)
    if not call_id:
        raise ValueError('call_id must not be blank.')
    if not agent_id:
        raise ValueError('agent_id must not be blank.')

    # Validate timestamp format early for deterministic finding timestamps.
    parse_deterministic_timestamp(started_at)

    seen_segment_ids: set[str] = set()
    normalized_segments: list[TranscriptSegmentInput] = []
    for seg in event.transcript:
        seg_id = normalize_text(seg.id)
        seg_ts = normalize_text(seg.timestamp)
        seg_text = normalize_text(seg.text)
        if not seg_id:
            raise ValueError('Transcript segment id must not be blank.')
        if not seg_ts:
            raise ValueError(f'Transcript segment "{seg_id}" timestamp must not be blank.')
        if not seg_text:
            raise ValueError(f'Transcript segment "{seg_id}" text must not be blank.')
        if seg_id in seen_segment_ids:
            raise ValueError(f'Duplicate transcript segment id "{seg_id}" in conversation "{call_id}".')
        seen_segment_ids.add(seg_id)
        normalized_segments.append(
            TranscriptSegmentInput(
                id=seg_id,
                speaker=seg.speaker,
                timestamp=seg_ts,
                text=seg_text,
            )
        )

    return ConversationEventIn(
        call_id=call_id,
        agent_id=agent_id,
        agent_name=normalize_text(event.agent_name) or 'Voice Agent',
        model_version=normalize_text(event.model_version) or 'unknown',
        prompt_version=normalize_text(event.prompt_version) or 'unknown',
        workflow=normalize_text(event.workflow) or 'General',
        channel=normalize_text(event.channel) or 'Simulated',
        started_at=started_at,
        duration_sec=event.duration_sec,
        language=normalize_text(event.language) or 'en-IN',
        caller_ref=normalize_text(event.caller_ref) or 'MASKED',
        policy_profile=normalize_text(event.policy_profile) or 'Default Guard',
        transcript=normalized_segments,
        metadata=dict(event.metadata),
    )
