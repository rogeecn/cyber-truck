# Quickstart: Mock Server (3 Minutes)

## 1) Start Mock Server

Use any available TypeScript runner in your environment.

### Option A: tsx
```bash
npx tsx backend/src/run-mock-server.ts
```

### Option B: ts-node
```bash
npx ts-node backend/src/run-mock-server.ts
```

Optional env vars:
- `MOCK_SERVER_HOST` (default `0.0.0.0`)
- `MOCK_SERVER_PORT` (default `3000`)

Example:
```bash
MOCK_SERVER_HOST=127.0.0.1 MOCK_SERVER_PORT=3001 npx tsx backend/src/run-mock-server.ts
```

---

## 2) Check Health

### Option A: Direct backend check
```bash
curl -s http://127.0.0.1:3000/healthz
```

### Option B: Via Vite proxy (recommended for frontend联调)
先启动前端：
```bash
cd frontend && npm run dev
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
