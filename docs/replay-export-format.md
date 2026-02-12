# Replay Export Format (JSON + Time Cursor)

## 1. Purpose
Define a portable replay artifact for investigation playback and audit review.

Design goals:
- deterministic timeline reconstruction
- explicit approval decision segments
- frontend-friendly time cursor model
- backward-compatible schema evolution

---

## 2. Top-level Schema

```json
{
  "version": "1.0.0",
  "scenarioId": "ACUTE_0DAY_PENDING_APPROVAL",
  "mode": "POSITIVE",
  "targetAsset": "10.0.0.8",
  "traceId": "trace-xxxx",
  "exportedAt": "2026-01-01T00:20:00.000Z",
  "cursor": {
    "unit": "ms",
    "start": 0,
    "end": 120000,
    "defaultStep": 1000
  },
  "segments": [],
  "events": [],
  "approval": {},
  "summary": "..."
}
```

---

## 3. Cursor Model

```json
"cursor": {
  "unit": "ms",
  "start": 0,
  "end": 120000,
  "defaultStep": 1000,
  "anchors": [
    { "label": "collect-start", "at": 0 },
    { "label": "approval-pending", "at": 60000 },
    { "label": "approval-decision", "at": 90000 },
    { "label": "flow-complete", "at": 120000 }
  ]
}
```

Rules:
- `start` must be 0.
- `end` must equal max event timestamp offset.
- `anchors[].at` must be within `[start, end]`.

---

## 4. Segment Model

```json
{
  "id": "seg-approval-pending",
  "type": "PENDING_WINDOW",
  "range": { "from": 60000, "to": 90000 },
  "state": "PENDING_APPROVAL",
  "label": "Waiting for human approval"
}
```

Supported `type`:
- `COLLECT_WINDOW`
- `CORRELATE_WINDOW`
- `ASSESS_WINDOW`
- `PENDING_WINDOW`
- `MITIGATION_WINDOW`
- `REJECT_WINDOW`
- `COMPLETE_WINDOW`

---

## 5. Event Model

```json
{
  "id": "evt-ngfw-001",
  "at": 42000,
  "phase": "RECOMMEND",
  "state": "PENDING_APPROVAL",
  "source": "NGFW",
  "message": "High-risk action requires human confirmation",
  "visual": {
    "renderType": "ALERT",
    "color": "#FFA500",
    "animation": "PULSE"
  },
  "audio": {
    "cue": "pending-loop",
    "loop": true
  }
}
```

Rules:
- Events sorted ascending by `at`.
- `phase/state` must match backend status enums.
- `source` should map to interaction metadata source.

---

## 6. Approval Block

```json
"approval": {
  "required": true,
  "status": "REJECTED",
  "action": "NONE",
  "reason": "Approver rejected automatic blocking",
  "approver": "human-analyst",
  "decidedAt": "2026-01-01T00:10:00.000Z",
  "decisionAtCursor": 90000
}
```

Rules:
- if `status=PENDING`, `decisionAtCursor` may be omitted.
- if `status=APPROVED|REJECTED`, `decisionAtCursor` must exist.

---

## 7. Example Payloads

### 7.1 Pending replay
- segment includes `PENDING_WINDOW`
- approval status `PENDING`
- timeline has no mitigation/reject close segment

### 7.2 Approved replay
- pending segment followed by `MITIGATION_WINDOW`
- approval status `APPROVED`
- terminal state should be `MITIGATED`

### 7.3 Rejected replay
- pending segment followed by `REJECT_WINDOW`
- approval status `REJECTED`
- terminal state should be `REJECTED`

---

## 8. Compatibility
- Use semantic version in `version`.
- New optional fields must not break existing readers.
- Unknown segment/event fields should be ignored by parser.

---

## 9. Validation Checklist
- [ ] Cursor range valid and monotonic
- [ ] Segment ranges non-overlapping and ordered
- [ ] Event timestamps within cursor range
- [ ] Approval status and decision cursor consistency
- [ ] Final event state aligns with approval result
