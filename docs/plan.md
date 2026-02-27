# QAX-AICC MVP Product Plan

## 文档信息
- 版本：v1.0
- 日期：2026-02-12
- 来源：`docs/mind.md` 聊天整理
- 责任人：User + AI（Sisyphus）
- 状态：Active

---

## 0. 目标与范围

### 0.1 MVP 核心目标
- 构建基于 **Google Genkit** 的多 Agent 威胁检测、预测与研判中心。
- 聚焦两条主线：
  - 急性高危在野 0day 快速阻断
  - 当前系统漏洞可利用性研判
- 提供“客户爽感”体验：**2.1D 科技拓扑 + 声画协同 + 实时处理细节反馈**。

### 0.2 非目标（MVP 暂不承诺）
- 跨租户复杂编排默认能力。
- 深度自动化攻击模拟（越过无害化验证边界）。
- 纯 3D 城市/机房重建型可视化。

### 0.3 产品设计基线（详细）

#### 0.3.1 角色与使用场景
- **安全分析师（主操作者）**：输入 0day 情报，审阅 AI 研判过程，执行最终确认。
- **应急响应负责人（审批者）**：对高风险阻断动作进行审批与追责留痕。
- **值班经理（观察者）**：查看实时态势、告警优先级与处置进度。

#### 0.3.2 MVP Agent 详细设计（单一职责）
| Agent | 单一职责 | 关键输入 | 关键输出 | 主要数据源 |
|---|---|---|---|---|
| Intel-Decomposer | 将 0day/PoC 非结构化内容转为机器可执行特征 | CVE/PoC/漏洞通告 | 攻击指纹、利用条件、检测特征 | CTI、内部知识库 |
| Mapping-Oracle | 从测绘+资产视角定位潜在受影响资产 | 指纹、端口、版本条件 | 受影响资产候选清单、暴露面评级 | 类 Shodan、CMDB |
| Field-Investigator | 按需动态取证并执行无害化验证 | 资产候选、验证策略 | 证据链、可利用性结论三态 | NDR、EDR |
| Shield-Architect | 生成阻断建议并评估业务影响 | 可利用性结论、证据链 | 阻断策略建议、BIA 结果、审批建议 | NGFW/WAF/EDR 策略中心 |

#### 0.3.3 核心流程（Mermaid）
```mermaid
graph TD
    A[输入: CVE/PoC] --> B[Intel-Decomposer]
    B -->|攻击指纹/利用条件| C[Mapping-Oracle]
    C -->|受影响资产候选| D[Field-Investigator]
    D -->|证据链 + 可利用性三态| E[Shield-Architect]
    E -->|阻断建议 + 业务影响| F{人工确认}
    F -->|通过| G[策略下发与联动]
    F -->|驳回| H[返回研判与复核]
```

#### 0.3.4 实时反馈与爽感映射
- `thought`：显示 Agent 当前推理步骤（用于可解释性）。
- `action`：显示当前 Tool 调用动作与目标对象（用于可追踪性）。
- `progress`：显示阶段完成度（用于节奏感与确定性）。
- `evidence`：实时更新证据摘要卡片（用于决策信心）。
- `visual_hint`：驱动 2.1D 节点脉冲、光束流、下钻动画。
- `audio_hint`：驱动扫描音、告警音、阻断生效音（默认开启，可静音）。

### 0.4 关键设计原则（来自外部基线）
- **先确定性后自治**：优先工作流编排，必要时再放开自主代理回路。
- **Schema First**：所有 Flow/Tool 输入输出均需结构化约束，降低跨 Agent 语义漂移。
- **高风险动作中断确认**：策略下发前必须进入 HITL 中断/审批。
- **最小权限与上下文隔离**：鉴权上下文走 side-channel，不写进模型可见提示词。
- **可解释与可复盘优先**：每次研判必须沉淀 thought/action/evidence/trace。

### 0.5 范围冻结与评审记录
- 评审日期：2026-02-12
- 参与角色：User（需求方）+ AI（Sisyphus，执行记录）
- 冻结结论：
  - MVP 不纳入跨租户复杂编排
  - MVP 不纳入深度自动化攻击模拟（仅允许无害化验证）
  - MVP 可视化限定为 2.1D 拓扑，不走重 3D
- 复审触发条件：
  - M4 前出现明确商业机会且不影响两条核心场景
  - 真实数据源联调后发现范围冻结阻塞关键演示目标

---

## 1. 需求清单（Task Checklist）

> 规则：
> - 未完成：`- [ ]`
> - 已完成：`- [x]`
> - 必须实时勾选，不允许批量补记。

### 1.1 产品定义与边界冻结
- [x] 明确技术框架为 Google Genkit（Flow/Tool/Prompt）。
- [x] 明确 MVP 核心场景为“0day 快速阻断 + 可利用性研判”。
- [x] 明确交互风格为 2.1D 科技拓扑。
- [x] 明确声音开关默认开启。
- [x] 冻结 MVP 不做项（跨租户复杂编排、深度攻击模拟等）并形成评审记录。

### 1.2 Agent 规划（单一职责，重点）
- [x] 确认 Agent 需遵循单一职责原则。
- [x] 固化 MVP 专家簇 Agent 清单（含 owner 与接口）：
  - [x] Intel-Decomposer（情报解构）
  - [x] Mapping-Oracle（测绘与资产暴露面，接类 Shodan 数据源）
  - [x] Field-Investigator（流量/端点取证与无害化验证）
  - [x] Shield-Architect（阻断策略生成与业务影响评估）
- [x] 为每个 Agent 定义输入、输出、失败码、重试策略。
- [x] 为每个 Agent 定义“可审计日志字段”和 trace_id 规则。

### 1.3 Tool/MCP 统一抽象层
- [x] 明确底层产品必须通过统一抽象接口接入。
- [x] 明确统一响应语义：metadata/evidence/risk/trace/visual_hint。
- [x] 产出 Tool/MCP 统一契约文档（字段类型、必填项、版本策略）。
- [x] 完成至少 3 类适配器（NDR/EDR/NGFW 或测绘）接口草案。
- [x] 定义供应商字段映射表（Vendor -> Unified Contract）。

### 1.4 一致性 Mock 与 Scenario 机制
- [x] 明确开发/演示环境必须具备一致性假数据。
- [x] 设计 Scenario 数据模型（例如 `0day_exploit_success`）。
- [x] 建立跨源一致性校验规则（时间线/资产/行为证据一致）。
- [x] 完成首批 3 个 Scenario：
  - [x] 0day 可利用且已阻断
  - [x] 0day 可利用待人工确认
  - [x] 扫描告警但不可利用（降噪）

### 1.5 核心业务流（0day）
- [x] 定义主流程：情报输入 -> 特征提取 -> 资产定位 -> 可利用性验证 -> 阻断建议 -> 人工确认。
- [x] 定义“动态取数策略”（触发式检索、按需升级取证深度）。
- [x] 定义“可利用性判定三态”：可利用 / 不可利用 / 不确定。
- [x] 定义输出结论模板（证据摘要 + 风险评分 + 建议动作）。

### 1.6 安全护栏（Guardrails）
- [x] 高风险动作默认 Human-in-the-Loop。
- [x] 0day 验证默认无害化探测，禁止破坏性 payload。
- [x] 核心资产策略默认升级人工审批。
- [x] 定义策略下发前“业务影响评估(BIA)”算法与阈值。
- [x] 定义“影子模式”与“熔断策略”触发条件。

### 1.7 实时反馈与可解释性
- [x] 明确必须支持实时状态流（thought/action/progress/evidence）。
- [x] 定义实时流协议（SSE）与事件 schema。
- [x] 将 SSE 优化为渐进式输出（先流转 thought/action/progress/evidence，再异步补全 complete），避免首包长时间等待。
- [x] 在 `/api/mock/scenario/stream` 打通模型真流式输出（Genkit `generateStream`），将 AI 分析增量文本实时透传到前端。
- [x] 定义前端事件渲染映射（后端事件 -> 动效/声效/提示）。
- [x] 定义研判路径可视化与回放能力（含触发源追踪）。
  - [x] 定义审批三态（pending/approved/rejected）回放节点语义
  - [x] 定义回放时间轴规则（暂停段/闭环段/拒绝段）
  - [x] 定义回放导出格式（JSON + 时间游标）
- [x] 引入“告警 -> 调查”一键下钻机制（参考 Elastic Investigation Guide/Timeline）。
- [x] 引入 ATT&CK 映射层（技术覆盖热力/优先级着色），用于研判解释与能力缺口沟通。

### 1.8 Cyber 体验（客户爽感）
- [x] 明确 2.1D 拓扑为主，不走重 3D。
- [x] 明确声效默认开启。
- [x] 完成声效资产清单（启动、扫描、告警、阻断成功）。
- [x] 完成动效清单（光束数据流、节点脉冲、下钻过渡）。
- [x] 增加“降噪与防疲劳”策略（静音、降频、夜间模式）。
- [x] 定义认知负荷红线（首屏信息块数量、颜色语义、动画频率上限）。
- [x] 定义声效治理策略（默认开、紧急静音、值班夜间策略、耳机模式）。
- [x] 前端布局调整为上中下主链路（TOPO -> Execution Status -> Scenario Control）。
- [x] 设置面板收敛为图标触发弹层，减少首屏噪声。
- [x] 执行状态视觉反馈增强（进度条、状态色调、企业评估高亮）。
- [x] 演示叙事从单资产默认值调整为企业运维场景导向。

### 1.9 集成与交付
- [x] 确认首个 Demo 漏洞剧本（具体 CVE 或变种）。
- [ ] 打通最小真实链路（至少 1 个真实数据源 + 其余 mock）。
- [x] 打通最小 mock-only 链路（HTTP handler + 统一契约 + Postman + OpenAPI）。
- [x] 提供 mock server 一键启动入口与 3 分钟 quickstart。
- [x] 输出 MVP 验收用例（Happy path + Failure path）。
- [x] 提供 Postman 集合覆盖核心场景与审批分支。
- [x] 提供 15 分钟演示脚本与演示前检查清单。
- [x] 提供演示记录模板（决策/问题/行动项沉淀）。
- [x] 提供 M4 真实源联调步骤演示文档（runbook 已补充模型分析降级说明）。
- [x] 补齐子 Agent AI 分析链路（triage/evidence-collector/risk-action）并输出独立请求日志。
- [ ] 组织一次端到端演示评审并留档。

验证证据（2026-02-12，本地）：
- `GET /healthz` 返回 `200` + `{"status":"ok"}`。
- `/api/mock/scenario/payload` 与 `/api/mock/cve/intake` 场景矩阵（10 组）脚本校验通过。
- `/api/mock/scenario/stream` SSE 事件（thought/action/progress/evidence/complete）成功输出。
- `frontend` 构建通过（`npm run build`）。
- 本轮增强验证（2026-02-12）：
  - `frontend` 再次构建通过（布局重构 + 设置弹层 + 状态增强后）。
  - `backend` 烟雾测试通过（端口 `3100`）：`/healthz`、`/api/mock/scenario/payload`、`/api/mock/scenario/stream`。
  - `ScenarioResult.analysis` 与 SSE `complete.data.analysis` 已验证存在。
  - backend 依赖已补齐：`genkit@1.28.0` + `@genkit-ai/google-genai@1.28.0`（`backend/package.json`）。
  - one-command 启动已可用：
    - full dev（backend+frontend，根 `.env` 自动加载，前端端口固定）：`npm run dev` / `npm run dev:ai`
    - backend only：`npm --prefix backend run start` / `npm --prefix backend run start:ai`
  - `AI_ANALYSIS_ENABLED=1` 模式下，已验证模型不可用时回退：`analysis.fallback=true` + `analysis.errorCode=AI_ANALYSIS_UNAVAILABLE`。
- 本轮交互优化验证（2026-02-26）：
  - `/api/mock/scenario/stream` 已调整为渐进式输出：前置事件实时推送，分析阶段持续 `progress` 心跳，最终单独发送 `complete`。
  - AI 分析已支持真流式转发：模型增量文本通过 SSE `action(streamChannel=analysis)` 实时到达前端并更新状态摘要。

### 1.10 MVP Agent 执行定义（owner / 接口 / 失败码 / 重试 / 审计）

> 说明：本节为 MVP 文档化 owner/接口/策略定义，用于统一执行口径；owner 为角色 owner（非具体个人）。

#### 1.10.1 专家簇 Agent owner 与接口
| Agent | Owner（角色） | 输入 | 输出 | 当前落点（实现/契约） |
|---|---|---|---|---|
| Intel-Decomposer | Threat Intel Owner | `cveId`, `pocSummary`, `targetAsset`, `decision?` | 结构化情报输入 + Scenario 触发参数 | `POST /api/mock/cve/intake`（`backend/src/server.ts`） |
| Mapping-Oracle | Exposure Mapping Owner | 攻击特征、资产目标 | 暴露面与漏洞证据（统一契约） | `SURVEY` 适配器（`backend/src/mocks/survey.ts`） |
| Field-Investigator | Detection Engineering Owner | 资产目标、取证参数 | NDR/EDR 证据与链路关联 | `NDR/EDR` 适配器（`backend/src/mocks/ndr.ts`, `backend/src/mocks/edr.ts`） |
| Shield-Architect | Response Strategy Owner | 可利用性结论、风险与审批状态 | 阻断建议、审批动作、闭环摘要 | `MockBuilder.getApprovalGate` + `summary`（`backend/src/builder/mock-builder.ts`） |

#### 1.10.2 失败码与重试策略（MVP）
- API 失败码（当前已实现）：
  - `INVALID_REQUEST`
  - `INVALID_SCENARIO_ID`
  - `INVALID_MODE`
  - `INVALID_TARGET_ASSET`
  - `INVALID_DECISION`
  - `INVALID_CVE_ID`
  - `INVALID_POC_SUMMARY`
  - `INVALID_JSON`
  - `EMPTY_BODY`
  - `PAYLOAD_TOO_LARGE`
  - `NOT_FOUND`
  - `INTERNAL_ERROR`
- 重试策略：
  - 参数校验错误：**不重试**。
  - 上游工具调用错误（真实源接入时）：最多 2 次重试，指数退避（200ms / 600ms）+ 抖动。
  - 审批拒绝/人工中止：业务语义终止，**不重试**。

#### 1.10.3 审计字段与 trace_id 规则
- 统一审计字段（当前契约 + 执行约束）：
  - `metadata.source`, `metadata.timestamp`, `metadata.queryContext.taskId`, `metadata.queryContext.requesterAgentId`, `metadata.queryContext.params`
  - `trace.traceId`, `trace.spanId`, `trace.parentSpanId`, `trace.callChain`
  - `status.phase`, `status.state`, `status.message`, `status.updatedAt`
  - `approvalGate.status`, `approvalGate.action`, `approvalGate.reason`, `approvalGate.approver?`, `approvalGate.decidedAt?`
- trace 规则：
  - `traceId`：以 `scenarioId:mode:targetAsset` 为种子生成稳定 ID（同输入稳定复现）。
  - `spanId`：以 `traceSeed:source` 生成源级 span，满足跨源关联可追溯。

### 1.11 Vendor -> Unified Contract 字段映射（MVP）

> 说明：当前映射基于 mock 适配器字段样例，真实厂商接入时需按同语义字段扩展并保持后向兼容。
| Vendor/Source | Vendor 典型字段 | Unified 字段映射 |
|---|---|---|
| NDR | `src_ip`, `dst_ip`, `ja3_hash`, `bytes_out` | `evidence.content.normalizedData.*` + `risk.*` + `visual_hint.*` |
| EDR | `process_name`, `command_line`, `hash` | `evidence.content.normalizedData.*` + `risk.*` + `status.*` |
| NGFW | `rule_name`, `threat_id`, `action` | `evidence.content.normalizedData.*` + `risk.*` + `approvalGate.action`（编排层） |
| Survey/Mapping | `cve_id`, `cvss_score`, `exploit_available` | `evidence.content.normalizedData.*` + 可利用性判定输入 |

统一要求：
- 所有来源必须输出：`metadata/evidence/risk/trace/visual_hint/status`。
- 上层 Flow 禁止依赖厂商私有字段名，统一读取契约字段。

### 1.12 0day 主流程定义（动态取数 / 三态 / 输出模板）

> 说明：以下为流程与输出模板定义，当前用于统一接口与演示，不代表真实生产取数编排已联通外部源。

#### 1.12.1 主流程
1. 情报输入（CVE/PoC）
2. 特征提取（Intel-Decomposer）
3. 资产定位与暴露面分析（Mapping-Oracle）
4. 动态取证与验证（Field-Investigator）
5. 阻断建议与业务影响评估（Shield-Architect）
6. 人工确认（HITL）

#### 1.12.2 动态取数策略
- L1（默认）：先拉取 Survey + NDR 基线证据。
- L2（升级）：若 `risk.score >= 60` 或命中高危特征，则追加 EDR/NGFW 深度证据。
- L3（高危）：若 `risk.score >= 85`，进入 HITL-first（`approvalGate.status=PENDING`, `action=OBSERVE`）。
- 全部取数动作必须落审计字段并带 `taskId/traceId`。

#### 1.12.3 可利用性判定三态
- **可利用（Exploitable）**：高危证据闭环（例如漏洞可利用信号 + 主机/流量异常相关）
- **不可利用（Not exploitable）**：负样本链路，证据指向低危或不可达
- **不确定（Uncertain）**：证据冲突或审批未决（例如 `PENDING_APPROVAL`）

#### 1.12.4 输出结论模板
```json
{
  "exploitability": "EXPLOITABLE | NOT_EXPLOITABLE | UNCERTAIN",
  "evidenceSummary": {
    "sources": ["SURVEY", "NDR", "EDR", "NGFW"],
    "keyFindings": ["..."],
    "traceId": "trace-..."
  },
  "risk": {
    "level": "CRITICAL|HIGH|MEDIUM|LOW|INFO|CLEAN",
    "score": 0,
    "confidence": 0
  },
  "recommendedAction": "BLOCK | OBSERVE | NONE",
  "approvalGate": {
    "status": "NOT_REQUIRED|PENDING|APPROVED|REJECTED",
    "reason": "..."
  }
}
```

### 1.13 Guardrails 执行策略（BIA / 影子模式 / 熔断）

> 说明：以下为 MVP 阶段的策略定义与阈值草案，用于 mock 与评审，不等同于已在真实生产策略系统中启用。

#### 1.13.1 BIA 评分与阈值（0-100）
- 维度：
  - 资产关键性（35%）
  - 可用性影响（25%）
  - 业务与合规影响（20%）
  - 回滚难度与影响面（20%）
- 阈值策略：
  - `>= 80`：必须人工审批，默认影子模式。
  - `60-79`：允许建议阻断，需值班负责人确认。
  - `< 60`：仅在预授权场景可自动执行可回滚动作。

#### 1.13.2 影子模式触发 / 退出
- 触发：新规则、新数据源、关键资产、证据置信度不足。
- 退出：连续观察窗口内误报率、业务告警回滚率均低于阈值，且业务 owner 签字。

#### 1.13.3 熔断触发
- 自动阻断命中量在短窗口异常飙升。
- 业务可用性指标（如 5xx、核心交易失败）超过阈值。
- 短时间内人工回滚/解除阻断比例异常。
- 触发后动作：切回影子模式 + 通知 on-call + 保留审计快照。

### 1.14 首个 Demo 剧本确认（CVE）
> 说明：该选型用于 MVP 演示脚本与 mock intake，不构成真实漏洞处置执行记录。

- 选型：`CVE-2021-44228 (Log4j)`。
- 选型理由：
  - 高危在野、认知统一、演示叙事明确。
  - 可使用无害化探测与规则验证，不需要破坏性 payload。
- 参考链路：
  - NVD: https://nvd.nist.gov/vuln/detail/CVE-2021-44228
  - CISA 指南: https://www.cisa.gov/news-events/news/apache-log4j-vulnerability-guidance

---

## 2. 里程碑（Milestones）

### M1 - 架构与契约冻结（Week 1）
- [x] 技术路线与范围确认
- [x] Agent 清单与责任边界冻结
- [x] Unified Contract v1 发布

### M2 - 核心流程可运行（Week 2-3）
- [x] 0day 主流程跑通（基于 mock）
- [x] 实时状态流接入前端
- [x] Guardrails 最小可用

### M3 - 体验与可信度提升（Week 4）
- [x] 2.1D 动效 + 声画协同联动
- [x] 可解释性面板（thought/action/evidence）
- [x] 误报降噪策略落地

### M4 - 预发布评审（Week 5）
- [ ] 最小真实数据源联调
- [ ] 验收测试通过
- [ ] 发布评审与归档

M4 前置模板（已就绪，待执行填报）：
- `docs/m4-real-integration-readiness-template.md`
- `docs/m4-acceptance-test-template.md`
- `docs/m4-release-review-archive-template.md`
- `docs/m4-real-source-demo-runbook.md`（步骤演示文档）

---

## 3. 验收标准（Definition of Done）
- [x] 输入指定 0day（CVE/PoC）后，能完整输出可利用性结论与阻断建议。
- [x] 统一 Tool/MCP 返回结构在所有接入源上保持一致。
- [x] 同一 Scenario 的多源数据逻辑一致并可校验。
- [x] 高风险动作必须经过人工确认才能生效。
- [x] 前端可实时展示 thought/action/progress/evidence。
- [x] 2.1D 拓扑与默认声效可用，且支持用户侧控制开关。

---

## 4. 待确认事项（Open Decisions）
- [x] 自动阻断审批策略：全量人工确认还是分级自动化。（见 `docs/decisions/blocking-approval-policy.md`）
- [x] 0day 验证深度边界：探测级 vs 深度利用级。（见 `docs/decisions/validation-depth-boundary.md`）
- [x] 外部测绘接入网络策略：统一中继网关 vs 直连。（见 `docs/decisions/external-mapping-network-strategy.md`）
- [x] 首个演示剧本：Log4j 变种或其他高危在野漏洞。
- [x] 实时流协议首选：SSE（默认）还是 WebSocket（需要双向控制时）。
- [ ] UI 待办：将“钻取分析”改为 overlay 浮层（覆盖 TOPO 右下角）以进一步压缩右侧空间（范围：`frontend/src/App.tsx`、`frontend/src/components/TopologyPanel.tsx`、`frontend/src/App.css`）。

---

## 5. 风险与缓解
- [x] 误封风险：通过影子模式 + BIA 阈值 + 人工确认缓解。
- [x] 数据一致性风险：通过 scenario 约束与自动校验缓解。
- [x] 过度动效影响认知：提供降噪模式与分级动效。
- [x] 多源延迟导致体验卡顿：事件缓存与分层刷新策略。

---

## 6. 外部基线参考（用于方案校准）
- [x] 输出《自动阻断审批策略决策记录》：`docs/decisions/blocking-approval-policy.md`
- [x] 输出《0day 验证深度边界决策记录》：`docs/decisions/validation-depth-boundary.md`
- [x] 输出《外部测绘接入网络策略决策记录》：`docs/decisions/external-mapping-network-strategy.md`
- [x] 输出《M4 真实联调准备模板》：`docs/m4-real-integration-readiness-template.md`
- [x] 输出《M4 验收测试模板》：`docs/m4-acceptance-test-template.md`
- [x] 输出《M4 发布评审归档模板》：`docs/m4-release-review-archive-template.md`
- [x] 输出《M4 真实源联调步骤演示文档》：`docs/m4-real-source-demo-runbook.md`
- [x] Google Genkit Multi-Agent 文档（官方）：https://firebase.google.com/docs/genkit/multi-agent
- [x] Google Genkit Flows 文档（官方）：https://genkit.dev/docs/flows/
- [x] Google Genkit Agentic Patterns（官方）：https://genkit.dev/docs/agentic-patterns/
- [x] Google Genkit Tool Calling（官方）：https://genkit.dev/docs/tool-calling/
- [x] Google Genkit Interrupts（官方）：https://genkit.dev/docs/interrupts/
- [x] Google Genkit Context（官方）：https://genkit.dev/docs/context/
- [x] Google Genkit Authorization（官方）：https://genkit.dev/docs/deployment/authorization/
- [x] NIST SP 800-61r3 事件响应建议（官方）：https://csrc.nist.gov/pubs/sp/800/61/r3/final
- [x] NIST SP 800-61r3 PDF（官方）：https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-61r3.pdf
- [x] NIST SP 800-34r1（BIA/MTD/RTO/RPO 官方）：https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-34r1.pdf
- [x] FIPS 199（影响分级官方）：https://csrc.nist.gov/files/pubs/fips/199/final/docs/fips-pub-199-final.pdf
- [x] CISA SIEM/SOAR 实施指南（官方）：https://www.cisa.gov/resources-tools/resources/guidance-siem-and-soar-implementation
- [x] CISA KEV Catalog（官方）：https://www.cisa.gov/known-exploited-vulnerabilities-catalog
- [x] CISA BOD 22-01（官方）：https://www.cisa.gov/news-events/directives/bod-22-01-reducing-significant-risk-known-exploited-vulnerabilities
- [x] CISA Log4j 指南（官方）：https://www.cisa.gov/news-events/news/apache-log4j-vulnerability-guidance
- [x] OWASP Agentic Applications Top 10（官方项目）：https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/
- [x] OWASP LLM Top 10（官方项目）：https://genai.owasp.org/llm-top-10/
- [x] SAIF Focus on Agents（官方）：https://saif.google/focus-on-agents
- [x] Elastic Security Timeline（产品文档）：https://www.elastic.co/docs/solutions/security/investigate/timeline
- [x] SSE vs WebSocket 对比（工程实践参考）：https://ably.com/blog/websockets-vs-sse
- [x] W3C Trace Context（官方）：https://www.w3.org/TR/trace-context/
- [x] OpenTelemetry Trace Semantic Conventions（官方）：https://opentelemetry.io/docs/specs/semconv/general/trace/
- [x] OWASP Logging Cheat Sheet（官方）：https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
- [x] OWASP AI Agent Security Cheat Sheet（官方）：https://cheatsheetseries.owasp.org/cheatsheets/AI_Agent_Security_Cheat_Sheet.html
- [x] Azure WAF Detection/Prevention（官方）：https://learn.microsoft.com/en-us/azure/web-application-firewall/ag/ag-overview
- [x] AWS WAF Rule Action（官方）：https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-action.html
- [x] Azure Circuit Breaker Pattern（官方）：https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker
- [x] NVD CVE-2021-44228（官方）：https://nvd.nist.gov/vuln/detail/CVE-2021-44228
- [x] 输出《实时流协议选型记录》（SSE/WebSocket）并归档到 docs/decisions/。
- [x] 输出《SOC 可视化认知负荷设计原则》内部版（基于外部资料二次提炼）。

---

## 7. Archive（完成后归档，禁止删除历史）

> 规则：计划完成后将当前文档转入归档区，不删除历史版本。

- 归档路径建议：`docs/archive/plan/`
- 归档规范：`docs/archive/plan/README.md`
- 归档记录模板：
  - 版本：
  - 归档日期：
  - 变更摘要：
  - 责任人（或来源）：

### Archive Log
- [x] v1.0 | 2026-02-12 | 初始 MVP 规划基线归档（mock-only 链路与演示资产齐备） | User + AI（Sisyphus）
