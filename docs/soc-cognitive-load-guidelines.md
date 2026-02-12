# SOC 可视化认知负荷设计原则（内部版）

## 文档信息
- 版本：v1.0
- 日期：2026-02-12
- 适用阶段：MVP / Demo
- 责任人：User + AI（Sisyphus）

---

## 1. 目标
在不牺牲研判关键信息的前提下，控制 SOC 值班视图的认知负荷，避免：
- 信息过载导致漏判
- 动效/声效过密导致疲劳
- 关键态势被噪音淹没

---

## 2. 认知负荷红线（MVP 默认）

### 2.1 首屏信息块数量
- 同时可见核心模块建议不超过 **4-6 块**。
- 当前建议布局：
  1) Scenario 控制
  2) Experience 控制
  3) Topology
  4) Status
  5) Evidence（可折叠/限量）
  6) Timeline（限量）

### 2.2 时间线密度
- 默认仅展示最近 **36 条**（可配）。
- 采用事件去重窗口：
  - progress 类默认更长窗口
  - evidence 类默认中等窗口
- 超限后明确提示“仅展示最新 N 条”。

### 2.3 证据卡密度
- 默认展示 **6 张证据卡**（可配）。
- 其余保留但不首屏展开，避免“滚动墙效应”。

### 2.4 动画频率上限
- 支持 HIGH/MEDIUM/LOW 三档。
- LOW 档等效降低动效负担（可与 reduced motion 叠加）。
- 夜班建议默认 MEDIUM 或 LOW。

### 2.5 颜色语义
- 红系：高风险 / 告警
- 黄系：进度 / 观察
- 青蓝：信息 / 正常状态
- 绿系：闭环成功

---

## 3. 声效治理策略

### 3.1 默认策略
- 声效默认开启（满足“可感知反馈”要求）。
- 对关键 cue 设置 cooldown，防止重复轰炸。

### 3.2 紧急治理
- 提供 **Emergency Mute** 一键静音。
- 静音不影响数据流，仅停止声音输出。

### 3.3 夜班策略
- Night Shift 开启后降低整体音量增益。
- 建议夜班默认开启，尤其在持续值班场景。

### 3.4 耳机模式
- 降低尖锐波形刺激，整体音量下调。
- 适用于近距离长时监听。

---

## 4. 防疲劳与降噪规则
1. 相同签名事件在窗口内不重复进入时间线。
2. 音频 cue 按类型设置冷却时间。
3. compact mode 下提高去重窗口并收缩展示密度。
4. 保留“完整数据在后台，首屏只看关键摘要”的设计原则。

---

## 5. 运维与值班建议
- 交接班前确认：
  - night shift
  - emergency mute 状态
  - timeline / evidence 上限
- 重大告警时可临时提升 animation/sound，再恢复默认。

---

## 6. 声效资产清单（MVP）

> 来源实现：`frontend/src/audio-cues.ts`

| Cue ID | 触发时机 | 设计目的 | 默认状态 | 冷却时间 |
|---|---|---|---|---|
| `streamStart` | 启动流式执行/首次运行 | 建立开始感与状态切换提示 | 开启 | 0ms |
| `thought` | 新 thought 事件 | 轻量提示“正在推理” | 开启 | 600ms |
| `action` | 新 action 事件 | 提示工具调用动作 | 开启 | 600ms |
| `scan` | progress 进行中 | 扫描节奏反馈 | 开启 | 1200ms |
| `evidence` | 新 evidence（中低风险） | 证据回填提示 | 开启 | 850ms |
| `alert` | evidence 高风险（HIGH/CRITICAL） | 高危强调 | 开启 | 3000ms |
| `success` | complete 且 action=BLOCK | 阻断生效确认 | 开启 | 1200ms |
| `error` | 请求/流式失败 | 异常提示 | 开启 | 2000ms |
| `stop` | 主动停止流式 | 停止确认 | 开启 | 0ms |

补充约束：
- `nightShift` 下统一降增益；`headphoneMode` 进一步降刺激。
- `emergencyMute` 为硬静音，优先级高于所有 cue。

---

## 7. 动效清单（MVP）

> 来源实现：`frontend/src/App.css` + `frontend/src/components/TopologyPanel.tsx`

| 动效项 | 触发对象 | 实现位置 | 作用 |
|---|---|---|---|
| 光束流动 `beam-flow` | 拓扑连线 `.beam-line` | `@keyframes beam-flow` | 表达跨节点数据流动 |
| 节点脉冲 `node-pulse` | 拓扑节点 `.topology-node` | `@keyframes node-pulse` | 表达节点活跃状态 |
| 流式激活高亮 | `stream-active` 指示器 | `.stream-active` | 强化实时执行状态 |
| 下钻显隐过渡 | `.drilldown-panel` | `opacity/transform transition` | 支撑“告警->调查”下钻感知 |
| 强度分级 | `intensity-high/medium/low` | `.topology-stage.intensity-*` | 控制动效频率负载 |
| 降动效模式 | `reduced-motion` | `.app-shell.reduced-motion *` | 一键停用动画/过渡 |

补充约束：
- 动效必须可被 `reduced-motion` 与 `compactMode` 降级。
- 关键状态（pending/rejected/approved）颜色与节奏需保持语义一致。

---

## 8. 后续演进建议
- 增加角色化视图预设（分析师/经理/演示模式）。
- 增加按严重度分层的自动声效策略。
- 增加按 ATT&CK 技术域聚合展示，减少重复事件阅读成本。
