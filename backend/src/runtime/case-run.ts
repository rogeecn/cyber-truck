import { MockBuilder } from '../builder/mock-builder';
import { buildTelemetryInteraction, TelemetrySourceId } from '../mocks/source-registry';
import { appendUniqueSources, getScenarioSourcePlan } from './scenario-source-plan';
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

interface PlannedToolCall {
  tool: TelemetrySourceId;
  query: ToolQuery;
  reason: string;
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
  toolName: TelemetrySourceId,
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

  const baseInteraction = buildTelemetryInteraction(toolName, config);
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

function buildPlannedCall(sourceId: TelemetrySourceId, scenarioId: ScenarioId, mode: ScenarioMode): PlannedToolCall {
  if (sourceId === 'NDR') {
    return {
      tool: sourceId,
      reason: 'Start with network telemetry to detect ingress/egress anomalies quickly',
      query: {
        timeWindow: '15m',
        limit: 50,
        pivot: 'asset',
        reason: 'Narrow-window network telemetry baseline check'
      }
    };
  }

  if (sourceId === 'EDR') {
    return {
      tool: sourceId,
      reason: 'Correlate host runtime behavior with network/policy evidence',
      query: {
        timeWindow: '15m',
        limit: 25,
        pivot: 'process',
        reason: 'Host process lineage validation'
      }
    };
  }

  if (sourceId === 'NGFW') {
    return {
      tool: sourceId,
      reason: 'Validate perimeter policy exposure and enforcement state',
      query: {
        timeWindow: '1h',
        limit: 30,
        pivot: 'policy',
        reason: 'Perimeter policy and rule-hit inspection'
      }
    };
  }

  if (sourceId === 'SURVEY') {
    return {
      tool: sourceId,
      reason: 'Assess exploitability baseline and vulnerability posture',
      query: {
        timeWindow: '1h',
        limit: 20,
        pivot: 'asset',
        reason: 'Vulnerability and exposure baseline collection'
      }
    };
  }

  if (sourceId === 'DNS') {
    return {
      tool: sourceId,
      reason: 'Add DNS beaconing and domain anomaly correlation signal',
      query: {
        timeWindow: '15m',
        limit: 40,
        pivot: 'asset',
        reason: 'Correlate suspicious DNS patterns with attack chain'
      }
    };
  }

  if (sourceId === 'IAM') {
    return {
      tool: sourceId,
      reason: 'Inspect identity behavior and privilege misuse indicators',
      query: {
        timeWindow: '1h',
        limit: 20,
        pivot: 'asset',
        reason: 'Identity privilege and policy drift check'
      }
    };
  }

  return {
    tool: sourceId,
    reason: 'Correlate observed indicators with external threat intelligence context',
    query: {
      timeWindow: '1h',
      limit: 15,
      pivot: 'asset',
      reason: 'Threat-intel confidence amplification and campaign mapping'
    }
  };
}

function planDynamicToolSequence(
  scenarioId: ScenarioId,
  mode: ScenarioMode,
  dynamicBaseSources: TelemetrySourceId[]
): PlannedToolCall[] {
  const basePlan = getScenarioSourcePlan(scenarioId);
  const mergedSources = appendUniqueSources(basePlan, dynamicBaseSources);

  const prioritized = mode === ScenarioMode.POSITIVE
    ? mergedSources
    : mergedSources.filter((sourceId) => sourceId !== 'THREAT_INTEL');

  return prioritized.map((sourceId) => buildPlannedCall(sourceId, scenarioId, mode));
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
        ? 'Potential active exploitation path with multi-source corroboration'
        : 'Likely benign path that still requires multi-dimensional validation'
    }
  });

  const plannedCalls = planDynamicToolSequence(request.scenarioId, request.mode, ['DNS', 'IAM', 'THREAT_INTEL']);

  recorder.push({
    stage: 'agent.completed',
    traceId,
    agentId: 'triage-agent',
    spanId: triageSpan,
    parentSpanId: orchestratorSpan,
    payload: {
      selectedNextPivot: plannedCalls[0]?.tool ?? 'N/A',
      plannedSources: plannedCalls.map((item) => item.tool)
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
      evidenceGap: 'Need cross-domain corroboration across network, host, policy, identity, DNS, and intel signals'
    }
  });

  const interactions: UnifiedInteractionResponse[] = [];

  for (const plannedCall of plannedCalls) {
    recorder.push({
      stage: 'tool.selection',
      traceId,
      agentId: 'evidence-collector-agent',
      spanId: collectorSpan,
      parentSpanId: orchestratorSpan,
      payload: {
        selectedTool: plannedCall.tool,
        query: plannedCall.query,
        reason: plannedCall.reason
      }
    });

    const outcome = collectTool(
      plannedCall.tool,
      config,
      plannedCall.query,
      traceId,
      'evidence-collector-agent',
      collectorSpan,
      recorder,
      taskId
    );

    interactions.push(outcome.interaction);
  }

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

function maybeBuildDynamicResult(request: ScenarioRunRequest, traceId: string, recorder: EventRecorder): ScenarioResult | null {
  if (
    request.scenarioId !== 'ACUTE_0DAY_BLOCK'
    && request.scenarioId !== 'ACUTE_0DAY_PENDING_APPROVAL'
    && request.scenarioId !== 'SYSTEM_VULN_CHECK'
    && request.scenarioId !== 'ACUTE_0DAY_CVE_INTAKE'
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
        ? 'Combined vulnerability, host runtime, policy, identity, DNS, and intel evidence after dynamic pivots'
        : 'Combined network, host, perimeter, identity, DNS, and intel evidence after dynamic pivots'
    }
  });

  if (request.scenarioId === 'ACUTE_0DAY_PENDING_APPROVAL' || request.scenarioId === 'ACUTE_0DAY_CVE_INTAKE') {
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
