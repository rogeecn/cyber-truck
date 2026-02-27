import { MockBuilder } from './builder/mock-builder';
import { GenkitHandle, getGenkitHandle, getLastGenkitLoadErrorMessage } from './genkit';
import { CaseRunEvent, runScenarioCase } from './runtime/case-run';
import {
  ApprovalDecision,
  ConclusionBlastRadius,
  ConclusionContradiction,
  ConclusionEvidenceRef,
  ConclusionKeyFinding,
  ConclusionNextDataRequest,
  ConclusionRecommendedAction,
  FinalConclusion,
  ScenarioAnalysis,
  ScenarioId,
  ScenarioMode,
  ScenarioResult
} from './types/unified-contract';

declare function require(moduleName: string): unknown;
declare const process: {
  env: Record<string, string | undefined>;
  stdout: { write(text: string): void };
};
type TimerHandle = unknown;
declare function setTimeout(handler: () => void, timeout: number): TimerHandle;
declare function clearTimeout(handle: TimerHandle): void;

interface IncomingMessage {
  method?: string;
  url?: string;
  headers: Record<string, string | undefined>;
  on(event: 'data', listener: (chunk: { toString(encoding?: string): string }) => void): this;
  on(event: 'end', listener: () => void): this;
  on(event: 'error', listener: (error: Error) => void): this;
  on(event: 'close', listener: () => void): this;
}

interface ServerResponse {
  statusCode: number;
  setHeader(name: string, value: string): void;
  write(data: string): void;
  end(data?: string): void;
}

interface Server {
  listen(port: number, host?: string): void;
  close(callback?: (error?: Error) => void): void;
}

type CreateServer = (
  handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
) => Server;

const httpModule = require('node:http') as { createServer: CreateServer };
const { createServer } = httpModule;

function writeAgentLog(stage: string, fields: Record<string, unknown> = {}): void {
  process.stdout.write(`[agent-flow] ${JSON.stringify({ ts: new Date().toISOString(), stage, ...fields })}\n`);
}

function createRequestTraceId(): string {
  return `req-${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 8)}`;
}

function resolveProviderFromModel(modelId: string): 'google' | 'compat' {
  return modelId.startsWith('compat:') ? 'compat' : 'google';
}

interface ScenarioPayloadRequest {
  scenarioId: ScenarioId;
  mode: ScenarioMode;
  targetAsset?: string;
  decision?: ApprovalDecision;
  traceId?: string;
}

interface CveIntakeRequest {
  cveId: string;
  pocSummary: string;
  targetAsset?: string;
  decision?: ApprovalDecision;
  traceId?: string;
}

interface ErrorResponse {
  code: string;
  message: string;
}

interface AnalysisContext {
  scenarioId: ScenarioId;
  mode: ScenarioMode;
  targetAsset: string;
  summary: string;
  approvalGate: {
    status: string;
    action: string;
    reason: string;
  };
  interactions: Array<{
    source: string;
    riskLevel: string;
    riskScore: number;
    state: string;
    message: string;
  }>;
}

type SubAgentId = 'triage-agent' | 'evidence-collector-agent' | 'risk-action-agent';

interface SubAgentAnalysisTarget {
  agentId: SubAgentId;
  objective: string;
  context: Record<string, unknown>;
}

function parsePositiveInteger(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? '', 10);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }

  return fallback;
}

const ANALYSIS_TIMEOUT_MS = parsePositiveInteger(process.env.AI_ANALYSIS_TIMEOUT_MS, 60000);
const SUB_AGENT_ANALYSIS_TIMEOUT_MS = parsePositiveInteger(
  process.env.AI_SUBAGENT_ANALYSIS_TIMEOUT_MS,
  ANALYSIS_TIMEOUT_MS
);

function resolveAnalysisModelId(): string {
  const raw = process.env.AI_ANALYSIS_MODEL?.trim();
  if (raw && raw.length > 0) {
    return raw;
  }

  return 'gemini-2.5-flash';
}

const RESOLVED_MODEL_ID = resolveAnalysisModelId();

function isAnalysisEnabled(): boolean {
  const raw = process.env.AI_ANALYSIS_ENABLED?.toLowerCase();
  return raw === '1' || raw === 'true';
}

function buildAnalysisContext(result: ScenarioResult): AnalysisContext {
  return {
    scenarioId: result.scenarioId,
    mode: result.mode,
    targetAsset: result.targetAsset,
    summary: result.summary,
    approvalGate: {
      status: result.approvalGate.status,
      action: result.approvalGate.action,
      reason: result.approvalGate.reason
    },
    interactions: result.interactions.map((item) => ({
      source: item.metadata.source,
      riskLevel: item.risk.level,
      riskScore: item.risk.score,
      state: item.status.state,
      message: item.status.message
    }))
  };
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, timeoutCode: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new HttpError(503, timeoutCode, `AI analysis timeout after ${timeoutMs}ms`));
    }, timeoutMs);

    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((error: unknown) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

interface ModelAnalysisStreamChunk {
  delta: string;
  text: string;
  chunkIndex: number;
}

interface EnrichAnalysisOptions {
  onModelStreamChunk?: (chunk: ModelAnalysisStreamChunk) => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  return typeof (value as { [Symbol.asyncIterator]?: unknown })[Symbol.asyncIterator] === 'function';
}

function readTextCandidate(payload: unknown): string | null {
  if (typeof payload === 'string') {
    return payload;
  }

  if (!isRecord(payload)) {
    return null;
  }

  if (typeof payload.text === 'string') {
    return payload.text;
  }

  if (typeof payload.text === 'function') {
    const text = payload.text();
    if (typeof text === 'string') {
      return text;
    }
  }

  if (isRecord(payload.output) && typeof payload.output.text === 'string') {
    return payload.output.text;
  }

  if (isRecord(payload.message) && typeof payload.message.content === 'string') {
    return payload.message.content;
  }

  return null;
}

function deriveDelta(accumulated: string, incoming: string): string {
  if (incoming.length === 0) {
    return '';
  }

  if (incoming.startsWith(accumulated)) {
    return incoming.slice(accumulated.length);
  }

  if (accumulated.endsWith(incoming)) {
    return '';
  }

  return incoming;
}

async function generateModelAnalysis(
  result: ScenarioResult,
  requestTraceId: string,
  onModelStreamChunk?: (chunk: ModelAnalysisStreamChunk) => void
): Promise<ScenarioAnalysis> {
  const provider = resolveProviderFromModel(RESOLVED_MODEL_ID);
  writeAgentLog('analysis.model.begin', {
    traceId: requestTraceId,
    provider,
    model: RESOLVED_MODEL_ID,
    timeoutMs: ANALYSIS_TIMEOUT_MS,
    scenarioId: result.scenarioId,
    mode: result.mode
  });

  const genkit = getGenkitHandle();
  if (genkit === null) {
    const loadErrorMessage = getLastGenkitLoadErrorMessage() ?? 'Genkit runtime unavailable or not configured';
    writeAgentLog('analysis.model.unavailable', {
      traceId: requestTraceId,
      provider,
      model: RESOLVED_MODEL_ID,
      reason: loadErrorMessage
    });

    throw new HttpError(503, 'AI_ANALYSIS_UNAVAILABLE', 'Genkit runtime unavailable or not configured');
  }

  const prompt = [
    'You are a SOC operations analyst for enterprise operations.',
    'Given the JSON context, output one concise paragraph with:',
    '1) risk posture, 2) likely blast-radius scope, 3) immediate recommended operator action.',
    'Avoid markdown and avoid bullet points.',
    `Context JSON: ${JSON.stringify(buildAnalysisContext(result))}`
  ].join('\n');

  const startedAt = Date.now();
  const generateOptions = {
    model: genkit.model,
    prompt,
    config: {
      temperature: 0.2
    }
  };

  const runStandardGenerate = async (): Promise<{ text: string; streamed: boolean; streamChunks: number }> => {
    const response = await genkit.generate(generateOptions);
    const text = response.text?.trim();
    if (typeof text !== 'string' || text.length === 0) {
      throw new HttpError(502, 'AI_ANALYSIS_EMPTY', 'AI analysis returned empty text');
    }

    return {
      text,
      streamed: false,
      streamChunks: 0
    };
  };

  const runStreamingGenerate = async (): Promise<{ text: string; streamed: boolean; streamChunks: number }> => {
    if (typeof genkit.generateStream !== 'function') {
      return runStandardGenerate();
    }

    const streamResult = genkit.generateStream(generateOptions);
    if (!isRecord(streamResult) || !isAsyncIterable(streamResult.stream)) {
      return runStandardGenerate();
    }

    let accumulatedText = '';
    let chunkIndex = 0;

    for await (const chunk of streamResult.stream) {
      const incomingText = readTextCandidate(chunk);
      if (typeof incomingText !== 'string') {
        continue;
      }

      const delta = deriveDelta(accumulatedText, incomingText);
      if (delta.length === 0) {
        continue;
      }

      accumulatedText += delta;
      chunkIndex += 1;
      if (onModelStreamChunk !== undefined) {
        onModelStreamChunk({
          delta,
          text: accumulatedText,
          chunkIndex
        });
      }
    }

    let finalText = accumulatedText.trim();
    if (streamResult.response !== undefined) {
      const response = await Promise.resolve(streamResult.response);
      const responseText = readTextCandidate(response);
      if (typeof responseText === 'string' && responseText.trim().length > 0) {
        if (responseText.length >= accumulatedText.length || finalText.length === 0) {
          finalText = responseText.trim();
        }
      }
    }

    if (finalText.length === 0) {
      return runStandardGenerate();
    }

    return {
      text: finalText,
      streamed: true,
      streamChunks: chunkIndex
    };
  };

  try {
    const modelOutput = await withTimeout(
      runStreamingGenerate(),
      ANALYSIS_TIMEOUT_MS,
      'AI_ANALYSIS_TIMEOUT'
    );

    const text = modelOutput.text;

    writeAgentLog('analysis.model.success', {
      traceId: requestTraceId,
      provider,
      model: RESOLVED_MODEL_ID,
      latencyMs: Date.now() - startedAt,
      promptChars: prompt.length,
      responseChars: text.length,
      streamed: modelOutput.streamed,
      streamChunks: modelOutput.streamChunks
    });

    return {
      source: 'MODEL',
      model: RESOLVED_MODEL_ID,
      text,
      generatedAt: new Date().toISOString(),
      confidence: 0.78
    };
  } catch (error) {
    writeAgentLog('analysis.model.error', {
      traceId: requestTraceId,
      provider,
      model: RESOLVED_MODEL_ID,
      latencyMs: Date.now() - startedAt,
      errorCode: error instanceof HttpError ? error.code : 'AI_ANALYSIS_ERROR',
      errorMessage: error instanceof Error ? error.message : 'Unknown error'
    });

    throw error;
  }
}

function buildSubAgentAnalysisTargets(result: ScenarioResult): SubAgentAnalysisTarget[] {
  const rankedInteractions = [...result.interactions]
    .sort((left, right) => right.risk.score - left.risk.score);
  const topSignals = rankedInteractions.slice(0, 3).map((item) => ({
    source: item.metadata.source,
    riskLevel: item.risk.level,
    riskScore: item.risk.score,
    confidence: item.risk.confidence,
    state: item.status.state
  }));

  const triageTarget: SubAgentAnalysisTarget = {
    agentId: 'triage-agent',
    objective: 'Generate initial threat hypothesis and choose first pivot direction.',
    context: {
      scenarioId: result.scenarioId,
      mode: result.mode,
      targetAsset: result.targetAsset,
      summary: result.summary,
      topSignals
    }
  };

  const evidenceCollectorTarget: SubAgentAnalysisTarget = {
    agentId: 'evidence-collector-agent',
    objective: 'Assess whether multi-source evidence is sufficient and identify strongest corroboration chain.',
    context: {
      interactions: rankedInteractions.map((item) => ({
        source: item.metadata.source,
        riskLevel: item.risk.level,
        riskScore: item.risk.score,
        confidence: item.risk.confidence,
        evidenceType: item.evidence.type,
        subjectId: item.evidence.subject.id,
        state: item.status.state,
        message: item.status.message
      }))
    }
  };

  const maxRisk = rankedInteractions[0]?.risk.score ?? 0;
  const riskActionTarget: SubAgentAnalysisTarget = {
    agentId: 'risk-action-agent',
    objective: 'Recommend immediate response action with explicit approval guardrail posture.',
    context: {
      maxRisk,
      approvalGate: {
        required: result.approvalGate.required,
        status: result.approvalGate.status,
        action: result.approvalGate.action,
        reason: result.approvalGate.reason
      },
      topSignals
    }
  };

  return [triageTarget, evidenceCollectorTarget, riskActionTarget];
}

async function generateSubAgentModelAnalysis(
  target: SubAgentAnalysisTarget,
  result: ScenarioResult,
  requestTraceId: string,
  genkit: GenkitHandle
): Promise<void> {
  const provider = resolveProviderFromModel(RESOLVED_MODEL_ID);
  writeAgentLog('analysis.subagent.begin', {
    traceId: requestTraceId,
    agentId: target.agentId,
    provider,
    model: RESOLVED_MODEL_ID,
    timeoutMs: SUB_AGENT_ANALYSIS_TIMEOUT_MS,
    scenarioId: result.scenarioId,
    mode: result.mode
  });

  const prompt = [
    'You are a SOC analyst sub-agent operating in a larger incident response workflow.',
    `Agent role: ${target.agentId}`,
    `Objective: ${target.objective}`,
    'Given JSON context, output one concise paragraph with findings and immediate next step for this sub-agent.',
    'Avoid markdown and avoid bullet points.',
    `Context JSON: ${JSON.stringify(target.context)}`
  ].join('\n');

  const startedAt = Date.now();

  try {
    const response = await withTimeout(
      genkit.generate({
        model: genkit.model,
        prompt,
        config: {
          temperature: 0.2
        }
      }),
      SUB_AGENT_ANALYSIS_TIMEOUT_MS,
      'AI_SUBAGENT_ANALYSIS_TIMEOUT'
    );

    const text = response.text?.trim();
    if (typeof text !== 'string' || text.length === 0) {
      throw new HttpError(502, 'AI_SUBAGENT_ANALYSIS_EMPTY', 'Sub-agent AI analysis returned empty text');
    }

    writeAgentLog('analysis.subagent.success', {
      traceId: requestTraceId,
      agentId: target.agentId,
      provider,
      model: RESOLVED_MODEL_ID,
      latencyMs: Date.now() - startedAt,
      promptChars: prompt.length,
      responseChars: text.length
    });
  } catch (error) {
    writeAgentLog('analysis.subagent.error', {
      traceId: requestTraceId,
      agentId: target.agentId,
      provider,
      model: RESOLVED_MODEL_ID,
      latencyMs: Date.now() - startedAt,
      errorCode: error instanceof HttpError ? error.code : 'AI_SUBAGENT_ANALYSIS_ERROR',
      errorMessage: error instanceof Error ? error.message : 'Unknown error'
    });

    throw error;
  }
}

async function runSubAgentAnalyses(
  result: ScenarioResult,
  requestTraceId: string
): Promise<void> {
  const provider = resolveProviderFromModel(RESOLVED_MODEL_ID);
  const targets = buildSubAgentAnalysisTargets(result);

  writeAgentLog('analysis.subagent.batch.begin', {
    traceId: requestTraceId,
    enabled: true,
    provider,
    model: RESOLVED_MODEL_ID,
    requestedAgents: targets.map((target) => target.agentId)
  });

  const genkit = getGenkitHandle();
  if (genkit === null) {
    const loadErrorMessage = getLastGenkitLoadErrorMessage() ?? 'Genkit runtime unavailable or not configured';
    writeAgentLog('analysis.subagent.batch.unavailable', {
      traceId: requestTraceId,
      provider,
      model: RESOLVED_MODEL_ID,
      reason: loadErrorMessage
    });
    return;
  }

  let success = 0;
  let fallback = 0;

  for (const target of targets) {
    try {
      await generateSubAgentModelAnalysis(target, result, requestTraceId, genkit);
      success += 1;
    } catch (error) {
      fallback += 1;
      writeAgentLog('analysis.subagent.fallback', {
        traceId: requestTraceId,
        agentId: target.agentId,
        errorCode: error instanceof HttpError ? error.code : 'AI_SUBAGENT_ANALYSIS_ERROR'
      });
    }
  }

  writeAgentLog('analysis.subagent.batch.completed', {
    traceId: requestTraceId,
    requested: targets.length,
    success,
    fallback
  });
}

function buildMockFallbackAnalysis(result: ScenarioResult): ScenarioAnalysis {
  return result.analysis ?? {
    source: 'MOCK',
    model: 'rule-engine:mock-summary-v1',
    text: result.summary,
    generatedAt: new Date().toISOString()
  };
}

type ScenarioInteraction = ScenarioResult['interactions'][number];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function toScalarText(value: unknown): string | null {
  if (typeof value === 'string') {
    return value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  if (Array.isArray(value)) {
    const primitives = value.filter((item) => {
      return typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean';
    });

    if (primitives.length > 0) {
      return primitives.map((item) => String(item)).join(',');
    }
  }

  return null;
}

function buildEvidenceRef(interaction: ScenarioInteraction): ConclusionEvidenceRef {
  return {
    source: interaction.metadata.source,
    taskId: interaction.metadata.queryContext.taskId,
    traceId: interaction.trace.traceId,
    spanId: interaction.trace.spanId
  };
}

function preferredIndicatorKeys(source: string): string[] {
  if (source === 'NDR') {
    return ['bytes_out', 'ja3_hash', 'src_ip', 'dst_ip', 'dst_port'];
  }

  if (source === 'EDR') {
    return ['process_name', 'command_line', 'user', 'hash'];
  }

  if (source === 'NGFW') {
    return ['rule_id', 'policy_name', 'action', 'dst_port'];
  }

  if (source === 'DNS') {
    return ['query', 'domain', 'qname', 'answer', 'rrtype'];
  }

  if (source === 'IAM') {
    return ['identity', 'user', 'action', 'resource', 'mfa'];
  }

  if (source === 'SURVEY') {
    return ['cve', 'cve_id', 'exploitability', 'asset_exposure'];
  }

  if (source === 'THREAT_INTEL') {
    return ['ioc', 'campaign', 'family', 'confidence'];
  }

  return [];
}

function collectIndicators(interaction: ScenarioInteraction): string[] {
  const normalizedData = interaction.evidence.content.normalizedData;
  const keys = preferredIndicatorKeys(interaction.metadata.source);
  const picked = keys
    .map((key) => {
      const text = toScalarText(normalizedData[key]);
      return text === null ? null : `${key}=${text}`;
    })
    .filter((item): item is string => item !== null);

  if (picked.length > 0) {
    return picked.slice(0, 4);
  }

  const fallback = Object.entries(normalizedData)
    .map(([key, value]) => {
      const text = toScalarText(value);
      return text === null ? null : `${key}=${text}`;
    })
    .filter((item): item is string => item !== null);

  return fallback.slice(0, 3);
}

function buildKeyFindings(sortedInteractions: ScenarioInteraction[]): ConclusionKeyFinding[] {
  return sortedInteractions.slice(0, 3).map((interaction) => {
    const indicators = collectIndicators(interaction);
    const factors = interaction.risk.factors.slice(0, 2).join('；');
    const indicatorSummary = indicators.length > 0 ? indicators.join('，') : '无关键指标';

    return {
      title: `${interaction.metadata.source} 证据指向 ${interaction.risk.level}`,
      detail: `风险 ${interaction.risk.score} / 置信度 ${interaction.risk.confidence}。关键指标：${indicatorSummary}。风险因子：${factors || '暂无'}。状态：${interaction.status.phase}/${interaction.status.state}`,
      evidence_refs: [buildEvidenceRef(interaction)]
    };
  });
}

function buildContradictions(
  result: ScenarioResult,
  sortedInteractions: ScenarioInteraction[],
  maxRisk: number
): ConclusionContradiction[] {
  const contradictions: ConclusionContradiction[] = [];
  const hasHighSignal = sortedInteractions.some((interaction) => {
    return interaction.risk.score >= 75 || interaction.risk.level === 'CRITICAL' || interaction.risk.level === 'HIGH';
  });
  const benignSignals = sortedInteractions.filter((interaction) => {
    return interaction.status.state === 'BENIGN' || interaction.risk.level === 'CLEAN' || interaction.risk.score <= 20;
  });

  if (hasHighSignal && benignSignals.length > 0) {
    contradictions.push({
      description: '高危证据与低风险基线并存，存在环境噪声或攻击链未完全闭合的可能。',
      evidence_refs: benignSignals.slice(0, 2).map((interaction) => buildEvidenceRef(interaction))
    });
  }

  if (maxRisk >= 85 && result.approvalGate.status === 'REJECTED') {
    const top = sortedInteractions[0];
    contradictions.push({
      description: '高危信号已达到阻断阈值，但审批结果为 REJECTED，当前控制策略与风险等级存在偏差。',
      evidence_refs: top ? [buildEvidenceRef(top)] : []
    });
  }

  if (result.analysis?.fallback === true) {
    contradictions.push({
      description: '模型分析回退到 MOCK 文本，建议优先复核关键证据并补充人工解释。',
      evidence_refs: sortedInteractions.slice(0, 1).map((interaction) => buildEvidenceRef(interaction))
    });
  }

  return contradictions.slice(0, 3);
}

function buildBlastRadius(
  sortedInteractions: ScenarioInteraction[],
  maxRisk: number
): ConclusionBlastRadius {
  const sources = new Set(sortedInteractions.map((interaction) => interaction.metadata.source));
  const top = sortedInteractions.slice(0, 2);

  if (sources.has('NDR') && sources.has('EDR') && maxRisk >= 85) {
    return {
      scope: '目标资产已出现网络与主机双域高危信号，存在横向扩散与数据外传风险。',
      rationale: 'NDR 异常外联与 EDR 可疑进程链同时命中，说明攻击链跨层联动。',
      evidence_refs: top.map((interaction) => buildEvidenceRef(interaction))
    };
  }

  if (sources.has('SURVEY') && sources.has('THREAT_INTEL')) {
    return {
      scope: '漏洞可利用性与威胁情报已形成闭环，风险主要集中在暴露资产与相邻业务链路。',
      rationale: '暴露面与威胁画像同时命中时，需将同业务域资产纳入排查窗口。',
      evidence_refs: top.map((interaction) => buildEvidenceRef(interaction))
    };
  }

  return {
    scope: '风险主要局限于当前目标资产，建议沿同网段与同账号边界扩展复核。',
    rationale: '现阶段证据集中在单资产上下文，尚未观察到跨业务域扩散证据。',
    evidence_refs: top.map((interaction) => buildEvidenceRef(interaction))
  };
}

function buildRecommendedActions(
  result: ScenarioResult,
  sortedInteractions: ScenarioInteraction[],
  maxRisk: number
): ConclusionRecommendedAction[] {
  const topRefs = sortedInteractions.slice(0, 2).map((interaction) => buildEvidenceRef(interaction));
  const actions: ConclusionRecommendedAction[] = [
    {
      id: 'act-harmless-verify',
      title: '执行无害化扩展取证',
      priority: maxRisk >= 85 ? 'P0' : 'P1',
      requiresApproval: false,
      steps: [
        '将高风险来源的查询窗口扩展到 1h 并按资产 pivot 复核同类事件。',
        '对主机进程链与网络连接做二次关联，确认是否存在持续会话或重复命中。'
      ],
      rationale: '先补充可审计证据可降低误判概率，并满足高风险动作前的无害化验证要求。',
      evidence_refs: topRefs
    }
  ];

  if (result.approvalGate.action === 'BLOCK' || result.approvalGate.status === 'PENDING') {
    actions.unshift({
      id: 'act-approval-block',
      title: '发起阻断审批并准备执行 BLOCK',
      priority: 'P0',
      requiresApproval: true,
      gateStatus: result.approvalGate.status,
      steps: [
        '在审批单中附上关键证据与 trace/span 锚点。',
        '审批通过后执行阻断；若拒绝则保持观察并继续扩大证据覆盖。'
      ],
      rationale: `当前审批状态 ${result.approvalGate.status}，且最高风险 ${maxRisk} 已达到高危处置门限。`,
      evidence_refs: topRefs
    });
  }

  if (result.approvalGate.status === 'REJECTED') {
    actions.push({
      id: 'act-rejected-contain',
      title: '阻断被拒后进入强化观察',
      priority: 'P1',
      requiresApproval: false,
      gateStatus: result.approvalGate.status,
      steps: [
        '提升实时告警阈值敏感度并保留关键证据快照。',
        '按业务窗口设置复评时间点，避免长期处于不决状态。'
      ],
      rationale: '审批拒绝并不代表风险消失，需要以观测与复评控制 residual risk。',
      evidence_refs: topRefs
    });
  }

  return actions.slice(0, 3);
}

function buildNextDataRequests(sortedInteractions: ScenarioInteraction[]): ConclusionNextDataRequest[] {
  return sortedInteractions.slice(0, 2).map((interaction) => {
    return {
      source: interaction.metadata.source,
      params: {
        ...interaction.metadata.queryContext.params,
        extension_window: '1h',
        followup: true
      },
      purpose: `补充 ${interaction.metadata.source} 证据以验证当前高风险信号是否持续。`,
      evidence_refs: [buildEvidenceRef(interaction)]
    };
  });
}

function computeConclusionConfidence(
  sortedInteractions: ScenarioInteraction[],
  contradictionsCount: number
): number {
  if (sortedInteractions.length === 0) {
    return 0.42;
  }

  const weighted = sortedInteractions.reduce((sum, interaction) => {
    return sum + interaction.risk.score * (interaction.risk.confidence / 100);
  }, 0);
  const totalRisk = sortedInteractions.reduce((sum, interaction) => sum + interaction.risk.score, 0);
  const weightedConfidence = totalRisk > 0 ? weighted / totalRisk : 0.5;
  const sourceCoverage = Math.min(new Set(sortedInteractions.map((interaction) => interaction.metadata.source)).size / 5, 1);
  const contradictionPenalty = contradictionsCount * 0.08;

  return Math.round(clamp(0.45 + weightedConfidence * 0.45 + sourceCoverage * 0.1 - contradictionPenalty, 0.15, 0.98) * 100) / 100;
}

function toHumanReadableConclusion(result: ScenarioResult): FinalConclusion {
  const sortedInteractions = [...result.interactions].sort((left, right) => {
    return right.risk.score - left.risk.score;
  });

  const maxRisk = sortedInteractions[0]?.risk.score ?? 0;
  const topSource = sortedInteractions[0]?.metadata.source ?? 'UNKNOWN';
  const approvalStatus = result.approvalGate.status;
  const action = result.approvalGate.action;
  const modelSource = result.analysis?.source ?? 'MOCK';

  const contradictions = buildContradictions(result, sortedInteractions, maxRisk);
  const keyFindings = buildKeyFindings(sortedInteractions);
  const confidence = computeConclusionConfidence(sortedInteractions, contradictions.length);

  let verdict: FinalConclusion['verdict'] = maxRisk >= 85
    ? 'HIGH_RISK'
    : maxRisk >= 60
      ? 'MEDIUM_RISK'
      : maxRisk >= 30
        ? 'LOW_RISK'
        : 'NEEDS_REVIEW';

  if (contradictions.length > 0 && maxRisk < 60) {
    verdict = 'NEEDS_REVIEW';
  }

  const blastRadius = buildBlastRadius(sortedInteractions, maxRisk);
  const recommendedActions = buildRecommendedActions(result, sortedInteractions, maxRisk);
  const nextDataRequests = buildNextDataRequests(sortedInteractions);

  const summary = `结论 ${verdict}｜最高风险 ${maxRisk}（${topSource}）｜审批 ${approvalStatus}/${action}｜置信度 ${Math.round(confidence * 100)}%`;

  const narrative = [
    `系统已基于 ${result.interactions.length} 个证据节点完成收敛分析，主导信号来自 ${topSource}。`,
    keyFindings[0] ? `关键发现：${keyFindings[0].detail}` : '关键发现不足，建议继续补充证据。',
    `当前审批状态为 ${approvalStatus}，建议动作 ${action}，原因：${result.approvalGate.reason}。`,
    `爆炸半径判断：${blastRadius.scope}`
  ];

  if (result.analysis?.text) {
    narrative.push(`模型补充（${modelSource}）：${result.analysis.text}`);
  }

  if (contradictions.length > 0) {
    narrative.push(`冲突提示：${contradictions.map((item) => item.description).join('；')}`);
  }

  const openQuestions = [
    ...contradictions.map((item) => item.description),
    result.approvalGate.status === 'PENDING'
      ? '审批尚未完成，需确认业务影响窗口后再执行高风险动作。'
      : '是否需要扩大同网段资产排查范围以确认是否存在横向活动。'
  ].slice(0, 4);

  return {
    summary,
    explanation: narrative.join(' '),
    verdict,
    confidence,
    key_findings: keyFindings,
    contradictions,
    blast_radius: blastRadius,
    recommended_actions: recommendedActions,
    next_data_requests: nextDataRequests,
    open_questions: openQuestions
  };
}

async function enrichAnalysis(
  result: ScenarioResult,
  requestTraceId: string,
  options: EnrichAnalysisOptions = {}
): Promise<ScenarioResult> {
  const analysisEnabled = isAnalysisEnabled();

  writeAgentLog('analysis.enrich.begin', {
    traceId: requestTraceId,
    scenarioId: result.scenarioId,
    mode: result.mode,
    targetAsset: result.targetAsset,
    interactions: result.interactions.length,
    enabled: analysisEnabled,
    provider: resolveProviderFromModel(RESOLVED_MODEL_ID),
    model: RESOLVED_MODEL_ID
  });

  if (!analysisEnabled) {
    writeAgentLog('analysis.enrich.skip', {
      traceId: requestTraceId,
      reason: 'AI_ANALYSIS_DISABLED'
    });

    return result;
  }

  try {
    const analysis = await generateModelAnalysis(result, requestTraceId, options.onModelStreamChunk);
    const enrichedResult = {
      ...result,
      analysis
    };

    writeAgentLog('analysis.enrich.success', {
      traceId: requestTraceId,
      source: analysis.source,
      model: analysis.model,
      fallback: false
    });

    await runSubAgentAnalyses(enrichedResult, requestTraceId);
    return enrichedResult;
  } catch (error) {
    const code = error instanceof HttpError ? error.code : 'AI_ANALYSIS_ERROR';
    const fallback = buildMockFallbackAnalysis(result);
    const enrichedResult = {
      ...result,
      analysis: {
        ...fallback,
        fallback: true,
        errorCode: code
      }
    };

    writeAgentLog('analysis.enrich.fallback', {
      traceId: requestTraceId,
      errorCode: code,
      fallbackSource: fallback.source,
      fallbackModel: fallback.model
    });

    await runSubAgentAnalyses(enrichedResult, requestTraceId);
    return enrichedResult;
  }
}

class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function isScenarioId(value: unknown): value is ScenarioId {
  return value === 'ACUTE_0DAY_BLOCK'
    || value === 'ACUTE_0DAY_PENDING_APPROVAL'
    || value === 'ACUTE_0DAY_CVE_INTAKE'
    || value === 'SYSTEM_VULN_CHECK';
}

function isScenarioMode(value: unknown): value is ScenarioMode {
  return value === ScenarioMode.POSITIVE || value === ScenarioMode.NEGATIVE;
}

function isApprovalDecision(value: unknown): value is ApprovalDecision {
  return value === 'APPROVE' || value === 'REJECT';
}

function validateRequest(body: unknown, requestTraceId: string): ScenarioPayloadRequest {
  if (typeof body !== 'object' || body === null) {
    throw new HttpError(400, 'INVALID_REQUEST', 'Request body must be a JSON object');
  }

  const payload = body as Record<string, unknown>;

  if (!isScenarioId(payload.scenarioId)) {
    throw new HttpError(400, 'INVALID_SCENARIO_ID', 'scenarioId is invalid');
  }

  if (!isScenarioMode(payload.mode)) {
    throw new HttpError(400, 'INVALID_MODE', 'mode must be POSITIVE or NEGATIVE');
  }

  if (payload.targetAsset !== undefined && typeof payload.targetAsset !== 'string') {
    throw new HttpError(400, 'INVALID_TARGET_ASSET', 'targetAsset must be a string');
  }

  if (payload.decision !== undefined && !isApprovalDecision(payload.decision)) {
    throw new HttpError(400, 'INVALID_DECISION', 'decision must be APPROVE or REJECT');
  }

  return {
    scenarioId: payload.scenarioId,
    mode: payload.mode,
    targetAsset: payload.targetAsset as string | undefined,
    decision: payload.decision as ApprovalDecision | undefined,
    traceId: requestTraceId
  };
}

async function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';

    req.on('data', (chunk: { toString(encoding?: string): string }) => {
      data += chunk.toString('utf-8');
      if (data.length > 1024 * 1024) {
        reject(new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds 1MB limit'));
      }
    });

    req.on('end', () => resolve(data));
    req.on('error', (error: Error) => reject(error));
  });
}

function parseJson(raw: string): unknown {
  if (raw.trim().length === 0) {
    throw new HttpError(400, 'EMPTY_BODY', 'Request body is empty');
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Request body is not valid JSON');
  }
}

async function handleScenarioPayload(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const requestTraceId = createRequestTraceId();
  const startedAt = Date.now();
  writeAgentLog('request.payload.begin', {
    traceId: requestTraceId,
    route: '/api/mock/scenario/payload'
  });

  const raw = await readBody(req);
  const json = parseJson(raw);
  const request = validateRequest(json, requestTraceId);

  writeAgentLog('request.payload.validated', {
    traceId: requestTraceId,
    scenarioId: request.scenarioId,
    mode: request.mode,
    targetAsset: request.targetAsset
  });

  const caseRun = runScenarioCase({
    scenarioId: request.scenarioId,
    mode: request.mode,
    targetAsset: request.targetAsset,
    decision: request.decision
  }, requestTraceId);
  const result = caseRun.result;

  writeAgentLog('request.payload.case.ready', {
    traceId: requestTraceId,
    interactions: result.interactions.length,
    approvalStatus: result.approvalGate.status,
    dynamicEvents: caseRun.events.length,
    dynamicPath: caseRun.events.length > 0
  });

  caseRun.events.forEach((event, index) => {
    writeAgentLog('case.run.event', {
      traceId: requestTraceId,
      index,
      eventStage: event.stage,
      agentId: event.agentId,
      spanId: event.spanId,
      parentSpanId: event.parentSpanId,
      payload: event.payload
    });
  });

  const enriched = await enrichAnalysis(result, requestTraceId);
  const finalConclusion = toHumanReadableConclusion(enriched);

  writeAgentLog('request.payload.completed', {
    traceId: requestTraceId,
    analysisSource: enriched.analysis?.source,
    analysisModel: enriched.analysis?.model,
    fallback: enriched.analysis?.fallback === true,
    elapsedMs: Date.now() - startedAt,
    dynamicPath: caseRun.events.length > 0,
    finalVerdict: finalConclusion.verdict
  });

  sendJson(res, 200, {
    ...enriched,
    final_conclusion: finalConclusion
  });
}

function isCveId(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }

  return /^CVE-\d{4}-\d{4,}$/i.test(value.trim());
}

function validateCveIntake(body: unknown, requestTraceId: string): CveIntakeRequest {
  if (typeof body !== 'object' || body === null) {
    throw new HttpError(400, 'INVALID_REQUEST', 'Request body must be a JSON object');
  }

  const payload = body as Record<string, unknown>;

  if (!isCveId(payload.cveId)) {
    throw new HttpError(400, 'INVALID_CVE_ID', 'cveId must be in CVE-YYYY-NNNN format');
  }

  if (typeof payload.pocSummary !== 'string' || payload.pocSummary.trim().length < 8) {
    throw new HttpError(400, 'INVALID_POC_SUMMARY', 'pocSummary must be a non-empty summary string');
  }

  if (payload.targetAsset !== undefined && typeof payload.targetAsset !== 'string') {
    throw new HttpError(400, 'INVALID_TARGET_ASSET', 'targetAsset must be a string');
  }

  if (payload.decision !== undefined && !isApprovalDecision(payload.decision)) {
    throw new HttpError(400, 'INVALID_DECISION', 'decision must be APPROVE or REJECT');
  }

  return {
    cveId: payload.cveId.trim().toUpperCase(),
    pocSummary: payload.pocSummary.trim(),
    targetAsset: payload.targetAsset as string | undefined,
    decision: payload.decision as ApprovalDecision | undefined,
    traceId: requestTraceId
  };
}

async function handleCveIntake(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const requestTraceId = createRequestTraceId();
  const startedAt = Date.now();
  writeAgentLog('request.cve.begin', {
    traceId: requestTraceId,
    route: '/api/mock/cve/intake'
  });

  const raw = await readBody(req);
  const json = parseJson(raw);
  const request = validateCveIntake(json, requestTraceId);

  writeAgentLog('request.cve.validated', {
    traceId: requestTraceId,
    cveId: request.cveId,
    targetAsset: request.targetAsset,
    pocSummaryChars: request.pocSummary.length
  });

  const scenarioResult = await enrichAnalysis(MockBuilder.build(
    'ACUTE_0DAY_CVE_INTAKE',
    ScenarioMode.POSITIVE,
    request.targetAsset,
    request.decision
  ), requestTraceId);
  const finalConclusion = toHumanReadableConclusion(scenarioResult);

  const severity = scenarioResult.interactions.reduce((max, interaction) => {
    return interaction.risk.score > max ? interaction.risk.score : max;
  }, 0);

  const requiresApproval = severity >= 85;

  writeAgentLog('request.cve.completed', {
    traceId: requestTraceId,
    severity,
    requiresApproval,
    analysisSource: scenarioResult.analysis?.source,
    analysisModel: scenarioResult.analysis?.model,
    fallback: scenarioResult.analysis?.fallback === true,
    finalVerdict: finalConclusion.verdict,
    elapsedMs: Date.now() - startedAt
  });

  sendJson(res, 200, {
    scenarioResult: {
      ...scenarioResult,
      final_conclusion: finalConclusion
    },
    intake: {
      cveId: request.cveId,
      pocSummary: request.pocSummary,
      requiresApproval,
      decisionRequiredBecause: requiresApproval
        ? 'Risk score >= 85 requires explicit approval before blocking'
        : 'Risk score below threshold'
    }
  });
}

type StreamEventType = 'thought' | 'action' | 'progress' | 'evidence' | 'complete';

interface StreamEvent {
  id: string;
  type: StreamEventType;
  timestamp: string;
  traceId: string;
  data: Record<string, unknown>;
}

function parseQueryRequest(url: URL, requestTraceId: string): ScenarioPayloadRequest {
  const scenarioId = url.searchParams.get('scenarioId');
  const mode = url.searchParams.get('mode');
  const targetAsset = url.searchParams.get('targetAsset');
  const decision = url.searchParams.get('decision');

  return validateRequest({
    scenarioId,
    mode,
    targetAsset: targetAsset ?? undefined,
    decision: decision ?? undefined
  }, requestTraceId);
}

function createStreamEvent(
  traceId: string,
  index: number,
  type: StreamEventType,
  data: Record<string, unknown>
): StreamEvent {
  return {
    id: `${traceId}-${index}`,
    type,
    timestamp: new Date().toISOString(),
    traceId,
    data
  };
}

interface BuildStreamEventsOptions {
  includeComplete?: boolean;
  progressMax?: number;
}

function buildCompleteStreamEventData(result: ScenarioResult): Record<string, unknown> {
  const finalConclusion = toHumanReadableConclusion(result);
  const conclusionText = finalConclusion.explanation.trim();
  
  return {
    summary: result.summary,
    approvalGate: result.approvalGate,
    scenarioId: result.scenarioId,
    mode: result.mode,
    targetAsset: result.targetAsset,
    interactionsCount: result.interactions.length,
    analysis: result.analysis,
    final_conclusion: finalConclusion,
    final_conclusion_text: conclusionText
  };
}

function buildCompleteStreamEvent(
  traceId: string,
  index: number,
  result: ScenarioResult
): StreamEvent {
  return createStreamEvent(traceId, index, 'complete', buildCompleteStreamEventData(result));
}

function buildStreamEvents(
  request: ScenarioPayloadRequest,
  result: ReturnType<typeof MockBuilder.build>,
  options: BuildStreamEventsOptions = {}
): StreamEvent[] {
  const includeComplete = options.includeComplete ?? true;
  const progressMax = clamp(options.progressMax ?? 100, 1, 100);
  const traceId = result.interactions[0]?.trace.traceId ?? `trace-${Date.now().toString(16)}`;
  const events: StreamEvent[] = [
    createStreamEvent(traceId, 0, 'thought', {
      agent: 'flow-coordinator',
      message: `Analyzing scenario ${request.scenarioId} for ${request.targetAsset ?? result.targetAsset}`,
      scenarioId: request.scenarioId,
      mode: request.mode
    })
  ];

  result.interactions.forEach((interaction, index) => {
    const offset = index * 3;
    const progress = clamp(Math.round(((index + 1) / result.interactions.length) * progressMax), 0, progressMax);

    events.push(createStreamEvent(traceId, offset + 1, 'action', {
      source: interaction.metadata.source,
      message: `Pulling ${interaction.metadata.source} evidence and correlating indicators`,
      taskId: interaction.metadata.queryContext.taskId,
      phase: interaction.status.phase
    }));

    events.push(createStreamEvent(traceId, offset + 2, 'evidence', {
      source: interaction.metadata.source,
      state: interaction.status.state,
      riskLevel: interaction.risk.level,
      riskScore: interaction.risk.score,
      visualHint: interaction.visual_hint,
      interaction
    }));

    events.push(createStreamEvent(traceId, offset + 3, 'progress', {
      value: progress,
      phase: interaction.status.phase,
      message: `${interaction.metadata.source} correlation completed`
    }));
  });

  if (includeComplete) {
    events.push(buildCompleteStreamEvent(traceId, events.length, result));
  }

  return events;
}

function mapCaseRunEventToStreamType(stage: CaseRunEvent['stage']): StreamEventType {
  if (stage === 'tool.call.started' || stage === 'agent.started' || stage === 'action.proposed') {
    return 'action';
  }

  if (stage === 'evidence.added') {
    return 'evidence';
  }

  if (stage === 'run.started' || stage === 'tool.selection') {
    return 'thought';
  }

  if (stage === 'approval.pending' || stage === 'approval.decided') {
    return 'progress';
  }

  return 'progress';
}

interface MergeCaseRunEventsOptions {
  progressMax?: number;
}

function mergeCaseRunEventsIntoStream(
  baseEvents: StreamEvent[],
  caseRunEvents: CaseRunEvent[],
  options: MergeCaseRunEventsOptions = {}
): StreamEvent[] {
  if (caseRunEvents.length === 0) {
    return baseEvents;
  }

  const progressMax = clamp(options.progressMax ?? 100, 1, 100);
  const finalComplete = baseEvents[baseEvents.length - 1];
  const prefix = finalComplete?.type === 'complete' ? baseEvents.slice(0, -1) : [...baseEvents];
  const traceId = finalComplete?.traceId ?? baseEvents[0]?.traceId ?? `trace-${Date.now().toString(16)}`;
  let nextIndex = prefix.length;
  const totalDynamic = caseRunEvents.length;

  const dynamicEvents = caseRunEvents.map((event, dynamicIndex) => {
    const type = mapCaseRunEventToStreamType(event.stage);
    const progressValue = clamp(Math.round(((dynamicIndex + 1) / totalDynamic) * progressMax), 0, progressMax);

    const data: Record<string, unknown> = {
      agent: event.agentId,
      trace: {
        stage: event.stage,
        spanId: event.spanId,
        parentSpanId: event.parentSpanId,
        traceId: event.traceId
      },
      ...event.payload
    };

    if (type === 'thought' && data.message === undefined) {
      data.message = `Dynamic planner step: ${event.stage}`;
    }

    if (type === 'action' && data.message === undefined) {
      data.message = `Executing dynamic step: ${event.stage}`;
    }

    if (type === 'progress') {
      if (data.message === undefined) {
        data.message = `Dynamic progress: ${event.stage}`;
      }
      data.value = typeof data.value === 'number'
        ? clamp(data.value, 0, progressMax)
        : progressValue;
    }

    if (type === 'evidence') {
      data.message = typeof data.message === 'string' ? data.message : 'Dynamic evidence collected';
      data.visualHint = data.visualHint ?? {
        renderType: 'LOG_STREAM',
        animation: 'NONE',
        description: 'Dynamic evidence event'
      };
    }

    const streamEvent = createStreamEvent(traceId, nextIndex, type, data);
    nextIndex += 1;
    return streamEvent;
  });

  return finalComplete?.type === 'complete'
    ? [...prefix, ...dynamicEvents, createStreamEvent(traceId, nextIndex, 'complete', finalComplete.data)]
    : [...prefix, ...dynamicEvents];
}

function writeStreamEvent(res: ServerResponse, event: StreamEvent): void {
  res.write(`id: ${event.id}\n`);
  res.write(`event: ${event.type}\n`);
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

async function handleScenarioStream(url: URL, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const requestTraceId = createRequestTraceId();
  const startedAt = Date.now();
  writeAgentLog('request.stream.begin', {
    traceId: requestTraceId,
    route: '/api/mock/scenario/stream'
  });

  const request = parseQueryRequest(url, requestTraceId);

  writeAgentLog('request.stream.validated', {
    traceId: requestTraceId,
    scenarioId: request.scenarioId,
    mode: request.mode,
    targetAsset: request.targetAsset
  });

  const caseRun = runScenarioCase({
    scenarioId: request.scenarioId,
    mode: request.mode,
    targetAsset: request.targetAsset,
    decision: request.decision
  }, requestTraceId);
  const streamTraceId = caseRun.result.interactions[0]?.trace.traceId ?? requestTraceId;
  const preAnalysisBaseEvents = buildStreamEvents(request, caseRun.result, {
    includeComplete: false,
    progressMax: 92
  });
  const preAnalysisEvents = mergeCaseRunEventsIntoStream(preAnalysisBaseEvents, caseRun.events, {
    progressMax: 92
  });

  caseRun.events.forEach((event, index) => {
    writeAgentLog('case.run.event', {
      traceId: requestTraceId,
      index,
      eventStage: event.stage,
      agentId: event.agentId,
      spanId: event.spanId,
      parentSpanId: event.parentSpanId,
      payload: event.payload
    });
  });

  writeAgentLog('request.stream.events.ready', {
    traceId: requestTraceId,
    queuedEvents: preAnalysisEvents.length,
    baseEvents: preAnalysisBaseEvents.length,
    dynamicEvents: caseRun.events.length,
    analysisPending: true,
    dynamicPath: caseRun.events.length > 0
  });

  res.statusCode = 200;
  res.setHeader('content-type', 'text/event-stream; charset=utf-8');
  res.setHeader('cache-control', 'no-cache, no-transform');
  res.setHeader('connection', 'keep-alive');
  res.setHeader('x-accel-buffering', 'no');

  let preAnalysisIndex = 0;
  let generatedEventIndex = preAnalysisEvents.length;
  let sentEvents = 0;
  let closed = false;
  let sendTimer: TimerHandle | undefined;
  let analysisHeartbeatTimer: TimerHandle | undefined;
  let completionStarted = false;
  let analysisPhaseActive = false;
  let lastAnalysisChunkSentAt = 0;
  let latestAnalysisText = '';

  const emitGeneratedEvent = (type: StreamEventType, data: Record<string, unknown>): void => {
    if (closed) {
      return;
    }

    writeStreamEvent(res, createStreamEvent(streamTraceId, generatedEventIndex, type, data));
    generatedEventIndex += 1;
    sentEvents += 1;
  };

  const tryEmitAnalysisChunk = (force: boolean): void => {
    if (!analysisPhaseActive || closed || latestAnalysisText.trim().length === 0) {
      return;
    }

    const now = Date.now();
    if (!force && now - lastAnalysisChunkSentAt < 120) {
      return;
    }

    lastAnalysisChunkSentAt = now;
    emitGeneratedEvent('action', {
      source: 'analysis-agent',
      phase: 'ASSESS',
      streamChannel: 'analysis',
      partialText: latestAnalysisText,
      message: latestAnalysisText
    });
  };

  const analysisPromise = enrichAnalysis(caseRun.result, requestTraceId, {
    onModelStreamChunk: (chunk) => {
      latestAnalysisText = chunk.text;
      tryEmitAnalysisChunk(false);
    }
  });
  void analysisPromise.catch(() => undefined);

  const clearTimers = (): void => {
    if (sendTimer !== undefined) {
      clearTimeout(sendTimer);
      sendTimer = undefined;
    }

    if (analysisHeartbeatTimer !== undefined) {
      clearTimeout(analysisHeartbeatTimer);
      analysisHeartbeatTimer = undefined;
    }
  };

  req.on('close', () => {
    closed = true;
    clearTimers();

    writeAgentLog('request.stream.closed', {
      traceId: requestTraceId,
      sentEvents,
      elapsedMs: Date.now() - startedAt
    });
  });

  const sendAnalysisHeartbeat = (): void => {
    if (closed) {
      return;
    }

    emitGeneratedEvent('progress', {
      value: 96,
      phase: 'ANALYSIS',
      message: '正在生成最终研判摘要与建议动作...'
    });
    analysisHeartbeatTimer = setTimeout(sendAnalysisHeartbeat, 900);
  };

  const completeStream = async (): Promise<void> => {
    if (closed) {
      return;
    }

    analysisPhaseActive = true;
    emitGeneratedEvent('action', {
      agent: 'analysis-agent',
      phase: 'ASSESS',
      streamChannel: 'analysis',
      message: '开始生成最终模型分析与收敛结论'
    });

    analysisHeartbeatTimer = setTimeout(sendAnalysisHeartbeat, 500);

    let enrichedResult: ScenarioResult;
    try {
      enrichedResult = await analysisPromise;
    } catch (error) {
      const fallbackCode = error instanceof HttpError ? error.code : 'AI_ANALYSIS_ERROR';
      const fallbackAnalysis = buildMockFallbackAnalysis(caseRun.result);
      enrichedResult = {
        ...caseRun.result,
        analysis: {
          ...fallbackAnalysis,
          fallback: true,
          errorCode: fallbackCode
        }
      };

      writeAgentLog('request.stream.analysis.fallback', {
        traceId: requestTraceId,
        errorCode: fallbackCode
      });
    }

    if (analysisHeartbeatTimer !== undefined) {
      clearTimeout(analysisHeartbeatTimer);
      analysisHeartbeatTimer = undefined;
    }

    if (closed) {
      return;
    }

    if (enrichedResult.analysis?.text !== undefined && enrichedResult.analysis.text.trim().length > 0) {
      latestAnalysisText = enrichedResult.analysis.text;
      tryEmitAnalysisChunk(true);
    }

    writeAgentLog('request.stream.analysis.ready', {
      traceId: requestTraceId,
      analysisSource: enrichedResult.analysis?.source,
      analysisModel: enrichedResult.analysis?.model,
      fallback: enrichedResult.analysis?.fallback === true
    });

    emitGeneratedEvent('progress', {
      value: 99,
      phase: 'FINALIZE',
      message: '分析完成，正在输出最终结论'
    });

    emitGeneratedEvent('complete', buildCompleteStreamEventData(enrichedResult));
    res.end();

    writeAgentLog('request.stream.completed', {
      traceId: requestTraceId,
      sentEvents,
      elapsedMs: Date.now() - startedAt,
      analysisSource: enrichedResult.analysis?.source,
      analysisModel: enrichedResult.analysis?.model,
      fallback: enrichedResult.analysis?.fallback === true,
      dynamicPath: caseRun.events.length > 0
    });
  };

  const sendNext = (): void => {
    if (closed) {
      return;
    }

    if (preAnalysisIndex >= preAnalysisEvents.length) {
      if (!completionStarted) {
        completionStarted = true;
        void completeStream();
      }
      return;
    }

    if (preAnalysisIndex === 0 || preAnalysisIndex === preAnalysisEvents.length - 1) {
      writeAgentLog('request.stream.event', {
        traceId: requestTraceId,
        eventIndex: preAnalysisIndex,
        eventType: preAnalysisEvents[preAnalysisIndex]?.type
      });
    }

    writeStreamEvent(res, preAnalysisEvents[preAnalysisIndex]);
    preAnalysisIndex += 1;
    sentEvents += 1;
    sendTimer = setTimeout(sendNext, 140);
  };

  sendNext();
}

function handleNotFound(res: ServerResponse): void {
  const payload: ErrorResponse = {
    code: 'NOT_FOUND',
    message: 'Route not found'
  };
  sendJson(res, 404, payload);
}

function handleError(res: ServerResponse, error: unknown): void {
  writeAgentLog('request.error', {
    code: error instanceof HttpError ? error.code : 'INTERNAL_ERROR',
    message: error instanceof Error ? error.message : 'Unexpected server error'
  });
  if (error instanceof HttpError) {
    const payload: ErrorResponse = {
      code: error.code,
      message: error.message
    };
    sendJson(res, error.statusCode, payload);
    return;
  }

  const payload: ErrorResponse = {
    code: 'INTERNAL_ERROR',
    message: 'Unexpected server error'
  };
  sendJson(res, 500, payload);
}

export interface MockServerOptions {
  host?: string;
  port?: number;
}

export function startMockServer(options: MockServerOptions = {}): Server {
  const host = options.host ?? '0.0.0.0';
  const port = options.port ?? 3000;

  const server = createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    const route = req.url ?? '/';
    writeAgentLog('request.incoming', {
      method,
      route
    });

    try {
      const url = new URL(route, `http://${req.headers.host ?? 'localhost'}`);

      if (method === 'GET' && url.pathname === '/healthz') {
        sendJson(res, 200, { status: 'ok' });
        writeAgentLog('request.healthz.completed', { statusCode: 200 });
        return;
      }

      if (method === 'POST' && url.pathname === '/api/mock/scenario/payload') {
        await handleScenarioPayload(req, res);
        return;
      }

      if (method === 'POST' && url.pathname === '/api/mock/cve/intake') {
        await handleCveIntake(req, res);
        return;
      }

      if (method === 'GET' && url.pathname === '/api/mock/scenario/stream') {
        await handleScenarioStream(url, req, res);
        return;
      }

      handleNotFound(res);
    } catch (error) {
      handleError(res, error);
    }
  });

  server.listen(port, host);
  return server;
}
