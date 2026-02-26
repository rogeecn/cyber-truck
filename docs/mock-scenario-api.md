# Mock Scenario API Contract

## 1. Purpose
This document defines the backend mock API contract for scenario-driven interaction data.

Goals:
- Use unified interaction schema for all mock system connectors.
- Support verification with positive/negative datasets.
- Support Human-in-the-Loop decision branches for high-risk actions.

---

## 2. API Entry

```ts
fetchScenarioPayload(
  scenarioId: ScenarioId,
  mode: ScenarioMode,
  targetAsset?: string,
  decision?: ApprovalDecision
): ScenarioResult
```

From:
- `backend/src/index.ts`

---

## 3. Request Contract

### 3.1 Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `scenarioId` | `ScenarioId` | Yes | Scenario identifier |
| `mode` | `ScenarioMode` | Yes | Positive / Negative dataset mode |
| `targetAsset` | `string` | No | Target asset identifier (IP/host), default `10.0.0.8` |
| `decision` | `ApprovalDecision` | No | Human decision for pending-approval scenario |

### 3.2 Enums

```ts
type ScenarioId =
  | 'ACUTE_0DAY_BLOCK'
  | 'ACUTE_0DAY_PENDING_APPROVAL'
  | 'ACUTE_0DAY_CVE_INTAKE'
  | 'SYSTEM_VULN_CHECK';

enum ScenarioMode {
  POSITIVE = 'POSITIVE',
  NEGATIVE = 'NEGATIVE'
}

type ApprovalDecision = 'APPROVE' | 'REJECT';
```

### 3.3 Decision Rules
- `decision` is only meaningful when:
  - `scenarioId = ACUTE_0DAY_PENDING_APPROVAL`
  - `mode = POSITIVE`
- In all other cases, `decision` is ignored.

---

## 4. Response Contract

```ts
interface ScenarioResult {
  scenarioId: ScenarioId;
  mode: ScenarioMode;
  targetAsset: string;
  interactions: UnifiedInteractionResponse[];
  approvalGate: ApprovalGate;
  summary: string;
  analysis?: ScenarioAnalysis;
}

interface ApprovalGate {
  required: boolean;
  status: 'NOT_REQUIRED' | 'PENDING' | 'APPROVED' | 'REJECTED';
  reason: string;
  action: 'BLOCK' | 'OBSERVE' | 'NONE';
  approver?: string;
  decidedAt?: string;
}

interface ScenarioAnalysis {
  source: 'MOCK' | 'MODEL';
  model: string;
  text: string;
  generatedAt: string;
  confidence?: number;
  fallback?: boolean;
  errorCode?: string;
}
```

`interactions[]` follows unified schema:
- `metadata`
- `evidence`
- `risk`
- `trace`
- `visual_hint`
- `status`

`analysis` semantics:
- default behavior returns mock analysis (`source=MOCK`).
- when `AI_ANALYSIS_ENABLED=1` and Genkit runtime is available, server attempts model analysis (`source=MODEL`).
- if model path fails or times out, response still succeeds with fallback mock analysis and marks:
  - `analysis.fallback = true`
  - `analysis.errorCode = AI_ANALYSIS_*`

---

## 5. Scenario Coverage Matrix

| Scenario | Mode | Decision | Expected approvalGate.status | Expected approvalGate.action | Expected interaction status.state |
|---|---|---|---|---|---|
| `ACUTE_0DAY_BLOCK` | `POSITIVE` | N/A | `APPROVED` | `BLOCK` | `MITIGATED` |
| `ACUTE_0DAY_BLOCK` | `NEGATIVE` | N/A | `NOT_REQUIRED` | `NONE` | `BENIGN` |
| `ACUTE_0DAY_PENDING_APPROVAL` | `POSITIVE` | omitted | `PENDING` | `OBSERVE` | `PENDING_APPROVAL` |
| `ACUTE_0DAY_PENDING_APPROVAL` | `POSITIVE` | `APPROVE` | `APPROVED` | `BLOCK` | `MITIGATED` |
| `ACUTE_0DAY_PENDING_APPROVAL` | `POSITIVE` | `REJECT` | `REJECTED` | `NONE` | `REJECTED` |
| `ACUTE_0DAY_CVE_INTAKE` | `POSITIVE` | omitted | `PENDING` | `OBSERVE` | `PENDING_APPROVAL` |
| `ACUTE_0DAY_CVE_INTAKE` | `POSITIVE` | `APPROVE` | `APPROVED` | `BLOCK` | `MITIGATED` |
| `ACUTE_0DAY_CVE_INTAKE` | `POSITIVE` | `REJECT` | `REJECTED` | `NONE` | `REJECTED` |
| `SYSTEM_VULN_CHECK` | `POSITIVE` | N/A | `APPROVED` | `BLOCK` | `MITIGATED` |
| `SYSTEM_VULN_CHECK` | `NEGATIVE` | N/A | `NOT_REQUIRED` | `NONE` | `BENIGN` |

---

## 6. Usage Examples

### 6.0 Optional AI analysis env flags

```bash
# Enable Genkit model analysis path
AI_ANALYSIS_ENABLED=1

# Optional: model id and timeout (ms)
# Google path (default): gemini model id
AI_ANALYSIS_MODEL=gemini-2.5-flash

# OpenAI-compatible path: prefix with compat:
# AI_ANALYSIS_MODEL=compat:gpt-4o-mini

AI_ANALYSIS_TIMEOUT_MS=60000

# Google path credentials
GEMINI_API_KEY=<your-key>

# OpenAI-compatible path credentials
AI_COMPAT_BASE_URL=https://api.openai.com/v1
AI_COMPAT_API_KEY=<your-compat-key>
```

Notes:
- Backend package manifest includes Genkit dependencies (`genkit`, `@genkit-ai/google-genai`, `@genkit-ai/compat-oai`).
- If selected model path is unavailable, backend degrades gracefully to mock analysis and sets `analysis.fallback=true`.

### 6.1 Threat confirmed, auto-block path

```ts
const result = fetchScenarioPayload('ACUTE_0DAY_BLOCK', 'POSITIVE', '10.0.0.8');
```

Expected:
- `approvalGate.status = APPROVED`
- `approvalGate.action = BLOCK`
- `interactions` contains NDR + NGFW + EDR

### 6.2 Human approval pending

```ts
const result = fetchScenarioPayload('ACUTE_0DAY_PENDING_APPROVAL', 'POSITIVE', '10.0.0.8');
```

Expected:
- `approvalGate.status = PENDING`
- `approvalGate.action = OBSERVE`

### 6.3 Human approved

```ts
const result = fetchScenarioPayload(
  'ACUTE_0DAY_PENDING_APPROVAL',
  'POSITIVE',
  '10.0.0.8',
  'APPROVE'
);
```

Expected:
- `approvalGate.status = APPROVED`
- `approvalGate.action = BLOCK`

### 6.4 Human rejected

```ts
const result = fetchScenarioPayload(
  'ACUTE_0DAY_PENDING_APPROVAL',
  'POSITIVE',
  '10.0.0.8',
  'REJECT'
);
```

Expected:
- `approvalGate.status = REJECTED`
- `approvalGate.action = NONE`
- `interactions[].status.state = REJECTED`

### 6.5 CVE intake + pending approval

```ts
const result = fetchScenarioPayload('ACUTE_0DAY_CVE_INTAKE', 'POSITIVE', '10.0.0.8');
```

Expected:
- `approvalGate.status = PENDING`
- `approvalGate.action = OBSERVE`
- branch is HITL-first for high-risk intake

### 6.6 Benign validation

```ts
const result = fetchScenarioPayload('SYSTEM_VULN_CHECK', 'NEGATIVE', '10.0.0.8');
```

Expected:
- `approvalGate.status = NOT_REQUIRED`
- `approvalGate.action = NONE`
- `interactions` contains Survey + EDR

---

## 7. Minimal Validation Checklist

- [x] Verify all scenario IDs return non-empty interactions.
- [x] Verify positive vs negative mode changes risk score and status state.
- [x] Verify pending scenario without decision returns `PENDING`.
- [x] Verify `APPROVE` and `REJECT` produce expected gate/action/state.
- [x] Verify trace and task IDs are stable for same input seed.
- [x] Verify all connectors keep unified response shape.
- [x] Verify `ACUTE_0DAY_CVE_INTAKE` pending/approve/reject branches match expected gate/action/state.

Validation note (2026-02-12): checklist items above were rechecked via local mock server + scripted scenario matrix execution.
