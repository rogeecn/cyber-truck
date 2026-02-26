import { MockBuilder } from './builder/mock-builder';
import { getGenkitHandle, getLastGenkitLoadErrorMessage } from './genkit';
import { CaseRunEvent, runScenarioCase } from './runtime/case-run';
import {
  ApprovalDecision,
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

function parsePositiveInteger(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? '', 10);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }

  return fallback;
}

const ANALYSIS_TIMEOUT_MS = parsePositiveInteger(process.env.AI_ANALYSIS_TIMEOUT_MS, 60000);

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

async function generateModelAnalysis(
  result: ScenarioResult,
  requestTraceId: string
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

  try {
    const response = await withTimeout(
      genkit.generate({
        model: genkit.model,
        prompt,
        config: {
          temperature: 0.2
        }
      }),
      ANALYSIS_TIMEOUT_MS,
      'AI_ANALYSIS_TIMEOUT'
    );

    const text = response.text?.trim();
    if (typeof text !== 'string' || text.length === 0) {
      throw new HttpError(502, 'AI_ANALYSIS_EMPTY', 'AI analysis returned empty text');
    }

    writeAgentLog('analysis.model.success', {
      traceId: requestTraceId,
      provider,
      model: RESOLVED_MODEL_ID,
      latencyMs: Date.now() - startedAt,
      promptChars: prompt.length,
      responseChars: text.length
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

function buildMockFallbackAnalysis(result: ScenarioResult): ScenarioAnalysis {
  return result.analysis ?? {
    source: 'MOCK',
    model: 'rule-engine:mock-summary-v1',
    text: result.summary,
    generatedAt: new Date().toISOString()
  };
}

function toHumanReadableConclusion(result: ScenarioResult): FinalConclusion {
  const maxRisk = result.interactions.reduce((max, interaction) => {
    return interaction.risk.score > max ? interaction.risk.score : max;
  }, 0);

  const topSource = result.interactions[0]?.metadata.source ?? 'UNKNOWN';
  const approvalStatus = result.approvalGate.status;
  const action = result.approvalGate.action;
  const modelSource = result.analysis?.source ?? 'MOCK';

  const verdict: FinalConclusion['verdict'] = maxRisk >= 85
    ? 'HIGH_RISK'
    : maxRisk >= 60
      ? 'MEDIUM_RISK'
      : maxRisk >= 30
        ? 'LOW_RISK'
        : 'NEEDS_REVIEW';

  const summary = `最高风险 ${maxRisk}，主证据源 ${topSource}，审批状态 ${approvalStatus}`;
  const explanation = [
    `系统先基于 ${result.interactions.length} 个证据节点完成关联分析，当前最高风险分为 ${maxRisk}。`,
    `主导证据来自 ${topSource}，建议动作为 ${action}。`,
    `当前审批状态为 ${approvalStatus}，原因：${result.approvalGate.reason}。`,
    `分析文本来源为 ${modelSource}，其中结构化证据与风险分由后端编排流程生成。`
  ].join(' ');

  return {
    summary,
    explanation,
    verdict
  };
}

async function enrichAnalysis(result: ScenarioResult, requestTraceId: string): Promise<ScenarioResult> {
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
    const analysis = await generateModelAnalysis(result, requestTraceId);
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

function buildStreamEvents(
  request: ScenarioPayloadRequest,
  result: ReturnType<typeof MockBuilder.build>
): StreamEvent[] {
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
    const progress = Math.round(((index + 1) / result.interactions.length) * 100);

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

  events.push(createStreamEvent(traceId, events.length, 'complete', {
    summary: result.summary,
    approvalGate: result.approvalGate,
    scenarioId: result.scenarioId,
    mode: result.mode,
    targetAsset: result.targetAsset,
    interactionsCount: result.interactions.length,
    analysis: result.analysis,
    final_conclusion: toHumanReadableConclusion(result)
  }));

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

function mergeCaseRunEventsIntoStream(baseEvents: StreamEvent[], caseRunEvents: CaseRunEvent[]): StreamEvent[] {
  if (caseRunEvents.length === 0) {
    return baseEvents;
  }

  const finalComplete = baseEvents[baseEvents.length - 1];
  const prefix = finalComplete?.type === 'complete' ? baseEvents.slice(0, -1) : [...baseEvents];
  const traceId = finalComplete?.traceId ?? baseEvents[0]?.traceId ?? `trace-${Date.now().toString(16)}`;
  let nextIndex = prefix.length;
  const totalDynamic = caseRunEvents.length;

  const dynamicEvents = caseRunEvents.map((event, dynamicIndex) => {
    const type = mapCaseRunEventToStreamType(event.stage);
    const progressValue = Math.round(((dynamicIndex + 1) / totalDynamic) * 100);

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
      data.value = typeof data.value === 'number' ? data.value : progressValue;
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

  const result = await enrichAnalysis(caseRun.result, requestTraceId);
  const baseEvents = buildStreamEvents(request, result);
  const events = mergeCaseRunEventsIntoStream(baseEvents, caseRun.events);

  writeAgentLog('request.stream.events.ready', {
    traceId: requestTraceId,
    events: events.length,
    baseEvents: baseEvents.length,
    dynamicEvents: caseRun.events.length,
    analysisSource: result.analysis?.source,
    analysisModel: result.analysis?.model,
    fallback: result.analysis?.fallback === true,
    dynamicPath: caseRun.events.length > 0
  });

  res.statusCode = 200;
  res.setHeader('content-type', 'text/event-stream; charset=utf-8');
  res.setHeader('cache-control', 'no-cache, no-transform');
  res.setHeader('connection', 'keep-alive');
  res.setHeader('x-accel-buffering', 'no');

  let eventIndex = 0;
  let closed = false;
  let timer: TimerHandle | undefined;

  req.on('close', () => {
    closed = true;
    if (timer !== undefined) {
      clearTimeout(timer);
    }

    writeAgentLog('request.stream.closed', {
      traceId: requestTraceId,
      sentEvents: eventIndex,
      elapsedMs: Date.now() - startedAt
    });
  });

  const sendNext = (): void => {
    if (closed) {
      return;
    }

    if (eventIndex >= events.length) {
      res.end();
      writeAgentLog('request.stream.completed', {
        traceId: requestTraceId,
        sentEvents: eventIndex,
        elapsedMs: Date.now() - startedAt
      });
      return;
    }

    if (eventIndex === 0 || eventIndex === events.length - 1) {
      writeAgentLog('request.stream.event', {
        traceId: requestTraceId,
        eventIndex,
        eventType: events[eventIndex]?.type
      });
    }

    writeStreamEvent(res, events[eventIndex]);
    eventIndex += 1;
    timer = setTimeout(sendNext, 250);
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
