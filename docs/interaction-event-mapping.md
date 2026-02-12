# Interaction Event Mapping (Approval Gate)

## Goal
Define frontend event mapping for approval states in mock scenarios, including motion and audio behavior for:
- pending
- approved
- rejected

## Event Contract (from backend)
Frontend consumes:
- `interactions[].status.phase`
- `interactions[].status.state`
- `interactions[].status.message`
- `interactions[].visual_hint`
- `approvalGate`

## Mapping Table

| approvalGate.status | UI Badge | Node Effect | Timeline Effect | Audio | Operator CTA |
|---|---|---|---|---|---|
| `PENDING` | Pending Approval | Amber pulse (`#FFA500`) | Add hold marker | Soft warning loop (low volume) | Approve / Reject |
| `APPROVED` | Approved | Red lock pulse (`#FF0000`) then settle | Append `MITIGATED` event | Short confirmation tone | Show “Execute Block” result |
| `REJECTED` | Rejected | Blue idle (`#4682B4`) with one flash | Append `REJECTED` event | Neutral reject chirp | Show “Continue Observe” |
| `NOT_REQUIRED` | Not Required | Green steady (`#00FF7F`) | Append benign close event | No alert tone | Close workflow |

## Rendering Rules
1. `PENDING` keeps action disabled except approval controls.
2. `REJECTED` must not show blocking animation.
3. `APPROVED` can show block result animation and mitigation state.
4. If `status.state = PENDING_APPROVAL`, timeline always shows a pause segment.
5. If `status.state = REJECTED`, timeline color must switch to neutral blue, not red.

## Accessibility / Fatigue Controls
- Alert sounds must be user-mutable.
- Repeated pending loops auto-dampen volume after 30 seconds.
- Rejected/approved tones are single-shot, no loops.

## QA Checklist
- [ ] Pending state appears for `ACUTE_0DAY_PENDING_APPROVAL` without decision
- [ ] Approved state appears for same scenario with decision=`APPROVE`
- [ ] Rejected state appears for same scenario with decision=`REJECT`
- [ ] No blocking action rendered when rejected
- [ ] Audio behavior follows table rules
