# INVARIA — AI Voice Agent Safety & Invariant Verification Platform

> **Trust every interaction.**

INVARIA is an AI voice-agent safety and invariant verification platform that evaluates conversational interactions against explicit safety policies, identifies violations, generates evidence-backed findings, and provides monitoring and analytics.

## Overview

- **Frontend (`src/`):** React, Vite, TypeScript, Tailwind CSS, Recharts, Lucide React, and React Router enterprise safety console (currently running against a simulated telemetry & policy abstraction layer ready to bind to FastAPI endpoints).
- **Backend (`backend/`):** FastAPI, Pydantic, and SQLite WAL service implementing deterministic transcript normalization, a modular invariant registry, an isolated `SafetyEngine`, idempotent evaluation persistence (`evaluation_runs`), and REST endpoints.
- **CI/CD (`.github/workflows/backend-ci.yml`):** GitHub Actions workflow testing Python 3.11 & 3.12, SQLite persistence across Uvicorn restarts, and Docker build + mounted-volume container persistence.

> **Important Scope Notice:** The five safety policies implemented in `backend/app/engine/rules/demo_policies.py` and the demo rules in `src/data/mockData.ts` are **illustrative demonstration rules**, not official Yubi internal policies. No LLM classification or live telephony integration is included in this release.

## Quick Start

### Frontend

```bash
npm install
npm run dev
```

Verify frontend types and production bundle:

```bash
npm run lint
npm run build
```

### Backend

See [backend/README.md](backend/README.md) for complete setup, API contracts, Docker usage, and measured benchmarks.

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Run backend tests:

```bash
cd backend
python3 -m pytest -v
```
