# M4 真实源联调步骤演示文档（Runbook）

## 文档信息
- 版本：v1.0
- 日期：2026-02-12
- 适用阶段：M4 Preflight / Demo Rehearsal
- 责任人：User + AI（Sisyphus）

---

## 1. 目标
用一套可执行步骤演示“1 真实源 + 其余 mock”链路，确保你可以：
1) 先完成就绪检查；
2) 再跑验收用例；
3) 最后沉淀发布评审与归档。

本 runbook 对应模板：
- `docs/m4-real-integration-readiness-template.md`
- `docs/m4-acceptance-test-template.md`
- `docs/m4-release-review-archive-template.md`

---

## 2. 演示前准备（T-1 天）

### Step 2.1 选定真实源
- 建议首选：`Mapping/Survey` 类真实源（风险较低、数据语义直观）
- 记录到 readiness 模板：
  - 目标真实源
  - 接入类型
  - 环境（PoC / Staging）

### Step 2.2 填完连接与权限项
在 `m4-real-integration-readiness-template.md` 至少完成：
- 网络出网审批
- 中继网关或受控直连策略
- API Key/Token 注入与最小权限
- 审计可追溯

### Step 2.3 预演回退策略
明确“真实源失败 -> 切回 mock-only”的操作顺序，并写入 readiness 文档第 6 节。

---

## 3. 现场演示流程（30~40 分钟）

## Phase A：就绪确认（10 分钟）

### Step A0 安装依赖（首次）
```bash
npm run setup
```

### Step A1 启动联调（默认）
```bash
npm run dev
```

### Step A2（可选）启用 Genkit 模型分析路径（Google）
```bash
GEMINI_API_KEY=replace-me \
AI_ANALYSIS_MODEL=gemini-2.5-flash \
AI_ANALYSIS_TIMEOUT_MS=60000 \
npm run dev:ai
```

### Step A2b（可选）启用 OpenAI-compatible 模型路径（compat 前缀）
```bash
AI_ANALYSIS_MODEL=compat:gpt-4o-mini \
AI_COMPAT_BASE_URL=https://api.openai.com/v1 \
AI_COMPAT_API_KEY=replace-me \
AI_ANALYSIS_TIMEOUT_MS=60000 \
npm run dev:ai
```

> 若密钥不可用或模型调用失败，系统会自动回退到 mock analysis，并在 `analysis.fallback=true` 标识。

### Step A3 健康检查（Vite 代理）
```bash
curl -s http://127.0.0.1:5173/healthz
```
预期：
```json
{"status":"ok"}
```

> 若后端端口非 3000，修改根目录 `.env`：
```dotenv
MOCK_SERVER_PORT=<backend-port>
VITE_BACKEND_TARGET=http://127.0.0.1:<backend-port>
```

### Step A4 展示“真实源接入状态”
不要求在现场暴露凭据，只展示：
- readiness 文档中网络与权限项已勾选
- 真实源连通性日志/截图链接（脱敏）

> 记录动作：把 A1/A2/A3/A4 证据贴到 `m4-real-integration-readiness-template.md`

---

## Phase B：主链路演示（15 分钟）

### Step B1 CVE intake（HITL-first）
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/cve/intake \
  -H 'Content-Type: application/json' \
  -d '{"cveId":"CVE-2021-44228","pocSummary":"Non-destructive JNDI probe observed in telemetry","targetAsset":"10.0.0.8"}'
```
预期重点：
- `scenarioResult.approvalGate.status = PENDING`
- `scenarioResult.approvalGate.action = OBSERVE`
- `scenarioResult.analysis.text` 存在（模型开启时可为 MODEL；失败时回退 MOCK）

### Step B2 人工批准分支
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/cve/intake \
  -H 'Content-Type: application/json' \
  -d '{"cveId":"CVE-2021-44228","pocSummary":"Non-destructive JNDI probe observed in telemetry","targetAsset":"10.0.0.8","decision":"APPROVE"}'
```
预期重点：
- `approvalGate.status = APPROVED`
- `approvalGate.action = BLOCK`

### Step B3 人工拒绝分支
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/cve/intake \
  -H 'Content-Type: application/json' \
  -d '{"cveId":"CVE-2021-44228","pocSummary":"Non-destructive JNDI probe observed in telemetry","targetAsset":"10.0.0.8","decision":"REJECT"}'
```
预期重点：
- `approvalGate.status = REJECTED`
- `approvalGate.action = NONE`
- `interactions[].status.state = REJECTED`

### Step B4 实时流（SSE）
```bash
curl -s -N "http://127.0.0.1:5173/api/mock/scenario/stream?scenarioId=ACUTE_0DAY_PENDING_APPROVAL&mode=POSITIVE&targetAsset=10.0.0.8"
```
预期事件：
- `thought`
- `action`
- `progress`
- `evidence`
- `complete`

> 记录动作：把 B1~B4 的输出摘要写入 `m4-acceptance-test-template.md` 的 ACC-07/ACC-08 等用例。

---

## Phase C：异常与回退演示（10 分钟）

### Step C1 非法输入（4xx）
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/scenario/payload \
  -H 'Content-Type: application/json' \
  -d '{"scenarioId":"BAD_ID","mode":"POSITIVE"}'
```
预期：
- 4xx
- 包含 `code/message`

### Step C2 超大请求（413）
使用 Postman 或脚本发送 >1MB body。
预期：
- `413 PAYLOAD_TOO_LARGE`

### Step C3 回退到 mock-only（关键）
演示“真实源断开/降级”后仍可保持 mock 流程可运行：
- 停止真实源调用
- 保留 mock 路径
- 复测 health + pending 用例

> 记录动作：把 C1~C3 填入 acceptance 报告与 readiness 第 6 节。

---

## 4. 文档填报顺序（强制建议）

按这个顺序填，避免漏证据：
1. `m4-real-integration-readiness-template.md`（先 Go/No-Go 前提）
2. `m4-acceptance-test-template.md`（逐条写实际结果）
3. `m4-release-review-archive-template.md`（评审结论 + 行动项 + 归档）

---

## 5. 通过标准（当场口径）

最小通过标准：
- readiness 结论 = GO
- acceptance 结论 = PASS 或 CONDITIONAL PASS（且条件项有 owner 与截止时间）
- release review 结论 != NO-GO

否则：
- 保持 `docs/plan.md` 的 M4 三项未完成，不得提前勾选。

---

## 6. 演示话术（可直接读）

- “我们先保证可控：高风险动作先 Pending，不自动阻断。”
- “批准后进入 BLOCK，拒绝后保持 NONE，这两个分支都是一等公民。”
- “即使真实源异常，我们也能按预案回退到 mock-only，保证演示与值班连续性。”
- “所有关键判断都可在契约字段和 trace 中追溯。”

---

## 7. AI 模型分析路径演示（附加）

> 目标：在不破坏主流程的前提下，演示 Genkit 模型分析可用性与降级能力。

### Step 7.1 启动联调（AI 模式）
```bash
npm run dev:ai
```

> 默认从根目录 `.env` 读取 `AI_ANALYSIS_MODEL`、`AI_ANALYSIS_TIMEOUT_MS` 及对应 provider 凭据：Google 路径使用 `GEMINI_API_KEY`；compat 路径使用 `AI_COMPAT_BASE_URL` + `AI_COMPAT_API_KEY`（可回退到 `OPENAI_API_KEY`）。

### Step 7.3 执行 payload 并观察分析字段
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/scenario/payload \
  -H 'Content-Type: application/json' \
  -d '{"scenarioId":"ACUTE_0DAY_PENDING_APPROVAL","mode":"POSITIVE","targetAsset":"corp-app-gateway-01"}'
```

观察点：
- `analysis.text` 非空
- `analysis.source` 为 `MODEL`（模型成功）或 `MOCK`（降级）
- 若降级，检查 `analysis.fallback=true` 与 `analysis.errorCode`

### Step 7.4 执行 SSE 并验证 complete 事件带 analysis
```bash
curl -s -N "http://127.0.0.1:5173/api/mock/scenario/stream?scenarioId=ACUTE_0DAY_PENDING_APPROVAL&mode=POSITIVE&targetAsset=corp-app-gateway-01"
```

观察点：
- `event: complete` 的 `data.analysis` 存在
- 前端 Execution Status 面板应更新 Enterprise Assessment 文本

### Step 7.5 降级演示（关键）
- 方法 A：关闭 `AI_ANALYSIS_ENABLED`
- 方法 B：保持开启但提供不可用 key / 不安装 Genkit 依赖

预期：
- API 仍 `200`，主流程不失败
- `analysis` 回退为 mock 语义（必要时带 `fallback/errorCode`）

---

## 8. 附：快捷命令清单

### 安装依赖（首次）
```bash
npm run setup
```

### 启动联调（mock-only）
```bash
npm run dev
```

### 启动联调（model-attempt）
```bash
npm run dev:ai
```

### Health
```bash
curl -s http://127.0.0.1:5173/healthz
```

### Pending（payload）
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/scenario/payload \
  -H 'Content-Type: application/json' \
  -d '{"scenarioId":"ACUTE_0DAY_PENDING_APPROVAL","mode":"POSITIVE","targetAsset":"10.0.0.8"}'
```

### Approve（payload）
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/scenario/payload \
  -H 'Content-Type: application/json' \
  -d '{"scenarioId":"ACUTE_0DAY_PENDING_APPROVAL","mode":"POSITIVE","targetAsset":"10.0.0.8","decision":"APPROVE"}'
```

### Reject（payload）
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/scenario/payload \
  -H 'Content-Type: application/json' \
  -d '{"scenarioId":"ACUTE_0DAY_PENDING_APPROVAL","mode":"POSITIVE","targetAsset":"10.0.0.8","decision":"REJECT"}'
```

### CVE intake
```bash
curl -s -X POST http://127.0.0.1:5173/api/mock/cve/intake \
  -H 'Content-Type: application/json' \
  -d '{"cveId":"CVE-2021-44228","pocSummary":"Non-destructive JNDI probe observed in telemetry","targetAsset":"10.0.0.8"}'
```

### SSE stream
```bash
curl -s -N "http://127.0.0.1:5173/api/mock/scenario/stream?scenarioId=ACUTE_0DAY_PENDING_APPROVAL&mode=POSITIVE&targetAsset=10.0.0.8"
```
