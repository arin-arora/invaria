# Problem 4 – AI Voice Agent Safety & Invariant Verification

**Candidate Name:** Arin Arora  
**Institution:** VIT Bhopal University  
**College Roll Number:** 23BCE11106 
**GitHub Repository:** https://github.com/arin-arora/invaria  
**Target Commit Hash:** [PLACEHOLDER: ENTER FINAL FREEZE COMMIT HASH]  

---

## 1. Problem Definition
AI voice agents in regulated finance (KYC, collections, loan origination) risk leaking PII, omitting disclosures, making unauthorized fee/rate promises, using coercive threats, exposing internals, or soliciting caller credentials. Manual call sampling misses prompt/model regressions and lacks reproducible, evidence-backed incident trails. **INVARIA** deterministically verifies normalized transcripts so every breach links to exact evidence and auditable remediation.

## 2. Solution Approach with Use Case
INVARIA evaluates conversation transcripts against modular safety rules and records findings as trackable incidents.
- **Use Case:** An agent says *"Your full ID number is 1234 5678 9012, and I guarantee we will waive the processing fee."* INVARIA normalizes the transcript, evaluates 6 **demonstration policies** (illustrative rules, explicitly **not** official Yubi policies), emits segment-linked findings (`DEMO-PII-001`, `DEMO-COM-001`, `DEMO-CMP-001`), opens trackable incidents (`Open → Acknowledged → Resolved`), and updates analytics.
- **Scope:** Detection is strictly **deterministic and rule-based** (NFKC normalization, regex patterns, negation/warning clause guards)—not semantic LLM or acoustic AI detection.

## 3. User Interface Design
The React 18, TypeScript, and Tailwind CSS console (`vite.config.ts` on dedicated port `5174`, proxying `/api` and `/health` to `:8000` with `502` diagnostics) exposes six plain-English routes:
- **Overview (`/`):** Overall status (`Not enough data`, `No violations detected`, `Attention required`, `Critical issues detected`), four backend-backed KPIs (`Conversations analyzed`, `Violations detected`, `Open issues`, `Safety score` showing `"Insufficient data"` at zero calls), recent issues, and recent calls.
- **Conversations (`/conversations`):** Customer vs. AI Agent transcript inspector with highlighted evidence and simplified `"Analyze a Conversation"` modal.
- **Violations (`/violations`):** Plain-English triage (*what happened*, *agent quote*, *severity*, *next step*) wired to backend `Acknowledge`/`Resolve` APIs and audit trails.
- **Policies, Analytics, Settings:** Live demonstration-policy toggles, Recharts analytics from real persisted records, and collapsible technical diagnostics.

## 4. System Architecture & Technical Approach
- **Backend:** FastAPI + Pydantic v2 + SQLite (`backend/app/`). `IngestionService` executes `normalize_conversation()` → `SafetyEngine.evaluate_conversation()` → atomic `SQLiteSafetyRepository.save_evaluation_bundle()`.
- **Endpoints:** `/health`, `/api/v1/health`, `/api/v1/system/status`, `/api/v1/conversations/evaluate`, `/api/v1/conversations/{id}`, `/api/v1/incidents`, `/api/v1/policies`, `/api/v1/analytics/summary`.
- **Rule Registry:** `InvariantRegistry` evaluates 6 toggleable `is_demo_rule=True` rules (`DEMO-PII-001`, `DEMO-CMP-001`, `DEMO-COM-001`, `DEMO-UNS-001`, `DEMO-SEN-001`, `DEMO-AUT-001`) sorted deterministically by `invariant_id`.

## 5. Invariants, Concurrency & Edge Conditions
- **Engineering Invariants:** Stateless per-call evaluation; deterministic SHA-256 `finding_id`, `policy_fingerprint`, and `evaluation_hash` independent of registration order; `InvariantContractError` aborting persistence if evidence or IDs mismatch; automatic SQLite `incidents` constraint migration; bounded inputs (`<=500` turns, `<=8000` chars/turn, `<=16 KB` metadata).
- **Concurrency & Persistence:** `SQLiteSafetyRepository` uses `threading.RLock`, `WAL` mode, `PRAGMA foreign_keys = ON`, `busy_timeout = 15000`, and `BEGIN IMMEDIATE` transactions. `evaluation_runs(call_id, policy_version)` guarantees idempotent replays and HTTP `409` on payload hash conflicts.

## 6. Empirical Benchmarks & Performance Metrics
Measured via `backend/benchmark.py` (6 rules, `macOS-27.0-arm64`, 8 cores, Python `3.9.6`, SQLite `3.54.0`):
- **Engine Only (`3 turns`):** `n=1,000`: `2,506.8 calls/s` (`p99=1.409 ms`); `n=10,000`: `3,277.3 calls/s` (`p99=0.586 ms`); `n=100,000`: `3,271.2 calls/s` (`30.570s`, `p50=0.290 ms`, `p99=0.590 ms`, `3.08 MB` traced peak). `20 turns` (`n=1,000`): `1,108.9 calls/s` (`p99=1.048 ms`).
- **Engine + SQLite WAL:** `1 worker` (`n=1,000`): `210.2 calls/s` (`p50=4.702 ms`, `p99=7.743 ms`); `1 worker` (`n=5,000`): `185.2 calls/s` (`p99=8.912 ms`); `8-thread` (`n=1,000`): `214.4 calls/s` (`p99=48.844 ms`).
- **Verification:** `pytest -v`: **45 passed in 0.79s**; `tsc --noEmit` & `vite build`: **0 errors**. Precision/recall stay `null` without ground-truth labels.

## 7. Trade-Off Analysis & Scalability Limits
- **Why SQLite:** Zero external DB setup, ACID durability, and sub-10ms writes (`~210 calls/s`) suit single-node prototype verification.
- **Production Scaling:** Single-file WAL serializes writes (`p99` rises from `7.7 ms` to `48.8 ms` across 8 threads). Multi-worker production requires swapping `SafetyRepository` (`repositories/base.py`) to PostgreSQL with pooled connections, async ingestion queues, and an optional semantic/acoustic classifier behind the deterministic gate. Python `3.11+` and Docker CI (`backend-ci.yml`) are configured but unverified locally on `Python 3.9.6`.

## 8. AI Assistance Audit Log
- **Tools:** Antigravity AI coding assistant for backend/frontend refactoring, test authoring, and UX redesign.
- **Defects Caught & Fixed:**
  1. In `sqlite_repository.py`, AI-generated migration called `conn.executescript()` inside `BEGIN IMMEDIATE ... COMMIT`. Because `executescript()` auto-commits, startup raised `sqlite3.OperationalError: cannot commit - no transaction is active` during `pytest` collection; fixed using explicit `conn.execute()` calls.
  2. Early AI-built UI pre-filled a sample violation inside the analysis modal and let Vite return blank `HTTP 500` on offline backends (`ECONNREFUSED`), misleading users; fixed with empty initial form state, `"Insufficient data"` zero-call guards, and `502` JSON proxy diagnostics.
