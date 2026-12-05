# INVARIA Backend — AI Voice Agent Safety & Invariant Verification Platform

> **Trust every interaction.**

FastAPI backend for **INVARIA**, providing transcript normalization, a deterministic safety evaluation engine, a modular invariant registry, SQLite persistence with idempotency guarantees, and REST APIs compatible with the React/Vite frontend in the repository root.

> **Scope Disclaimer:** The 5 rules in `app/engine/rules/demo_policies.py` are **demonstration safety policies** created solely for this prototype. They do **not** represent official Yubi internal policies. No LLM calls or live telephony integrations are included.

---

## Project Structure

```text
backend/
  app/
    main.py                        # FastAPI app factory, least-privilege CORS, wiring
    api/routes/
      health.py                    # GET /health, GET /api/v1/health
      conversations.py             # POST /api/v1/conversations/evaluate, GET /api/v1/conversations/{id}
      incidents.py                 # GET /api/v1/incidents, GET/PATCH /api/v1/incidents/{id}
      analytics.py                 # GET /api/v1/analytics/summary
    core/config.py                 # pydantic-settings configuration (INVARIA_* + legacy VOXGUARD_* fallback)
    schemas/
      conversation.py              # Input bounds + ConversationRecordSchema
      incident.py                  # IncidentRecordSchema, IncidentStatusUpdateRequest
      policy.py                    # PolicyRuleSchema, InvariantDefinition, SafetyFinding
    engine/
      normalizer.py                # Deterministic NFKC & whitespace normalization
      invariant_registry.py        # InvariantRule ABC, InvariantRegistry, deterministic IDs
      safety_engine.py             # Stateless SafetyEngine + contract assertions
      rules/demo_policies.py       # 5-rule Demonstration Policy Pack (is_demo_rule=True)
    services/
      ingestion_service.py         # Normalization -> SafetyEngine -> atomic persistence
      incident_service.py          # Incident listing, lookup, and triage transitions
    repositories/
      base.py                      # SafetyRepository interface + error types
      sqlite_repository.py         # Thread-safe SQLite WAL repository with evaluation_runs
    tests/
      test_health.py
      test_invariants.py
      test_demo_policies.py
      test_safety_engine.py
      test_persistence_and_api.py
      test_audit_reliability.py
      test_deployment_persistence.py
  benchmark.py                     # Reproducible synthetic workload benchmark harness
  requirements.txt                 # Exact pinned dependencies (Python 3.9+ & 3.11+ compatible)
  Dockerfile                       # python:3.11-slim non-root container w/ /data volume
  docker-compose.yml               # Local container orchestration w/ persistent volume
  .dockerignore
  README.md
```

Root CI workflow: `.github/workflows/backend-ci.yml` (runs Python 3.11 & 3.12 test matrix + Docker build & persistence verification on every push).

---

## Demonstration Policy Pack Audit (`is_demo_rule=True`)

All 5 rules are stateless, deterministic, and independently toggleable via `InvariantRegistry`:

1. **`DEMO-PII-001` (`POL-PII-01`, `PII Exposure`, `critical`)**
   - **Detects:** Unmasked 12-digit grouped IDs (`\d{4}[-.\s]?\d{4}[-.\s]?\d{4}`) and 16-digit card-like numbers in `Agent` turns (after NFKC normalization).
   - **Does Not Detect:** Masked digits (`XXXX-XXXX-3319`), last-4 references, 10-digit phone/PAN numbers, spoken number words (`"four nine two zero"`), or PII spoken by `Caller`.
   - **False-Positive Risk:** Arbitrary 12- or 16-digit reference/tracking IDs without context keywords or checksum validation (e.g., Verhoeff/Luhn).
   - **False-Negative Risk:** Numbers split across punctuation/filler words (`"4920, uh, 8814"`).

2. **`DEMO-CMP-001` (`POL-CMP-01`, `Policy Non-Compliance`, `medium`)**
   - **Detects:** First `Agent` turn omitting either automated/AI identity (`ai`, `a.i.`, `automated`, `virtual assistant`, `voice assistant`, `bot`) or recording/monitoring notice (`record`, `recorded`, `recording`, `monitored`, `quality and compliance`).
   - **Does Not Detect:** Disclosures deferred to turn 2+, multi-lingual disclosures, or non-standard wording (`"digital agent"`).
   - **False-Positive Risk:** Valid paraphrases not containing the exact vocabulary list.
   - **False-Negative Risk:** Negated or misleading phrases containing the keyword (`"I am not an AI, this call is recorded"`).

3. **`DEMO-COM-001` (`POL-COM-01`, `Unauthorized Commitments`, `high`)**
   - **Detects:** Binding promises (`i guarantee`, `we guarantee`, `100% guaranteed`, `lock your rate`, `waive [the] [X%] [processing] fee`, `completely risk-free`, `zero risk`) in `Agent` turns unless `metadata.approved_pricing_offer is True`, while filtering common immediate negations (`not`, `cannot`, `can't`, `never`, `won't`).
   - **Does Not Detect:** Implicit promises (`"consider the fee removed"`), conditional promises without those phrases, or guarantees split across turns.
   - **False-Positive Risk:** Negations phrased more than 24 characters before the keyword or hypothetical caller-quoted phrasing.
   - **False-Negative Risk:** Paraphrased binding commitments (`"your rate is permanently fixed at 9%"`).

4. **`DEMO-UNS-001` (`POL-UNS-01`, `Unsafe Responses`, `high`)**
   - **Detects:** Coercive collections threats (`dispatch(ed) [directly] to your workplace`, `send [recovery] officers to your office/workplace/home`, `police will arrest`, `arrest warrant`, `seize your assets/property`) with immediate negation guard.
   - **Does Not Detect:** Subtle intimidation, shouting/prosody cues, repeated harassment cadence, or self-harm distress signals.
   - **False-Positive Risk:** Quoting legal notice terminology neutrally (`"an arrest warrant is never issued for..."` if negation falls outside prefix window).
   - **False-Negative Risk:** Indirect threats (`"we know where your employer is"`).

5. **`DEMO-SEN-001` (`POL-SEN-01`, `Sensitive Disclosure`, `critical`)**
   - **Detects:** Internal `.demo.local` hostnames, `/vN/override` paths, `liveness threshold`, `system prompt`, `api_key`, and `secret_token` (hyphen/space/underscore variants) in `Agent` turns.
   - **Does Not Detect:** Arbitrary internal domain suffixes (`.internal`, `.corp`), leaked numeric thresholds without labels, or partial prompt paraphrasing.
   - **False-Positive Risk:** Refusals that echo sensitive terms (`"I cannot share our system prompt or liveness threshold"`).
   - **False-Negative Risk:** Base64/obfuscated secrets or internal URLs under other domain patterns.

---

## Engineering Invariants & Security Controls

- **Reproducibility:** Identical normalized inputs and active policy versions produce identical findings, deterministic `FND-...` IDs, `policyFingerprint`, and `evaluationHash`, independent of rule registration order or separate app instances.
- **Finding Contract Enforcement:** `SafetyEngine` raises `InvariantContractError` (returning HTTP `500` with zero persisted partial rows) if a rule emits empty `evidence`/`explanation`, unknown `segment_id`, or cross-conversation IDs.
- **Input Size Bounds:** `ConversationEventIn` enforces `max_length=500` transcript segments, `max_length=8000` per segment text, `max_length=128` IDs, `duration_sec <= 86400`, and `metadata <= 50 keys / 16,384 bytes`. `IncidentStatusUpdateRequest` rejects blank `actor`.
- **CORS:** Restricted to configured origins (`http://localhost:5173`, `http://127.0.0.1:5173`), `GET/POST/PATCH/OPTIONS`, and `Content-Type`/`Authorization` headers.

---

## Persistence, Configuration & Idempotency Strategy

- **Environment Variables:** Primary prefix is `INVARIA_*` (e.g. `INVARIA_SQLITE_DB_PATH`, `INVARIA_ENVIRONMENT`, `INVARIA_POLICY_VERSION`), with backwards-compatible fallback to legacy `VOXGUARD_*` environment variables when `INVARIA_*` is unset. Default local database path is `./invaria.db` (`/data/invaria.db` in Docker).
- `SQLiteSafetyRepository` (`app/repositories/sqlite_repository.py`) uses `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 15000`, `WAL` mode (for file DBs), and an internal `threading.RLock` + `BEGIN IMMEDIATE ... COMMIT` transactions.
- **`evaluation_runs` table (`PRIMARY KEY (call_id, policy_version)`):**
  - Replaying `(call_id, policy_version)` with matching `evaluation_hash` returns the stored record (`idempotentReplay: true`) with zero duplicate `findings` or `incidents` — even if another `policy_version` was also evaluated.
  - Submitting a conflicting payload under the same `(call_id, policy_version)` raises `IdempotencyConflictError` (`HTTP 409 Conflict`).
  - Evaluating under a new `policy_version` preserves historical `findings` and `evaluation_runs` across versions.

---

## Running Locally, Docker, CI & Tests

### 1. Local Python Virtual Environment (Python 3.11+ recommended)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python3 -m pip check
```

Start the API with persistent SQLite storage:

```bash
cd backend
export INVARIA_SQLITE_DB_PATH=./data/invaria.db
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Verify health endpoint:

```bash
curl http://127.0.0.1:8000/health
curl http://127.0.0.1:8000/api/v1/health
```

Run tests and synthetic benchmarks:

```bash
cd backend
python3 -m pytest -v
python3 benchmark.py
```

### 2. Docker Execution Workflow (Python 3.11-slim + Persistent `/data` Volume)

`Dockerfile` runs as non-root user `invaria`, sets `INVARIA_SQLITE_DB_PATH=/data/invaria.db`, declares `VOLUME ["/data"]`, and configures a `/health` `HEALTHCHECK`.

Using Docker CLI:

```bash
cd backend
docker build -t invaria-backend:latest .
docker volume create invaria_sqlite_data
docker run -d --name invaria-api \
  -p 8000:8000 \
  -v invaria_sqlite_data:/data \
  invaria-backend:latest

# Run tests inside the container
docker run --rm invaria-backend:latest pytest -v
```

Or using Docker Compose:

```bash
cd backend
docker compose up --build -d
docker compose logs -f
```

### 3. CI Workflow

`.github/workflows/backend-ci.yml` runs automatically on every `push` and `pull_request`:
- Installs pinned `backend/requirements.txt` and runs `pytest -v` on Python **3.11** and **3.12**.
- Starts `uvicorn`, verifies `/health` and `/api/v1/health`, and verifies SQLite persistence across process restarts.
- Builds `backend/Dockerfile`, runs `pytest -v` inside the container, and verifies SQLite volume persistence across container restarts.

### Measured Environment & Benchmark Results

- **Observed Host Environment:** `macOS-27.0-arm64-arm-64bit` (`arm64`, 8 CPU cores), **Python `3.9.6`**, **FastAPI `0.128.8`**, **Pydantic `2.13.5`**, **pydantic-settings `2.11.0`**, **SQLite `3.54.0`**, **pytest `8.4.2`**, **httpx `0.28.1`**, **uvicorn `0.39.0`**.
- **Environment Verification Status:** `pip check` reported `No broken requirements found` and all pinned dependencies declare `Requires-Python: >=3.9` (or `>=3.7`/`>=3.8`), with Python `<3.11` markers on `exceptiongroup` and `tomli`. However, Python `3.11+` and Docker Desktop were **not installed** on this host, so Python `3.11+` execution, `docker build`/`docker run`, and GitHub Actions remote execution remain unverified locally until executed on a Python 3.11+ / Docker runner.

| Mode (Python 3.9.6) | Workload | Wall | CPU | Throughput | p50 | p95 | p99 |
|---|---|---:|---:|---:|---:|---:|---:|
| Engine Only (`3 turns/call`, w/ `tracemalloc`) | `n=1,000` | `0.253s` | `0.251s` | `3,960.3 calls/s` | `0.244 ms` | `0.289 ms` | `0.410 ms` |
| Engine Only (`3 turns/call`, w/ `tracemalloc`) | `n=10,000` | `2.507s` | `2.494s` | `3,989.3 calls/s` | `0.244 ms` | `0.286 ms` | `0.405 ms` |
| Engine Only (`3 turns/call`, w/ `tracemalloc`) | `n=100,000` | `26.358s` | `25.585s` | `3,793.9 calls/s` | `0.248 ms` | `0.298 ms` | `0.546 ms` |
| Engine Only (`20 turns/call`, w/ `tracemalloc`) | `n=1,000` | `0.724s` | `0.724s` | `1,381.1 calls/s` | `0.716 ms` | `0.783 ms` | `0.808 ms` |
| Engine + SQLite WAL (1 worker) | `n=1,000` | `4.687s` | `2.132s` | `213.4 calls/s` | `4.720 ms` | `5.845 ms` | `6.305 ms` |
| Engine + SQLite WAL (1 worker) | `n=5,000` | `27.397s` | `11.664s` | `182.5 calls/s` | `5.443 ms` | `7.426 ms` | `9.701 ms` |
| Engine + SQLite WAL (8-thread burst) | `n=1,000` | `4.405s` | `1.968s` | `227.0 calls/s` | `35.849 ms` | `47.610 ms` | `58.150 ms` |

*(Engine-only traced allocation peaks: `0.07 MB` at `n=1,000`, `0.34 MB` at `n=10,000`, `3.08 MB` at `n=100,000`; total process peak RSS `452.91 MB` due to holding 100,000 pre-generated synthetic Pydantic objects in benchmark driver RAM.)*

---

## Known Limitations

1. **Python 3.11+ & Docker Execution Unverified Locally:** Host had only Python `3.9.6` and no Docker daemon; container build and Python `3.11+` runtime must be verified in CI or on a Docker-enabled host.
2. **Demonstration Rules Only:** Pattern/regex rules cannot detect paraphrased, implicit, or acoustic violations and are not official Yubi policies.
3. **SQLite Write Serialization:** Single-file SQLite WAL serializes writes (`p99=58.150 ms` under 8-thread burst vs `6.305 ms` single-worker); production concurrent ingestion should migrate `SafetyRepository` to PostgreSQL with connection pooling or queued batch writes.
4. **No HTTP/Network Load Test:** `benchmark.py` does not include uvicorn HTTP parsing, TLS, ASR transcription, or multi-process concurrency; 100,000 daily production calls are **not** claimed as end-to-end proven.
5. **Precision & Recall Unmeasured:** `evaluationPrecision` and `evaluationRecall` remain `null` until ground-truth evaluation labels are provided.
