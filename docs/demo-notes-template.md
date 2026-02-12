# Demo Notes Template

## 1. Session Metadata
- Demo date:
- Demo type: (internal / customer / partner)
- Presenter:
- Audience roles:
- Environment: (mock-only / mixed / production-like)
- Demo script version:

---

## 2. Demo Scope Confirmed
- [ ] Acute 0day response flow shown
- [ ] Exploitability assessment flow shown
- [ ] HITL branches shown (pending / approve / reject)
- [ ] Replay/time-cursor concept shown
- [ ] Contract artifacts shown (OpenAPI / Postman / API guide)

---

## 3. Live Run Outcomes

### 3.1 Health and startup
- Server startup result:
- `/healthz` result:

### 3.2 Scenario outcomes
| Scenario | Input | Expected | Actual | Status |
|---|---|---|---|---|
| ACUTE_0DAY_CVE_INTAKE | POSITIVE + intake only | PENDING + OBSERVE |  |  |
| ACUTE_0DAY_PENDING_APPROVAL | POSITIVE + no decision | PENDING + OBSERVE |  |  |
| ACUTE_0DAY_PENDING_APPROVAL | POSITIVE + APPROVE | APPROVED + BLOCK |  |  |
| ACUTE_0DAY_PENDING_APPROVAL | POSITIVE + REJECT | REJECTED + NONE |  |  |
| SYSTEM_VULN_CHECK | NEGATIVE | NOT_REQUIRED + BENIGN |  |  |

---

## 4. Audience Questions & Responses
| # | Question | Response Given | Follow-up Needed |
|---|---|---|---|
| 1 |  |  |  |
| 2 |  |  |  |
| 3 |  |  |  |

---

## 5. Decisions Captured
- First real connector priority: (NDR / EDR / Survey / Other)
- Pilot approval policy: (all manual / risk-tiered)
- First CVE/demo scenario selected:
- UI/UX feedback highlights:

---

## 6. Risks / Gaps Identified
| Area | Observation | Impact | Mitigation Owner |
|---|---|---|---|
| Data contract |  |  |  |
| HITL process |  |  |  |
| Frontend playback |  |  |  |
| Integration |  |  |  |

---

## 7. Action Items
| Priority | Action | Owner | Due Date | Status |
|---|---|---|---|---|
| High |  |  |  |  |
| Medium |  |  |  |  |
| Low |  |  |  |  |

---

## 8. Archive Metadata (Required)
- Archive version:
- Archive date:
- Change summary:
- Source: demo-notes-template
- Recorder:
