# Plan Archive Guide

## 1. Purpose
This directory stores immutable snapshots of completed or milestone-locked planning artifacts.

Rules:
- Never delete historical archived plans.
- Every archive entry must include metadata.
- Archive files are append-only records for traceability.

---

## 2. What to Archive
Archive when one of these conditions is met:
1. A milestone in `docs/plan.md` is completed.
2. A demo/review cycle closes with decisions.
3. Significant scope boundary changes are approved.

---

## 3. Naming Convention
Use:
- `plan-v<version>-<yyyymmdd>.md`

Examples:
- `plan-v1.0-20260212.md`
- `plan-v1.1-20260220.md`

If archiving demo notes:
- `demo-notes-<yyyymmdd>-<session>.md`

---

## 4. Required Archive Header
Each archived file must start with:

```md
# Archive Record
- Version:
- Archive Date:
- Change Summary:
- Source File:
- Owner/Recorder:
```

---

## 5. First Archive Procedure
1. Copy current `docs/plan.md` to `docs/archive/plan/plan-v1.0-YYYYMMDD.md`.
2. Add required archive header at top.
3. Append one line into `docs/plan.md` -> `Archive Log` section:
   - version/date/summary/owner
4. Do not remove or rewrite older archive records.

---

## 6. Integrity Checklist
- [ ] Filename follows naming convention
- [ ] Required header is present
- [ ] Source file path is recorded
- [ ] Archive log in `docs/plan.md` updated
- [ ] Previous archives untouched

---

## 7. Ownership
- Primary owner: project maintainer
- Contributor responsibility: whenever milestone closes, prepare archive PR
