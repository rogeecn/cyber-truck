# M4 Release Review & Archive Record (Template)

## 文档信息
- 版本：v1.0
- 日期：2026-02-12
- 阶段：M4 Release Review
- 记录人：

---

## 1. 发布评审基本信息
- 评审时间：
- 评审类型：Internal / Customer-facing / Partner
- 主持人：
- 参与角色：Product / Security / Engineering / Ops / Approver
- 发布目标版本：

---

## 2. 输入材料检查
- [ ] `docs/m4-real-integration-readiness-template.md` 已完成并结论为 GO
- [ ] `docs/m4-acceptance-test-template.md` 已完成并结论 PASS/CONDITIONAL PASS
- [ ] Demo Notes 已补齐并归档
- [ ] 风险清单与缓解责任人明确

输入材料链接：
- Readiness:
- Acceptance:
- Demo Notes:

---

## 3. 发布门禁（Go/No-Go）
- [ ] 真实链路最小可用（1 真实源 + 其余 mock）
- [ ] Unified Contract 一致性无阻塞缺陷
- [ ] HITL/Guardrails 验证通过
- [ ] 回滚策略已演练
- [ ] 关键开放风险可接受并有 owner

---

## 4. 评审结论
- 结论：GO / GO with Conditions / NO-GO
- 条件项（如有）：
- 责任人：
- 截止时间：

---

## 5. 关键决策沉淀
| 决策主题 | 结论 | 依据 | Owner |
|---|---|---|---|
| 自动阻断审批策略 |  |  |  |
| 验证深度边界 |  |  |  |
| 外部测绘网络策略 |  |  |  |
| Demo 剧本 |  |  |  |

---

## 6. 行动项追踪
| Priority | Action | Owner | Due Date | Status |
|---|---|---|---|---|
| High |  |  |  |  |

---

## 7. 归档执行（必须）
- [ ] 归档本次发布评审记录到 `docs/archive/plan/`
- [ ] 更新 `docs/plan.md` 的 Archive Log
- [ ] 保留历史记录（禁止删除旧归档）

建议归档文件名：
- `docs/archive/plan/release-review-<yyyymmdd>-v<version>.md`

---

## 8. Archive Header（复制到归档文件顶部）
```md
# Archive Record
- Version:
- Archive Date:
- Change Summary:
- Source File:
- Owner/Recorder:
```
