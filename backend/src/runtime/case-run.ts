import { MockBuilder } from '../builder/mock-builder';
import { getEDRInteraction } from '../mocks/edr';
import { getNDRInteraction } from '../mocks/ndr';
import { getNGFWInteraction } from '../mocks/ngfw';
import { getSurveyInteraction } from '../mocks/survey';
import {
  ApprovalDecision,
  MockScenarioConfig,
  ScenarioId,
  ScenarioMode,
  ScenarioResult,
  UnifiedInteractionResponse
} from '../types/unified-contract';

export type CaseRunStage =
  | 'run.started'
  | 'agent.started'
  | 'agent.completed'
  | 'tool.call.started'
  | 'tool.call.completed'
  | 'tool.selection'
  | 'evidence.added'
  | 'risk.updated'
  | 'approval.pending'
  | 'approval.decided'
  | 'action.proposed'
  | 'run.completed';

export interface CaseRunEvent {
  stage: CaseRunStage;
  traceId: string;
  agentId?: string;
  spanId?: string;
  parentSpanId?: string;
  payload: Record<string, unknown>;
}

export interface ScenarioRunRequest {
  scenarioId: ScenarioId;
  mode: ScenarioMode;
  targetAsset?: string;
  decision?: ApprovalDecision;
}

export interface ScenarioRunResult {
  result: ScenarioResult;
  events: CaseRunEvent[];
}

interface ToolQuery {
  timeWindow: '15m' | '1h';
  limit: number;
  pivot?: 'asset' | 'process' | 'policy';
  reason: string;
}

interface ToolCallOutcome {
  interaction: UnifiedInteractionResponse;
  query: ToolQuery;
  latencyMs: number;
}

interface EventRecorder {
  push(event: CaseRunEvent): void;
}

function pseudoLatency(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 33 + seed.charCodeAt(i)) >>> 0;
  }

  return 40 + (hash % 90);
}

function makeSpanId(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  return Math.abs(hash >>> 0).toString(16).padStart(8, '0');
}

function withQueryParams(
  interaction: UnifiedInteractionResponse,
  query: ToolQuery,
  requesterAgentId: string,
  taskId: string
): UnifiedInteractionResponse {
  return {
    ...interaction,
    metadata: {
      ...interaction.metadata,
      queryContext: {
        ...interaction.metadata.queryContext,
        requesterAgentId,
        taskId,
        params: {
          ...interaction.metadata.queryContext.params,
          time_window: query.timeWindow,
          limit: query.limit,
          pivot: query.pivot,
          query_reason: query.reason
        }
      }
    }
  };
}

function collectTool(
  toolName: 'NDR' | 'EDR' | 'NGFW' | 'SURVEY',
  config: MockScenarioConfig,
  query: ToolQuery,
  traceId: string,
  agentId: string,
  parentSpanId: string,
  recorder: EventRecorder,
  taskId: string
): ToolCallOutcome {
  const spanId = makeSpanId(`${traceId}:${toolName}:${agentId}:${query.timeWindow}:${query.limit}:${query.pivot ?? 'none'}`);
  recorder.push({
    stage: 'tool.call.started',
    traceId,
    agentId,
    spanId,
    parentSpanId,
    payload: {
      tool: toolName,
      query
    }
  });

  const baseInteraction = toolName === 'NDR'
    ? getNDRInteraction(config)
    : toolName === 'EDR'
      ? getEDRInteraction(config)
      : toolName === 'NGFW'
        ? getNGFWInteraction(config)
        : getSurveyInteraction(config);

  const interaction = withQueryParams(baseInteraction, query, agentId, taskId);
  const latencyMs = pseudoLatency(`${traceId}:${toolName}:${query.reason}`);

  recorder.push({
    stage: 'tool.call.completed',
    traceId,
    agentId,
    spanId,
    parentSpanId,
    payload: {
      tool: toolName,
      query,
      latencyMs,
      recordsFetched: 1,
      riskScore: interaction.risk.score,
      riskLevel: interaction.risk.level,
      state: interaction.status.state
    }
  });

  recorder.push({
    stage: 'evidence.added',
    traceId,
    agentId,
    spanId,
    parentSpanId,
    payload: {
      tool: toolName,
      source: interaction.metadata.source,
      evidenceType: interaction.evidence.type,
      subject: interaction.evidence.subject.id,
      riskScore: interaction.risk.score,
      confidence: interaction.risk.confidence
    }
  });

  return { interaction, query, latencyMs };
}

function maxRisk(interactions: UnifiedInteractionResponse[]): number {
  return interactions.reduce((max, item) => (item.risk.score > max ? item.risk.score : max), 0);
}

function chooseSecondTool(
  scenarioId: ScenarioId,
  ndr: UnifiedInteractionResponse,
  mode: ScenarioMode
): { tool: 'EDR' | 'SURVEY'; query: ToolQuery; reason: string } {
  if (
    (scenarioId === 'ACUTE_0DAY_BLOCK' || scenarioId === 'ACUTE_0DAY_PENDING_APPROVAL')
    && mode === ScenarioMode.POSITIVE
    && ndr.risk.score >= 90
  ) {
    return {
      tool: 'EDR',
      reason: 'NDR high-confidence exfil signal requires host/process pivot',
      query: {
        timeWindow: '15m',
        limit: 20,
        pivot: 'process',
        reason: 'Pivot from network IOC to host process lineage'
      }
    };
  }

  return {
    tool: 'SURVEY',
    reason: 'NDR signal weak or absent; widen context with exposure/vulnerability posture',
    query: {
      timeWindow: '1h',
      limit: 10,
      pivot: 'asset',
      reason: 'Check asset exposure and exploitability before host pivot'
    }
  };
}

function buildAcuteScenarioInteractions(
  request: Required<Pick<ScenarioRunRequest, 'scenarioId' | 'mode' | 'targetAsset'>> & Pick<ScenarioRunRequest, 'decision'>,
  traceId: string,
  recorder: EventRecorder,
  orchestratorSpan: string,
  taskId: string
): UnifiedInteractionResponse[] {
  const config: MockScenarioConfig = {
    scenarioId: request.scenarioId,
    mode: request.mode,
    targetAsset: request.targetAsset
  };

  const triageSpan = makeSpanId(`${traceId}:triage`);
  recorder.push({
    stage: 'agent.started',
    traceId,
    agentId: 'triage-agent',
    spanId: triageSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      hypothesis: request.mode === ScenarioMode.POSITIVE
        ? 'Potential active exploitation on target asset'
        : 'Likely benign validation path'
    }
  });

  const ndrQuery: ToolQuery = {
    timeWindow: '15m',
    limit: 50,
    pivot: 'asset',
    reason: 'Start with narrow-window network telemetry to confirm suspicious ingress/egress'
  };

  recorder.push({
    stage: 'tool.selection',
    traceId,
    agentId: 'triage-agent',
    spanId: triageSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      selectedTool: 'NDR',
      query: ndrQuery,
      reason: 'Network telemetry provides fastest confirmation for acute 0day containment cases'
    }
  });

  const ndrOutcome = collectTool('NDR', config, ndrQuery, traceId, 'triage-agent', triageSpan, recorder, taskId);

  recorder.push({
    stage: 'agent.completed',
    traceId,
    agentId: 'triage-agent',
    spanId: triageSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      selectedNextPivot: ndrOutcome.interaction.risk.score >= 90 ? 'EDR' : 'SURVEY',
      ndrRisk: ndrOutcome.interaction.risk.score
    }
  });

  const collectorSpan = makeSpanId(`${traceId}:collector`);
  recorder.push({
    stage: 'agent.started',
    traceId,
    agentId: 'evidence-collector-agent',
    spanId: collectorSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      evidenceGap: 'Need host or exposure corroboration to validate exploitability and blast radius'
    }
  });

  const secondDecision = chooseSecondTool(request.scenarioId, ndrOutcome.interaction, request.mode);
  recorder.push({
    stage: 'tool.selection',
    traceId,
    agentId: 'evidence-collector-agent',
    spanId: collectorSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      selectedTool: secondDecision.tool,
      query: secondDecision.query,
      reason: secondDecision.reason
    }
  });

  const secondOutcome = collectTool(
    secondDecision.tool,
    config,
    secondDecision.query,
    traceId,
    'evidence-collector-agent',
    collectorSpan,
    recorder,
    taskId
  );

  const thirdTool: 'NGFW' | 'EDR' = secondDecision.tool === 'EDR' ? 'NGFW' : 'EDR';
  const thirdQuery: ToolQuery = thirdTool === 'NGFW'
    ? {
        timeWindow: '15m',
        limit: 30,
        pivot: 'policy',
        reason: 'Validate perimeter control exposure after host compromise signal'
      }
    : {
        timeWindow: '15m',
        limit: 20,
        pivot: 'process',
        reason: 'Host pivot to corroborate vulnerability/exposure findings'
      };

  recorder.push({
    stage: 'tool.selection',
    traceId,
    agentId: 'evidence-collector-agent',
    spanId: collectorSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      selectedTool: thirdTool,
      query: thirdQuery,
      reason: thirdTool === 'NGFW'
        ? 'Need perimeter policy context before action recommendation'
        : 'Need host execution proof before action recommendation'
    }
  });

  const thirdOutcome = collectTool(thirdTool, config, thirdQuery, traceId, 'evidence-collector-agent', collectorSpan, recorder, taskId);

  const interactions = [ndrOutcome.interaction, secondOutcome.interaction, thirdOutcome.interaction];
  recorder.push({
    stage: 'agent.completed',
    traceId,
    agentId: 'evidence-collector-agent',
    spanId: collectorSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      collectedSources: interactions.map((item) => item.metadata.source),
      totalEvidenceItems: interactions.length,
      maxRisk: maxRisk(interactions)
    }
  });

  return interactions;
}

function buildSystemVulnCheckInteractions(
  request: Required<Pick<ScenarioRunRequest, 'scenarioId' | 'mode' | 'targetAsset'>> & Pick<ScenarioRunRequest, 'decision'>,
  traceId: string,
  recorder: EventRecorder,
  orchestratorSpan: string,
  taskId: string
): UnifiedInteractionResponse[] {
  const config: MockScenarioConfig = {
    scenarioId: request.scenarioId,
    mode: request.mode,
    targetAsset: request.targetAsset
  };

  const triageSpan = makeSpanId(`${traceId}:triage-vuln`);
  recorder.push({
    stage: 'agent.started',
    traceId,
    agentId: 'triage-agent',
    spanId: triageSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      hypothesis: request.mode === ScenarioMode.POSITIVE
        ? 'Potential exploitable vulnerability requires host validation before recommendation'
        : 'Likely low-risk vulnerability posture'
    }
  });

  const surveyQuery: ToolQuery = {
    timeWindow: '1h',
    limit: 25,
    pivot: 'asset',
    reason: 'Start from vulnerability mapping to confirm exploitability baseline'
  };

  recorder.push({
    stage: 'tool.selection',
    traceId,
    agentId: 'triage-agent',
    spanId: triageSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      selectedTool: 'SURVEY',
      query: surveyQuery,
      reason: 'Survey provides direct CVE exploitability and exposure posture'
    }
  });

  const surveyOutcome = collectTool('SURVEY', config, surveyQuery, traceId, 'triage-agent', triageSpan, recorder, taskId);

  recorder.push({
    stage: 'agent.completed',
    traceId,
    agentId: 'triage-agent',
    spanId: triageSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      selectedNextPivot: surveyOutcome.interaction.risk.score >= 85 ? 'EDR' : 'NGFW',
      surveyRisk: surveyOutcome.interaction.risk.score
    }
  });

  const collectorSpan = makeSpanId(`${traceId}:collector-vuln`);
  recorder.push({
    stage: 'agent.started',
    traceId,
    agentId: 'evidence-collector-agent',
    spanId: collectorSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      evidenceGap: 'Need host/runtime impact and policy exposure context for final recommendation'
    }
  });

  const secondTool: 'EDR' | 'NGFW' = surveyOutcome.interaction.risk.score >= 85 ? 'EDR' : 'NGFW';
  const secondQuery: ToolQuery = secondTool === 'EDR'
    ? {
        timeWindow: '15m',
        limit: 20,
        pivot: 'process',
        reason: 'Validate whether vulnerable service is actively abused on host runtime'
      }
    : {
        timeWindow: '1h',
        limit: 30,
        pivot: 'policy',
        reason: 'Assess whether firewall policy widens vulnerability blast radius'
      };

  recorder.push({
    stage: 'tool.selection',
    traceId,
    agentId: 'evidence-collector-agent',
    spanId: collectorSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      selectedTool: secondTool,
      query: secondQuery,
      reason: secondTool === 'EDR'
        ? 'High vulnerability risk requires host exploitation proof'
        : 'Lower vulnerability risk still needs policy exposure check'
    }
  });

  const secondOutcome = collectTool(
    secondTool,
    config,
    secondQuery,
    traceId,
    'evidence-collector-agent',
    collectorSpan,
    recorder,
    taskId
  );

  const thirdTool: 'NGFW' | 'EDR' = secondTool === 'EDR' ? 'NGFW' : 'EDR';
  const thirdQuery: ToolQuery = thirdTool === 'NGFW'
    ? {
        timeWindow: '1h',
        limit: 30,
        pivot: 'policy',
        reason: 'Complete blast-radius check from firewall policy perspective'
      }
    : {
        timeWindow: '15m',
        limit: 20,
        pivot: 'process',
        reason: 'Validate host impact after policy exposure signal'
      };

  recorder.push({
    stage: 'tool.selection',
    traceId,
    agentId: 'evidence-collector-agent',
    spanId: collectorSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      selectedTool: thirdTool,
      query: thirdQuery,
      reason: thirdTool === 'NGFW'
        ? 'Need final perimeter policy context before recommendation'
        : 'Need host-level corroboration before recommendation'
    }
  });

  const thirdOutcome = collectTool(thirdTool, config, thirdQuery, traceId, 'evidence-collector-agent', collectorSpan, recorder, taskId);

  const interactions = [surveyOutcome.interaction, secondOutcome.interaction, thirdOutcome.interaction];
  recorder.push({
    stage: 'agent.completed',
    traceId,
    agentId: 'evidence-collector-agent',
    spanId: collectorSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      collectedSources: interactions.map((item) => item.metadata.source),
      totalEvidenceItems: interactions.length,
      maxRisk: maxRisk(interactions)
    }
  });

  return interactions;
}

function buildDynamicInteractions(
  request: Required<Pick<ScenarioRunRequest, 'scenarioId' | 'mode' | 'targetAsset'>> & Pick<ScenarioRunRequest, 'decision'>,
  traceId: string,
  recorder: EventRecorder
): UnifiedInteractionResponse[] {
  const taskId = `task-dyn-${traceId.slice(-6)}`;
  const orchestratorSpan = makeSpanId(`${traceId}:case-run`);

  recorder.push({
    stage: 'run.started',
    traceId,
    agentId: 'case-run-orchestrator',
    spanId: orchestratorSpan,
    payload: {
      scenarioId: request.scenarioId,
      mode: request.mode,
      targetAsset: request.targetAsset
    }
  });

  if (request.scenarioId === 'SYSTEM_VULN_CHECK') {
    return buildSystemVulnCheckInteractions(request, traceId, recorder, orchestratorSpan, taskId);
  }

  return buildAcuteScenarioInteractions(request, traceId, recorder, orchestratorSpan, taskId);
}

function maybeBuildDynamicResult(request: ScenarioRunRequest, traceId: string, recorder: EventRecorder): ScenarioResult | null {
  if (
    request.scenarioId !== 'ACUTE_0DAY_BLOCK'
    && request.scenarioId !== 'ACUTE_0DAY_PENDING_APPROVAL'
    && request.scenarioId !== 'SYSTEM_VULN_CHECK'
  ) {
    return null;
  }

  const targetAsset = request.targetAsset ?? '10.10.10.5';
  const dynamicInteractions = buildDynamicInteractions(
    {
      scenarioId: request.scenarioId,
      mode: request.mode,
      targetAsset,
      decision: request.decision
    },
    traceId,
    recorder
  );

  const base = MockBuilder.build(request.scenarioId, request.mode, targetAsset, request.decision);
  const maxRiskScore = maxRisk(dynamicInteractions);

  const result: ScenarioResult = {
    ...base,
    interactions: dynamicInteractions,
    summary: `${base.summary}; dynamicPath=true; fetched=${dynamicInteractions.map((item) => item.metadata.source).join('>')}; maxRisk=${maxRiskScore}`
  };

  recorder.push({
    stage: 'risk.updated',
    traceId,
    agentId: 'risk-action-agent',
    spanId: makeSpanId(`${traceId}:risk-action`),
    payload: {
      maxRisk: maxRiskScore,
      confidence: Math.round((dynamicInteractions.reduce((sum, item) => sum + item.risk.confidence, 0) / dynamicInteractions.length) * 10) / 10,
      rationale: request.scenarioId === 'SYSTEM_VULN_CHECK'
        ? 'Combined vulnerability, host runtime, and perimeter evidence after dynamic pivots'
        : 'Combined network/host/perimeter evidence after dynamic pivots'
    }
  });

  if (request.scenarioId === 'ACUTE_0DAY_PENDING_APPROVAL') {
    if (result.approvalGate.status === 'PENDING') {
      recorder.push({
        stage: 'approval.pending',
        traceId,
        agentId: 'human-approval-gate',
        payload: {
          approvalRequired: result.approvalGate.required,
          approvalStatus: result.approvalGate.status,
          proposedAction: result.approvalGate.action,
          reason: result.approvalGate.reason,
          message: 'Waiting for human confirmation before containment action'
        }
      });
    } else if (result.approvalGate.status === 'APPROVED' || result.approvalGate.status === 'REJECTED') {
      recorder.push({
        stage: 'approval.decided',
        traceId,
        agentId: 'human-approval-gate',
        payload: {
          approvalRequired: result.approvalGate.required,
          approvalStatus: result.approvalGate.status,
          decision: result.approvalGate.status === 'APPROVED' ? 'APPROVE' : 'REJECT',
          resolvedAction: result.approvalGate.action,
          reason: result.approvalGate.reason,
          approver: result.approvalGate.approver,
          decidedAt: result.approvalGate.decidedAt,
          message: 'Human approval decision captured for containment workflow'
        }
      });
    }
  }

  recorder.push({
    stage: 'action.proposed',
    traceId,
    agentId: 'risk-action-agent',
    payload: {
      proposedAction: result.approvalGate.action,
      approvalRequired: result.approvalGate.required,
      approvalStatus: result.approvalGate.status,
      reason: result.approvalGate.reason
    }
  });

  recorder.push({
    stage: 'run.completed',
    traceId,
    agentId: 'case-run-orchestrator',
    payload: {
      interactions: result.interactions.length,
      approvalStatus: result.approvalGate.status,
      dynamicPath: true
    }
  });

  return result;
}

export function runScenarioCase(request: ScenarioRunRequest, traceId: string): ScenarioRunResult {
  const events: CaseRunEvent[] = [];
  const recorder: EventRecorder = {
    push(event) {
      events.push(event);
    }
  };

  const dynamicResult = maybeBuildDynamicResult(request, traceId, recorder);
  if (dynamicResult !== null) {
    return {
      result: dynamicResult,
      events
    };
  }

  return {
    result: MockBuilder.build(request.scenarioId, request.mode, request.targetAsset, request.decision),
    events
  };
}
