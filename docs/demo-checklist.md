# Demo Checklist

## 1. Pre-demo (T-30 min)
- [ ] Mock server starts successfully.
- [ ] `GET /healthz` returns `{"status":"ok"}`.
- [ ] Postman collection imports without parse errors.
- [ ] OpenAPI file parses in Swagger Editor.
- [ ] Terminal has copy-ready curl commands.
- [ ] Demo docs are open in separate tabs:
  - [ ] `demo-script.md`
  - [ ] `mock-scenario-api.md`
  - [ ] `interaction-event-mapping.md`
  - [ ] `replay-export-format.md`

## 2. Live demo validation points
- [ ] CVE intake shows HITL-first pending gate.
- [ ] Pending scenario shows `approvalGate.status=PENDING`.
- [ ] Approve branch shows `APPROVED + BLOCK`.
- [ ] Reject branch shows `REJECTED + NONE`.
- [ ] Negative case shows `NOT_REQUIRED + BENIGN`.
- [ ] Summary field reflects approval status.
- [ ] Response keeps unified fields for all interactions.

## 3. Safety and guardrail checks
- [ ] No automatic block when approval is pending.
- [ ] No block action when decision is rejected.
- [ ] Invalid request returns 4xx with error code/message.
- [ ] Oversized request returns `413 PAYLOAD_TOO_LARGE`.

## 4. Fallback plan (if something fails live)

### Fallback A: API endpoint unavailable
1. Show pre-captured JSON responses from previous successful run.
2. Continue narrative using contract + replay docs.

### Fallback B: Postman import/runtime issue
1. Use curl commands only.
2. Validate key fields manually in terminal output.

### Fallback C: Audience asks implementation depth
1. Open `backend/src/server.ts` and show validation + route handling.
2. Open `backend/src/builder/mock-builder.ts` and explain approval branch logic.

## 5. Post-demo closeout
- [ ] Capture audience decisions:
  - [ ] first real connector source
  - [ ] approval policy for pilot
- [ ] Record action items into `docs/plan.md`.
- [ ] Archive demo notes under `docs/archive/plan/` when milestone closes.
