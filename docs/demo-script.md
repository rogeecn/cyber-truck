# Demo Script (15 Minutes)

## 1. Objective
Show an end-to-end MVP demo for:
- acute in-the-wild 0day response
- exploitability assessment
- Human-in-the-Loop approval control
- realtime explainable output contract

Audience:
- Security operations leader
- Security analyst
- Product/solution owner

---

## 2. Demo Storyline
- Start from high-risk scenario discovery.
- Move to pending approval to emphasize safety guardrails.
- Show approve and reject branches to prove controllability.
- End with replay/export and contract consistency value.

---

## 3. Timeline (15 min)

| Time | Segment | Goal |
|---|---|---|
| 0:00-1:30 | Opening | Clarify MVP scope and value |
| 1:30-3:00 | Environment ready check | Health + contract artifacts |
| 3:00-6:00 | Pending approval path | Show HITL safety gate |
| 6:00-8:00 | Approve path | Show mitigation closure |
| 8:00-10:00 | Reject path | Show non-blocking fallback |
| 10:00-12:00 | Negative dataset path | Show de-noise / benign validation |
| 12:00-14:00 | Replay + API artifacts | Show traceability and engineering readiness |
| 14:00-15:00 | Wrap-up | Confirm next milestone and ask decisions |

---

## 4. Step-by-step Script

### 4.1 Opening (0:00-1:30)
Narrative:
- "This MVP focuses on two core scenarios: acute 0day blocking and exploitability assessment."
- "All non-AI system interactions are mock-based but strictly unified by one response contract."

Expected impression:
- Scope is controlled.
- Architecture is implementation-ready.

### 4.2 Environment check (1:30-3:00)
Action:
1. Start mock server.
2. Call `GET /healthz`.
3. Trigger one CVE intake (`POST /api/mock/cve/intake`) to show HITL-first entry.
4. Show key docs:
   - `mock-openapi.yaml`
   - `mock-scenario.postman_collection.json`
   - `mock-scenario-api.md`

Narrative:
- "Protocol, code contract, and test collection are aligned."

### 4.3 Pending approval (3:00-6:00)
Action:
- Call `ACUTE_0DAY_PENDING_APPROVAL + POSITIVE` (no decision).

Show:
- `approvalGate.status = PENDING`
- `approvalGate.action = OBSERVE`
- interaction states show `PENDING_APPROVAL`

Narrative:
- "High-risk action is intentionally paused for human confirmation."

### 4.4 Approve branch (6:00-8:00)
Action:
- Call same scenario with `decision=APPROVE`.

Show:
- `status = APPROVED`
- `action = BLOCK`
- interaction states become `MITIGATED`

Narrative:
- "Once approved, workflow closes mitigation loop deterministically."

### 4.5 Reject branch (8:00-10:00)
Action:
- Call same scenario with `decision=REJECT`.

Show:
- `status = REJECTED`
- `action = NONE`
- interaction states become `REJECTED`

Narrative:
- "Reject branch is first-class, not an exception path."

### 4.6 Negative dataset (10:00-12:00)
Action:
- Call `SYSTEM_VULN_CHECK + NEGATIVE`.

Show:
- `approvalGate.status = NOT_REQUIRED`
- interaction states `BENIGN`

Narrative:
- "This demonstrates de-noise behavior: not every alert escalates to blocking."

### 4.7 Replay and artifacts (12:00-14:00)
Action:
- Open `replay-export-format.md`.
- Open `interaction-event-mapping.md`.
- Mention `mock-e2e-cases.md`.

Narrative:
- "Every branch is replayable with time cursor, and frontend effects are contract-driven."

### 4.8 Wrap-up (14:00-15:00)
Narrative:
- "MVP now supports scenario simulation, approval controls, API contract, and test artifacts."
- "Next step: connect one real data source while preserving the same unified contract."

Ask for decision:
1. Which first real source to connect (NDR / EDR / Survey)?
2. Approval policy for production pilot (all manual vs risk-tiered)?

---

## 5. Demo Commands (Quick Copy, via Vite proxy)

> Assume frontend dev server is running (`cd frontend && npm run dev`), and Vite proxies requests to backend.

### Health
```bash
curl -s http://127.0.0.1:5173/healthz
```

### CVE intake (HITL first)
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/cve/intake \
  -H 'Content-Type: application/json' \
  -d '{"cveId":"CVE-2021-44228","pocSummary":"Non-destructive JNDI probe observed in telemetry","targetAsset":"10.0.0.8"}'
```

### Pending
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/scenario/payload \
  -H 'Content-Type: application/json' \
  -d '{"scenarioId":"ACUTE_0DAY_PENDING_APPROVAL","mode":"POSITIVE","targetAsset":"10.0.0.8"}'
```

### Approve
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/scenario/payload \
  -H 'Content-Type: application/json' \
  -d '{"scenarioId":"ACUTE_0DAY_PENDING_APPROVAL","mode":"POSITIVE","targetAsset":"10.0.0.8","decision":"APPROVE"}'
```

### Reject
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/scenario/payload \
  -H 'Content-Type: application/json' \
  -d '{"scenarioId":"ACUTE_0DAY_PENDING_APPROVAL","mode":"POSITIVE","targetAsset":"10.0.0.8","decision":"REJECT"}'
```

### Benign
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/scenario/payload \
  -H 'Content-Type: application/json' \
  -d '{"scenarioId":"SYSTEM_VULN_CHECK","mode":"NEGATIVE","targetAsset":"10.0.0.8"}'
```
