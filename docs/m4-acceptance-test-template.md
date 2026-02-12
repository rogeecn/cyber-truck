# M4 Acceptance Test Report (Template)

## 文档信息
- 版本：v1.0
- 日期：2026-02-12
- 阶段：M4 Validation
- 记录人：

---

## 1. 测试范围
- 目标：验证“1 真实源 + 其余 mock”链路在契约一致性、审批护栏、体验输出上的可发布性。
- 环境：
- 真实数据源：
- mock 源：

---

## 2. 测试矩阵

| Case ID | 场景 | 输入 | 预期结果 | 实际结果 | 状态 | 证据链接 |
|---|---|---|---|---|---|---|
| ACC-01 | Health | GET /healthz | 200 + status=ok |  |  |  |
| ACC-02 | Payload POSITIVE | ACUTE_0DAY_BLOCK | APPROVED + BLOCK |  |  |  |
| ACC-03 | Payload NEGATIVE | ACUTE_0DAY_BLOCK | NOT_REQUIRED + BENIGN |  |  |  |
| ACC-04 | Pending | ACUTE_0DAY_PENDING_APPROVAL | PENDING + OBSERVE |  |  |  |
| ACC-05 | Approve | decision=APPROVE | APPROVED + BLOCK |  |  |  |
| ACC-06 | Reject | decision=REJECT | REJECTED + NONE |  |  |  |
| ACC-07 | CVE intake pending | /api/mock/cve/intake | PENDING + OBSERVE |  |  |  |
| ACC-08 | Stream SSE | /api/mock/scenario/stream | thought/action/progress/evidence/complete |  |  |  |
| ACC-09 | Invalid input | bad scenarioId/mode | 4xx + error code/message |  |  |  |
| ACC-10 | Oversized payload | >1MB body | 413 PAYLOAD_TOO_LARGE |  |  |  |

---

## 3. 统一契约一致性检查
- [ ] 所有 interaction 均含 `metadata/evidence/risk/trace/visual_hint/status`
- [ ] 不同来源字段语义一致（不依赖 vendor 私有字段）
- [ ] trace/task 关联可追溯

证据：
- 示例响应（脱敏）链接：

---

## 4. Guardrails 验证
- [ ] 高风险动作需人工确认（pending 状态下不自动 block）
- [ ] REJECT 分支不触发阻断动作
- [ ] 影子模式策略口径可复述并在流程中可见
- [ ] 熔断触发条件具备值班接管路径

证据：
- 审批流程记录：
- 异常演练记录：

---

## 5. 前端体验验收
- [ ] 实时 thought/action/progress/evidence 可见
- [ ] 2.1D 拓扑状态与后端事件一致
- [ ] 声效开关、紧急静音、夜班策略可用
- [ ] 降噪与认知负荷策略（timeline/evidence 限量）生效

证据：
- 录屏链接：
- 截图链接：

---

## 6. 缺陷与风险
| ID | 类型 | 描述 | 严重度 | 责任人 | 修复计划 | 状态 |
|---|---|---|---|---|---|---|
| DEF-01 |  |  |  |  |  |  |

---

## 7. 结论
- 结论：PASS / CONDITIONAL PASS / FAIL
- 阻塞项：
- 放行建议：

---

## 8. 归档元数据
- Archive version:
- Archive date:
- Change summary:
- Source: m4-acceptance-test-template
- Recorder:
