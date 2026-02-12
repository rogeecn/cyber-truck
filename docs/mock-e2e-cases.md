# Mock E2E Test Cases

## Scope
Validate mock scenario data flow end-to-end for:
- positive / negative datasets
- approval gate states (pending / approved / rejected)
- unified response contract consistency

## Preconditions
- Backend mock API endpoint is available (example: `POST /api/mock/scenario/payload`).
- Request body shape follows `docs/mock-scenario-api.md`.
- Frontend event mapping follows `docs/interaction-event-mapping.md`.

## Test Matrix

| Case ID | Scenario | Mode | Decision | Expected Gate | Expected Action | Expected Interaction State |
|---|---|---|---|---|---|---|
| E2E-01 | ACUTE_0DAY_BLOCK | POSITIVE | N/A | APPROVED | BLOCK | MITIGATED |
| E2E-02 | ACUTE_0DAY_BLOCK | NEGATIVE | N/A | NOT_REQUIRED | NONE | BENIGN |
| E2E-03 | ACUTE_0DAY_PENDING_APPROVAL | POSITIVE | omitted | PENDING | OBSERVE | PENDING_APPROVAL |
| E2E-04 | ACUTE_0DAY_PENDING_APPROVAL | POSITIVE | APPROVE | APPROVED | BLOCK | MITIGATED |
| E2E-05 | ACUTE_0DAY_PENDING_APPROVAL | POSITIVE | REJECT | REJECTED | NONE | REJECTED |
| E2E-06 | SYSTEM_VULN_CHECK | POSITIVE | N/A | APPROVED | BLOCK | MITIGATED |
| E2E-07 | SYSTEM_VULN_CHECK | NEGATIVE | N/A | NOT_REQUIRED | NONE | BENIGN |
| E2E-08 | ACUTE_0DAY_CVE_INTAKE | POSITIVE | omitted | PENDING | OBSERVE | PENDING_APPROVAL |
| E2E-09 | ACUTE_0DAY_CVE_INTAKE | POSITIVE | APPROVE | APPROVED | BLOCK | MITIGATED |
| E2E-10 | ACUTE_0DAY_CVE_INTAKE | POSITIVE | REJECT | REJECTED | NONE | REJECTED |

## Detailed Steps

### E2E-01: 0day positive auto-block
1. Send request:
   - `scenarioId=ACUTE_0DAY_BLOCK`
   - `mode=POSITIVE`
2. Verify response:
   - `approvalGate.status=APPROVED`
   - `approvalGate.action=BLOCK`
   - `interactions.length=3` (NDR/NGFW/EDR)
   - all `interactions[].status.phase=RECOMMEND`

### E2E-03: Pending approval
1. Send request:
   - `scenarioId=ACUTE_0DAY_PENDING_APPROVAL`
   - `mode=POSITIVE`
   - no `decision`
2. Verify response:
   - `approvalGate.status=PENDING`
   - `approvalGate.action=OBSERVE`
   - all `interactions[].status.state=PENDING_APPROVAL`
3. Verify frontend:
   - pending badge visible
   - approve/reject CTA enabled

### E2E-05: Rejected path
1. Send request:
   - `scenarioId=ACUTE_0DAY_PENDING_APPROVAL`
   - `mode=POSITIVE`
   - `decision=REJECT`
2. Verify response:
   - `approvalGate.status=REJECTED`
   - `approvalGate.action=NONE`
   - all `interactions[].status.state=REJECTED`
3. Verify frontend:
   - no block animation
   - timeline marks rejected decision event

### E2E-08: CVE intake pending
1. Send request:
   - `POST /api/mock/cve/intake`
   - `cveId=CVE-2021-44228`
   - `pocSummary` non-empty
   - no `decision`
2. Verify response:
   - `scenarioResult.scenarioId=ACUTE_0DAY_CVE_INTAKE`
   - `scenarioResult.approvalGate.status=PENDING`
   - `scenarioResult.approvalGate.action=OBSERVE`

### E2E-10: CVE intake rejected
1. Send request:
   - `POST /api/mock/cve/intake`
   - `decision=REJECT`
2. Verify response:
   - `scenarioResult.approvalGate.status=REJECTED`
   - `scenarioResult.approvalGate.action=NONE`
   - `scenarioResult.interactions[].status.state=REJECTED`

## Contract Assertions (All Cases)
- `metadata/evidence/risk/trace/visual_hint/status` are all present.
- `trace.traceId` is stable for same input tuple (`scenarioId/mode/targetAsset`).
- `status.updatedAt` exists and is ISO-like timestamp.
- `summary` string contains approval status marker.

## Failure-Path Assertions
- Unknown decision values should be rejected at API validation layer.
- Missing required fields (`scenarioId`, `mode`) should return 4xx.
- Mismatched enum values should return 4xx.

## Exit Criteria
- All matrix cases pass.
- No contract field regression.
- Frontend rendering behavior matches event mapping for all approval states.
