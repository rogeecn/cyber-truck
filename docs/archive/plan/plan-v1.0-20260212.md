# Archive Record
- Version: v1.0
- Archive Date: 2026-02-12
- Change Summary: Initial MVP planning baseline archived with completed mock-only delivery chain (unified contract, mock builder, approval branches, OpenAPI, Postman, E2E, replay format, demo docs).
- Source File: docs/plan.md
- Owner/Recorder: User + AI (Sisyphus)

---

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
- [ ] 冻结 MVP 不做项（跨租户复杂编排、深度攻击模拟等）并形成评审记录。

### 1.2 Agent 规划（单一职责，重点）
- [x] 确认 Agent 需遵循单一职责原则。
- [ ] 固化 MVP 专家簇 Agent 清单（含 owner 与接口）：
  - [ ] Intel-Decomposer（情报解构）
  - [ ] Mapping-Oracle（测绘与资产暴露面，接类 Shodan 数据源）
  - [ ] Field-Investigator（流量/端点取证与无害化验证）
  - [ ] Shield-Architect（阻断策略生成与业务影响评估）
- [ ] 为每个 Agent 定义输入、输出、失败码、重试策略。
- [ ] 为每个 Agent 定义“可审计日志字段”和 trace_id 规则。

### 1.3 Tool/MCP 统一抽象层
- [x] 明确底层产品必须通过统一抽象接口接入。
- [x] 明确统一响应语义：metadata/evidence/risk/trace/visual_hint。
- [x] 产出 Tool/MCP 统一契约文档（字段类型、必填项、版本策略）。
- [x] 完成至少 3 类适配器（NDR/EDR/NGFW 或测绘）接口草案。
- [ ] 定义供应商字段映射表（Vendor -> Unified Contract）。

### 1.4 一致性 Mock 与 Scenario 机制
- [x] 明确开发/演示环境必须具备一致性假数据。
- [x] 设计 Scenario 数据模型（例如 `0day_exploit_success`）。
- [x] 建立跨源一致性校验规则（时间线/资产/行为证据一致）。
- [ ] 完成首批 3 个 Scenario：
- [x] 0day 可利用且已阻断
- [x] 0day 可利用待人工确认
- [x] 扫描告警但不可利用（降噪）

### 1.5 核心业务流（0day）
- [ ] 定义主流程：情报输入 -> 特征提取 -> 资产定位 -> 可利用性验证 -> 阻断建议 -> 人工确认。
- [ ] 定义“动态取数策略”（触发式检索、按需升级取证深度）。
- [ ] 定义“可利用性判定三态”：可利用 / 不可利用 / 不确定。
- [ ] 定义输出结论模板（证据摘要 + 风险评分 + 建议动作）。

### 1.6 安全护栏（Guardrails）
- [x] 高风险动作默认 Human-in-the-Loop。
- [x] 0day 验证默认无害化探测，禁止破坏性 payload。
- [x] 核心资产策略默认升级人工审批。
- [ ] 定义策略下发前“业务影响评估(BIA)”算法与阈值。
- [ ] 定义“影子模式”与“熔断策略”触发条件。

### 1.7 实时反馈与可解释性
- [x] 明确必须支持实时状态流（thought/action/progress/evidence）。
- [ ] 定义实时流协议（SSE 或 WebSocket）与事件 schema。
- [x] 定义前端事件渲染映射（后端事件 -> 动效/声效/提示）。
- [x] 定义研判路径可视化与回放能力（含触发源追踪）。
  - [x] 定义审批三态（pending/approved/rejected）回放节点语义
  - [x] 定义回放时间轴规则（暂停段/闭环段/拒绝段）
  - [x] 定义回放导出格式（JSON + 时间游标）
- [ ] 引入“告警 -> 调查”一键下钻机制（参考 Elastic Investigation Guide/Timeline）。
- [ ] 引入 ATT&CK 映射层（技术覆盖热力/优先级着色），用于研判解释与能力缺口沟通。

### 1.8 Cyber 体验（客户爽感）
- [x] 明确 2.1D 拓扑为主，不走重 3D。
- [x] 明确声效默认开启。
- [ ] 完成声效资产清单（启动、扫描、告警、阻断成功）。
- [ ] 完成动效清单（光束数据流、节点脉冲、下钻过渡）。
- [ ] 增加“降噪与防疲劳”策略（静音、降频、夜间模式）。
- [ ] 定义认知负荷红线（首屏信息块数量、颜色语义、动画频率上限）。
- [ ] 定义声效治理策略（默认开、紧急静音、值班夜间策略、耳机模式）。

### 1.9 集成与交付
- [ ] 确认首个 Demo 漏洞剧本（具体 CVE 或变种）。
- [ ] 打通最小真实链路（至少 1 个真实数据源 + 其余 mock）。
- [x] 打通最小 mock-only 链路（HTTP handler + 统一契约 + Postman + OpenAPI）。
- [x] 提供 mock server 一键启动入口与 3 分钟 quickstart。
- [x] 输出 MVP 验收用例（Happy path + Failure path）。
- [x] 提供 Postman 集合覆盖核心场景与审批分支。
- [x] 提供 15 分钟演示脚本与演示前检查清单。
- [x] 提供演示记录模板（决策/问题/行动项沉淀）。
- [ ] 组织一次端到端演示评审并留档。

---

## 2. 里程碑（Milestones）

### M1 - 架构与契约冻结（Week 1）
- [x] 技术路线与范围确认
- [ ] Agent 清单与责任边界冻结
- [x] Unified Contract v1 发布

### M2 - 核心流程可运行（Week 2-3）
- [ ] 0day 主流程跑通（基于 mock）
- [ ] 实时状态流接入前端
- [ ] Guardrails 最小可用

### M3 - 体验与可信度提升（Week 4）
- [ ] 2.1D 动效 + 声画协同联动
- [ ] 可解释性面板（thought/action/evidence）
- [ ] 误报降噪策略落地

### M4 - 预发布评审（Week 5）
- [ ] 最小真实数据源联调
- [ ] 验收测试通过
- [ ] 发布评审与归档

---

## 3. 验收标准（Definition of Done）
- [ ] 输入指定 0day（CVE/PoC）后，能完整输出可利用性结论与阻断建议。
- [ ] 统一 Tool/MCP 返回结构在所有接入源上保持一致。
- [ ] 同一 Scenario 的多源数据逻辑一致并可校验。
- [ ] 高风险动作必须经过人工确认才能生效。
- [ ] 前端可实时展示 thought/action/progress/evidence。
- [ ] 2.1D 拓扑与默认声效可用，且支持用户侧控制开关。

---

## 4. 待确认事项（Open Decisions）
- [ ] 自动阻断审批策略：全量人工确认还是分级自动化。
- [ ] 0day 验证深度边界：探测级 vs 深度利用级。
- [ ] 外部测绘接入网络策略：统一中继网关 vs 直连。
- [ ] 首个演示剧本：Log4j 变种或其他高危在野漏洞。
- [ ] 实时流协议首选：SSE（默认）还是 WebSocket（需要双向控制时）。

---

## 5. 风险与缓解
- [ ] 误封风险：通过影子模式 + BIA 阈值 + 人工确认缓解。
- [ ] 数据一致性风险：通过 scenario 约束与自动校验缓解。
- [ ] 过度动效影响认知：提供降噪模式与分级动效。
- [ ] 多源延迟导致体验卡顿：事件缓存与分层刷新策略。

---

## 6. 外部基线参考（用于方案校准）
- [x] Google Genkit Multi-Agent 文档（官方）：https://firebase.google.com/docs/genkit/multi-agent
- [x] Google Genkit Flows 文档（官方）：https://genkit.dev/docs/flows/
- [x] Google Genkit Agentic Patterns（官方）：https://genkit.dev/docs/agentic-patterns/
- [x] Google Genkit Tool Calling（官方）：https://genkit.dev/docs/tool-calling/
- [x] Google Genkit Interrupts（官方）：https://genkit.dev/docs/interrupts/
- [x] Google Genkit Context（官方）：https://genkit.dev/docs/context/
- [x] Google Genkit Authorization（官方）：https://genkit.dev/docs/deployment/authorization/
- [x] NIST SP 800-61r3 事件响应建议（官方）：https://csrc.nist.gov/pubs/sp/800/61/r3/final
- [x] NIST SP 800-61r3 PDF（官方）：https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-61r3.pdf
- [x] CISA SIEM/SOAR 实施指南（官方）：https://www.cisa.gov/resources-tools/resources/guidance-siem-and-soar-implementation
- [x] OWASP Agentic Applications Top 10（官方项目）：https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/
- [x] OWASP LLM Top 10（官方项目）：https://genai.owasp.org/llm-top-10/
- [x] SAIF Focus on Agents（官方）：https://saif.google/focus-on-agents
- [x] Elastic Security Timeline（产品文档）：https://www.elastic.co/docs/solutions/security/investigate/timeline
- [x] SSE vs WebSocket 对比（工程实践参考）：https://ably.com/blog/websockets-vs-sse
- [ ] 输出《实时流协议选型记录》（SSE/WebSocket）并归档到 docs/decisions/。
- [ ] 输出《SOC 可视化认知负荷设计原则》内部版（基于外部资料二次提炼）。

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
- [ ] （待首次归档）
