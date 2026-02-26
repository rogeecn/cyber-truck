# Mock Server Contract

## 1. Purpose
Provide a single implementation and usage guide that aligns:
- `docs/mock-openapi.yaml`
- `docs/mock-scenario.postman_collection.json`
- `docs/mock-scenario-api.md`
- `backend/src/server.ts`

This contract is for local/mock integration only.

---

## 2. Runtime Entry

Quick start guide:
- `docs/quickstart-mock.md`

Runtime packages:
- root: `package.json` (orchestration scripts)
- backend: `backend/package.json`

one-command scripts:
- full dev (backend + frontend, auto-load root `.env`, fixed frontend port):
  - `npm run dev`
  - `npm run dev:ai`
- backend only:
  - `npm --prefix backend run start`
  - `npm --prefix backend run start:ai`

### 2.1 Programmatic start

```ts
import { startMockServer } from '../backend/src';

const server = startMockServer({
  host: '0.0.0.0',
  port: 3000
});
```

### 2.2 Exposed routes
- `GET /healthz`
- `POST /api/mock/scenario/payload`
- `POST /api/mock/cve/intake`
- `GET /api/mock/scenario/stream`

### 2.3 Optional Genkit analysis enrichment flags
- `AI_ANALYSIS_ENABLED`:
  - `1` / `true` => attempt Genkit model analysis
  - other values => mock analysis only
- `AI_ANALYSIS_MODEL` (default: `gemini-2.5-flash`)
  - Google path: direct model id (e.g. `gemini-2.5-flash`)
  - OpenAI-compatible path: prefix `compat:` (e.g. `compat:gpt-4o-mini`)
- `AI_ANALYSIS_TIMEOUT_MS` (default: `60000`)
- Google credentials:
  - `GEMINI_API_KEY` (required for Google GenAI model path)
- OpenAI-compatible credentials:
  - `AI_COMPAT_BASE_URL` (required for non-default compatible endpoint)
  - `AI_COMPAT_API_KEY` (preferred; fallback to `OPENAI_API_KEY`)

Behavior contract:
- API always returns `ScenarioResult` even when model path fails.
- fallback behavior is explicit in `analysis.fallback=true` and `analysis.errorCode`.

---

## 3. Request/Response Source of Truth

Priority order:
1. `docs/mock-openapi.yaml` (protocol contract)
2. `backend/src/types/unified-contract.ts` (type contract)
3. `docs/mock-scenario-api.md` (human-readable usage guide)

If mismatch occurs, fix in this order:
- update types and server behavior
- update OpenAPI
- update docs and Postman

---

## 4. Postman Alignment

Collection file:
- `docs/mock-scenario.postman_collection.json`

Default variables:
- `baseUrl=http://localhost:3000`
- `targetAsset=10.0.0.8`

Covered cases:
- 0day positive/negative
- pending approval (no decision)
- approve path
- reject path
- vuln check positive/negative
- CVE intake pending/approve/reject branches

---

## 5. Validation and Error Semantics

### 5.1 Input validation
Server rejects with 400 when:
- `scenarioId` invalid
- `mode` invalid
- `decision` invalid
- `cveId` invalid format (for intake endpoint)
- `pocSummary` missing/too short (for intake endpoint)
- `targetAsset` type is invalid
- invalid JSON
- empty body

### 5.2 Error payload

```json
{
  "code": "INVALID_REQUEST",
  "message": "..."
}
```

### 5.3 Payload size guard
- Request body max: `1MB`
- Exceeding limit returns `413 PAYLOAD_TOO_LARGE`

### 5.4 Stream query validation
`GET /api/mock/scenario/stream` reuses scenario payload validation semantics:
- invalid `scenarioId` / `mode` / `decision` query values return `400`
- supports optional `targetAsset`

---

## 6. Approval Branch Contract

`ACUTE_0DAY_PENDING_APPROVAL` + `POSITIVE`:
- no decision -> `PENDING` + `OBSERVE`
- decision=APPROVE -> `APPROVED` + `BLOCK`
- decision=REJECT -> `REJECTED` + `NONE`

`/api/mock/cve/intake`:
- maps to scenario `ACUTE_0DAY_CVE_INTAKE`
- requires CVE + PoC summary intake fields
- returns `scenarioResult` + `intake` metadata (including `requiresApproval` hint)
- high-risk branch remains HITL-first (pending/explicit decision)

Any negative mode:
- `NOT_REQUIRED` + `NONE`

---

## 7. Replay Contract Linkage

Replay output format reference:
- `docs/replay-export-format.md`

Event mapping reference:
- `docs/interaction-event-mapping.md`

Meaning:
- backend status/approval fields are direct inputs for playback timeline and UI effects.

---

## 8. CI/QA Suggestions

Minimal checks:
- Parse OpenAPI successfully.
- Import Postman collection successfully.
- Contract tests for the cases listed in `docs/mock-e2e-cases.md` (including CVE intake branch cases when enabled).
- Ensure response includes unified fields for every interaction item.

---

## 9. Change Management

When adding new scenario or approval status:
1. Update `backend/src/types/unified-contract.ts`
2. Update `backend/src/builder/mock-builder.ts`
3. Update `docs/mock-openapi.yaml`
4. Update `docs/mock-scenario.postman_collection.json`
5. Update `docs/mock-scenario-api.md` and `docs/mock-e2e-cases.md`
6. Update `docs/plan.md` checklist
