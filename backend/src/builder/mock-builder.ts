import {
  ApprovalDecision,
  ApprovalGate,
  ApprovalStatus,
  MockScenarioConfig,
  ScenarioAnalysis,
  ScenarioId,
  ScenarioMode,
  UnifiedInteractionResponse
} from '../types/unified-contract';
import { getEDRInteraction } from '../mocks/edr';
import { getNDRInteraction } from '../mocks/ndr';
import { getNGFWInteraction } from '../mocks/ngfw';
import { getSurveyInteraction } from '../mocks/survey';

export interface ScenarioResult {
  scenarioId: ScenarioId;
  mode: ScenarioMode;
  targetAsset: string;
  interactions: UnifiedInteractionResponse[];
  approvalGate: ApprovalGate;
  summary: string;
  analysis?: ScenarioAnalysis;
}

function summarize(
  mode: ScenarioMode,
  interactions: UnifiedInteractionResponse[],
  approvalGate: ApprovalGate
): string {
  const maxRisk = interactions.reduce((max, item) => (item.risk.score > max ? item.risk.score : max), 0);
  const state = mode === ScenarioMode.POSITIVE ? 'threat-confirmed' : 'benign-validated';
  return `${state}; interactions=${interactions.length}; maxRisk=${maxRisk}; approval=${approvalGate.status}`;
}

function buildMockAnalysis(
  scenarioId: ScenarioId,
  mode: ScenarioMode,
  targetAsset: string,
  interactions: UnifiedInteractionResponse[],
  approvalGate: ApprovalGate
): ScenarioAnalysis {
  const topRisks = [...interactions]
    .sort((left, right) => right.risk.score - left.risk.score)
    .slice(0, 2)
    .map((item) => `${item.metadata.source}:${item.risk.level}/${item.risk.score}`)
    .join(', ');

  const threatState = mode === ScenarioMode.POSITIVE ? 'elevated threat signals' : 'benign baseline signals';
  const recommendation = approvalGate.action === 'BLOCK'
    ? 'execute containment workflow'
    : approvalGate.action === 'OBSERVE'
      ? 'continue observation and require approver confirmation'
      : 'keep monitoring without active blocking';

  return {
    source: 'MOCK',
    model: 'rule-engine:mock-summary-v1',
    text: `Enterprise ops assessment for ${targetAsset}: ${threatState}; key evidence=${topRisks || 'none'}; recommended action=${recommendation}.`,
    generatedAt: new Date().toISOString(),
    confidence: mode === ScenarioMode.POSITIVE ? 0.82 : 0.7
  };
}

function getApprovalStatus(scenarioId: ScenarioId, mode: ScenarioMode): ApprovalStatus {
  if (mode === ScenarioMode.NEGATIVE) {
    return 'NOT_REQUIRED';
  }

  if (scenarioId === 'ACUTE_0DAY_PENDING_APPROVAL' || scenarioId === 'ACUTE_0DAY_CVE_INTAKE') {
    return 'PENDING';
  }

  return 'APPROVED';
}

function getApprovalGate(scenarioId: ScenarioId, mode: ScenarioMode, decision?: ApprovalDecision): ApprovalGate {
  const status = getApprovalStatus(scenarioId, mode);

  if (status === 'NOT_REQUIRED') {
    return {
      required: false,
      status,
      reason: 'Benign validation path',
      action: 'NONE'
    };
  }

  if (status === 'PENDING') {
    if (decision === 'REJECT') {
      return {
        required: true,
        status: 'REJECTED',
        reason: 'Approver rejected automatic blocking',
        action: 'NONE',
        approver: 'human-analyst',
        decidedAt: '2026-01-01T00:10:00.000Z'
      };
    }

    if (decision === 'APPROVE') {
      return {
        required: true,
        status: 'APPROVED',
        reason: 'Approver accepted blocking action',
        action: 'BLOCK',
        approver: 'human-analyst',
        decidedAt: '2026-01-01T00:10:00.000Z'
      };
    }

    return {
      required: true,
      status,
      reason: 'High-risk action requires human confirmation',
      action: 'OBSERVE'
    };
  }

  return {
    required: true,
    status,
    reason: 'Emergency rule pre-approved for this scenario',
    action: 'BLOCK'
  };
}

export class MockBuilder {
  static build(
    scenarioId: ScenarioId,
    mode: ScenarioMode,
    targetAsset: string = '10.10.10.5',
    decision?: ApprovalDecision
  ): ScenarioResult {
    const config: MockScenarioConfig = {
      scenarioId,
      mode,
      targetAsset
    };

    let interactions: UnifiedInteractionResponse[];

    if (scenarioId === 'ACUTE_0DAY_BLOCK' || scenarioId === 'ACUTE_0DAY_PENDING_APPROVAL') {
      interactions = [
        getNDRInteraction(config),
        getNGFWInteraction(config),
        getEDRInteraction(config)
      ];
    } else {
      interactions = [
        getSurveyInteraction(config),
        getEDRInteraction(config)
      ];
    }

    const approvalGate = getApprovalGate(scenarioId, mode, decision);

    const gateStateByStatus: Record<ApprovalStatus, UnifiedInteractionResponse['status']['state']> = {
      NOT_REQUIRED: 'BENIGN',
      PENDING: 'PENDING_APPROVAL',
      APPROVED: 'MITIGATED',
      REJECTED: 'REJECTED'
    };

    const recommendPhase: UnifiedInteractionResponse['status']['phase'] = 'RECOMMEND';

    const finalizedInteractions: UnifiedInteractionResponse[] = interactions.map((interaction) => ({
      ...interaction,
      status: {
        ...interaction.status,
        phase: recommendPhase,
        state: gateStateByStatus[approvalGate.status],
        message:
          approvalGate.status === 'REJECTED'
            ? 'Action rejected by approver, keep monitoring'
            : interaction.status.message
      }
    }));

    return {
      scenarioId,
      mode,
      targetAsset,
      interactions: finalizedInteractions,
      approvalGate,
      summary: summarize(mode, finalizedInteractions, approvalGate),
      analysis: buildMockAnalysis(scenarioId, mode, targetAsset, finalizedInteractions, approvalGate)
    };
  }
}
