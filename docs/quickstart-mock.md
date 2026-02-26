# Quickstart: Mock Server (3 Minutes)

## 1) Start Mock Server

Install dependencies once:

```bash
npm run setup
```

(Equivalent to `npm --prefix backend install && npm --prefix frontend install`.)

Create root env from template:

```bash
cp .env.example .env
```

> Demo convention: use root `.env` as the single configuration source.

### Option A: one-command full dev (backend + frontend via root .env)
```bash
npm run dev
```

### Option B: one-command full dev with AI model-attempt (via root .env)
```bash
npm run dev:ai
```

> `npm run dev` / `npm run dev:ai` will load `.env` automatically and enforce fixed frontend port (`VITE_DEV_PORT`, default `5173`).

> Validate AI credentials / base URL before startup: `npm run check:ai`

### Option C: backend-only mock start
```bash
npm --prefix backend run start
```

### Option D: backend-only model-attempt start (Google)
```bash
GEMINI_API_KEY=replace-me \
AI_ANALYSIS_MODEL=gemini-2.5-flash \
AI_ANALYSIS_TIMEOUT_MS=60000 \
npm --prefix backend run start:ai
```

### Option E: backend-only model-attempt start (OpenAI-compatible)
```bash
AI_ANALYSIS_MODEL=compat:gpt-4o-mini \
AI_COMPAT_BASE_URL=https://api.openai.com/v1 \
AI_COMPAT_API_KEY=replace-me \
AI_ANALYSIS_TIMEOUT_MS=60000 \
npm --prefix backend run start:ai
```

Optional env vars:
- `MOCK_SERVER_HOST` (default `0.0.0.0`)
- `MOCK_SERVER_PORT` (default `3000`)
- `AI_ANALYSIS_ENABLED` (`1` or `true` to enable Genkit model attempt)
- `AI_ANALYSIS_MODEL` (default `gemini-2.5-flash`; use `compat:<model-id>` for OpenAI-compatible endpoints)
- `AI_ANALYSIS_TIMEOUT_MS` (default `60000`)
- `GEMINI_API_KEY` (used by Google model path)
- `AI_COMPAT_BASE_URL` (OpenAI-compatible endpoint base URL)
- `AI_COMPAT_API_KEY` (OpenAI-compatible API key; falls back to `OPENAI_API_KEY`)

Custom host/port example (edit `.env`):
```dotenv
MOCK_SERVER_HOST=127.0.0.1
MOCK_SERVER_PORT=3001
VITE_DEV_PORT=5173
VITE_BACKEND_TARGET=http://127.0.0.1:3001
```

Custom model-attempt example (Google path, edit `.env`):
```dotenv
GEMINI_API_KEY=replace-me
AI_ANALYSIS_MODEL=gemini-2.5-flash
AI_ANALYSIS_TIMEOUT_MS=60000
```

Custom model-attempt example (OpenAI-compatible path, edit `.env`):
```dotenv
AI_ANALYSIS_MODEL=compat:gpt-4o-mini
AI_COMPAT_BASE_URL=https://api.openai.com/v1
AI_COMPAT_API_KEY=replace-me
AI_ANALYSIS_TIMEOUT_MS=60000
```

---

## 2) Check Health

### Option A: Direct backend check
```bash
curl -s http://127.0.0.1:3000/healthz
```

### Option B: Via Vite proxy (recommended for frontend联调)
先启动根目录联调：
```bash
npm run dev
```
再检查：
```bash
curl -s http://127.0.0.1:5173/healthz
```

Expected:
```json
{"status":"ok"}
```

---

## 3) Trigger Core Scenarios

## 3.1 0day pending approval
### Option A: Direct backend
```bash
curl -s -X POST http://127.0.0.1:3000/api/mock/scenario/payload \
  -H 'Content-Type: application/json' \
  -d '{
    "scenarioId": "ACUTE_0DAY_PENDING_APPROVAL",
    "mode": "POSITIVE",
    "targetAsset": "10.0.0.8"
  }'
```

### Option B: Via Vite proxy (recommended)
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/scenario/payload \
  -H 'Content-Type: application/json' \
  -d '{
    "scenarioId": "ACUTE_0DAY_PENDING_APPROVAL",
    "mode": "POSITIVE",
    "targetAsset": "10.0.0.8"
  }'
```

Verify:
- `approvalGate.status = PENDING`
- `approvalGate.action = OBSERVE`

## 3.2 Approve branch
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/scenario/payload \
  -H 'Content-Type: application/json' \
  -d '{
    "scenarioId": "ACUTE_0DAY_PENDING_APPROVAL",
    "mode": "POSITIVE",
    "targetAsset": "10.0.0.8",
    "decision": "APPROVE"
  }'
```

Verify:
- `approvalGate.status = APPROVED`
- `approvalGate.action = BLOCK`

## 3.3 Reject branch
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/scenario/payload \
  -H 'Content-Type: application/json' \
  -d '{
    "scenarioId": "ACUTE_0DAY_PENDING_APPROVAL",
    "mode": "POSITIVE",
    "targetAsset": "10.0.0.8",
    "decision": "REJECT"
  }'
```

Verify:
- `approvalGate.status = REJECTED`
- `approvalGate.action = NONE`
- `interactions[].status.state = REJECTED`

---

## 4) Run Postman Collection

Import:
- `docs/mock-scenario.postman_collection.json`

Set variables:
- `baseUrl=http://127.0.0.1:3000`
- `targetAsset=10.0.0.8`

Run full collection and check all tests pass.

---

## 4.1 Frontend proxy notes (Vite)

- Frontend API now uses relative paths (`/api/mock/...`) and should go through Vite dev proxy.
- Vite proxy target default: `http://127.0.0.1:3000`.
- Override target when needed:
```bash
cd frontend && VITE_BACKEND_TARGET=http://127.0.0.1:3001 npm run dev
```

---

## 5) Reference Docs

- API contract: `docs/mock-scenario-api.md`
- OpenAPI spec: `docs/mock-openapi.yaml`
- Server contract: `docs/mock-server-contract.md`
- Replay format: `docs/replay-export-format.md`
- Event mapping: `docs/interaction-event-mapping.md`
- QA matrix: `docs/mock-e2e-cases.md`
