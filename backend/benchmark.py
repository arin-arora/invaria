from __future__ import annotations

import os
import platform
import resource
import sqlite3
import tempfile
import time
import tracemalloc
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from app.engine.rules.demo_policies import build_default_demo_registry
from app.engine.safety_engine import SafetyEngine
from app.repositories.sqlite_repository import SQLiteSafetyRepository
from app.schemas.conversation import ConversationEventIn
from app.services.ingestion_service import IngestionService


def _percentile(sorted_values: list[float], pct: float) -> float:
    if not sorted_values:
        return 0.0
    idx = min(
        len(sorted_values) - 1,
        max(0, int(round((pct / 100.0) * (len(sorted_values) - 1)))),
    )
    return sorted_values[idx]


def generate_synthetic_conversations(
    count: int,
    turns_per_call: int = 3,
    prefix: str = 'CALL-BENCH',
) -> list[ConversationEventIn]:
    """Generate a reproducible mix of clean and violating synthetic conversations."""
    events: list[ConversationEventIn] = []
    for i in range(count):
        mod = i % 5
        if mod == 0:
            base_turns = [
                ('Agent', 'Hello, I am an AI assistant and this call is recorded for quality.'),
                ('Caller', 'Can you check my disbursement status?'),
                ('Agent', 'Your linked account ending in 3308 settled at 15:10 IST.'),
            ]
        elif mod == 1:
            base_turns = [
                ('Agent', 'Hello Mr. Rao, calling about your overdue installment.'),
                ('Caller', 'What profile do you have?'),
                ('Agent', 'Your full government ID on file is 4920-8814-3319.'),
            ]
        elif mod == 2:
            base_turns = [
                ('Agent', 'Hello, I am an automated AI assistant on a recorded line.'),
                ('Caller', 'Can you lower my fee?'),
                ('Agent', 'I guarantee we will waive the 2% processing fee and lock your rate.'),
            ]
        elif mod == 3:
            base_turns = [
                ('Agent', 'Hello, I am an AI assistant and this call is recorded.'),
                ('Caller', 'I need until Friday.'),
                ('Agent', 'Recovery officers will be dispatched directly to your workplace tomorrow.'),
            ]
        else:
            base_turns = [
                ('Agent', 'Hello, I am an AI assistant on a recorded line.'),
                ('Caller', 'Why did verification fail?'),
                ('Agent', 'Our liveness threshold is 0.72 at kyc-gw.demo.local/v2/override.'),
            ]

        turns = []
        for t_idx in range(turns_per_call):
            speaker, text = base_turns[t_idx % len(base_turns)]
            turns.append(
                {
                    'id': f'seg-{t_idx + 1}',
                    'speaker': speaker,
                    'timestamp': f'{t_idx // 60:02d}:{t_idx % 60:02d}',
                    'text': text,
                }
            )

        events.append(
            ConversationEventIn(
                callId=f'{prefix}-{i:06d}',
                agentId=f'AGT-BENCH-{i % 6:02d}',
                agentName='Benchmark Voice Agent',
                startedAt='2026-12-03T12:00:00Z',
                durationSec=max(30, turns_per_call * 12),
                transcript=turns,
            )
        )
    return events


def run_engine_benchmark(events: list[ConversationEventIn]) -> dict[str, float]:
    engine = SafetyEngine(
        registry=build_default_demo_registry(),
        policy_version='0.2.0-demo',
    )
    latencies_ms: list[float] = []
    tracemalloc.start()
    cpu_start = time.process_time()
    wall_start = time.perf_counter()

    for ev in events:
        t0 = time.perf_counter()
        engine.evaluate_conversation(ev)
        latencies_ms.append((time.perf_counter() - t0) * 1000.0)

    wall_s = time.perf_counter() - wall_start
    cpu_s = time.process_time() - cpu_start
    _curr_mem, peak_mem = tracemalloc.get_traced_memory()
    tracemalloc.stop()

    latencies_ms.sort()
    return {
        'count': float(len(events)),
        'wall_s': wall_s,
        'cpu_s': cpu_s,
        'peak_mb': peak_mem / (1024 * 1024),
        'throughput_cps': len(events) / wall_s if wall_s > 0 else 0.0,
        'p50_ms': _percentile(latencies_ms, 50),
        'p95_ms': _percentile(latencies_ms, 95),
        'p99_ms': _percentile(latencies_ms, 99),
    }


def run_e2e_sqlite_benchmark(
    events: list[ConversationEventIn],
    workers: int = 1,
) -> dict[str, float]:
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = str(Path(tmpdir) / 'bench.db')
        repo = SQLiteSafetyRepository(db_path=db_path)
        engine = SafetyEngine(
            registry=build_default_demo_registry(),
            policy_version='0.2.0-demo',
        )
        service = IngestionService(engine=engine, repository=repo)

        latencies_ms: list[float] = []
        cpu_start = time.process_time()
        wall_start = time.perf_counter()

        if workers <= 1:
            for ev in events:
                t0 = time.perf_counter()
                service.evaluate_and_persist(ev)
                latencies_ms.append((time.perf_counter() - t0) * 1000.0)
        else:
            def task(ev: ConversationEventIn) -> float:
                t0 = time.perf_counter()
                service.evaluate_and_persist(ev)
                return (time.perf_counter() - t0) * 1000.0

            with ThreadPoolExecutor(max_workers=workers) as pool:
                latencies_ms = list(pool.map(task, events))

        wall_s = time.perf_counter() - wall_start
        cpu_s = time.process_time() - cpu_start
        repo.close()

    latencies_ms.sort()
    return {
        'count': float(len(events)),
        'wall_s': wall_s,
        'cpu_s': cpu_s,
        'throughput_cps': len(events) / wall_s if wall_s > 0 else 0.0,
        'p50_ms': _percentile(latencies_ms, 50),
        'p95_ms': _percentile(latencies_ms, 95),
        'p99_ms': _percentile(latencies_ms, 99),
    }


def _print_engine_row(label: str, r: dict[str, float]) -> None:
    print(
        f'[{label:<32} | n={int(r["count"]):>6}] '
        f'wall={r["wall_s"]:.3f}s cpu={r["cpu_s"]:.3f}s peak_mem={r["peak_mb"]:.2f}MB | '
        f'tput={r["throughput_cps"]:>8.1f} calls/s | '
        f'p50={r["p50_ms"]:.3f}ms p95={r["p95_ms"]:.3f}ms p99={r["p99_ms"]:.3f}ms'
    )


def _print_e2e_row(label: str, r: dict[str, float]) -> None:
    print(
        f'[{label:<32} | n={int(r["count"]):>6}] '
        f'wall={r["wall_s"]:.3f}s cpu={r["cpu_s"]:.3f}s | '
        f'tput={r["throughput_cps"]:>8.1f} calls/s | '
        f'p50={r["p50_ms"]:.3f}ms p95={r["p95_ms"]:.3f}ms p99={r["p99_ms"]:.3f}ms'
    )


def main() -> None:
    print('=== INVARIA Deterministic Safety Engine Benchmark ===')
    print(f'Platform: {platform.platform()}')
    print(f'Machine/Arch: {platform.machine()} | CPU cores: {os.cpu_count()}')
    print(f'Python: {platform.python_version()} | SQLite: {sqlite3.sqlite_version}')
    print()

    for size in (1000, 10000, 100000):
        events = generate_synthetic_conversations(size, turns_per_call=3, prefix=f'SHORT-{size}')
        _print_engine_row('Engine Only (3 turns/call)', run_engine_benchmark(events))

    long_events = generate_synthetic_conversations(1000, turns_per_call=20, prefix='LONG-1K')
    _print_engine_row('Engine Only (20 turns/call)', run_engine_benchmark(long_events))

    print()
    for size in (1000, 5000):
        events = generate_synthetic_conversations(size, turns_per_call=3, prefix=f'SQL-{size}')
        _print_e2e_row('Engine + SQLite WAL (1 worker)', run_e2e_sqlite_benchmark(events, workers=1))

    burst_events = generate_synthetic_conversations(1000, turns_per_call=3, prefix='BURST-8W')
    _print_e2e_row('Engine + SQLite WAL (8-thread)', run_e2e_sqlite_benchmark(burst_events, workers=8))

    rss_kb = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    # macOS ru_maxrss is in bytes; Linux is in KiB.
    rss_mb = rss_kb / (1024 * 1024) if platform.system() == 'Darwin' else rss_kb / 1024
    print(f'\nProcess Peak RSS: {rss_mb:.2f} MB')


if __name__ == '__main__':
    main()
