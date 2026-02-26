import {
  MockScenarioConfig,
  ScenarioMode,
  UnifiedInteractionResponse
} from '../types/unified-contract';
import {
  generateSpanId,
  generateTimestamp,
  generateTraceId,
  getDeterministicId
} from './utils';

export function getIAMInteraction(config: MockScenarioConfig): UnifiedInteractionResponse {
  const isPositive = config.mode === ScenarioMode.POSITIVE;
  const traceRootSeed = `${config.scenarioId}:${config.mode}:${config.targetAsset}`;
  const sourceSeed = `${traceRootSeed}:IAM`;
  const timestamp = generateTimestamp(sourceSeed, 6);

  return {
    metadata: {
      source: 'IAM',
      timestamp,
      queryContext: {
        taskId: getDeterministicId(`${config.scenarioId}:${config.targetAsset}`, 'task'),
        requesterAgentId: 'agent-flow-coordinator',
        params: {
          principal_scope: config.targetAsset,
          lookback: '1h'
        }
      }
    },
    evidence: {
      type: 'CONFIGURATION',
      subject: {
        id: `iam-policy:${config.targetAsset}`,
        type: 'RULE',
        details: {
          identity_provider: 'CorpSSO',
          tenant: 'enterprise-prod'
        }
      },
      content: {
        normalizedData: {
          principal: isPositive ? 'svc-app-gateway' : 'svc-nginx',
          action: isPositive ? 'AssumeRole' : 'ReadOnlyAccess',
          role: isPositive ? 'ProdAdmin' : 'WebReadonly',
          mfa_bypassed: isPositive,
          geo_velocity_km: isPositive ? 8200 : 35,
          failed_auth_count: isPositive ? 14 : 1
        }
      }
    },
    risk: {
      level: isPositive ? 'HIGH' : 'INFO',
      score: isPositive ? 82 : 8,
      confidence: 89,
      factors: isPositive
        ? ['Privilege escalation path detected in identity telemetry', 'MFA bypass and abnormal geo-velocity observed']
        : ['Identity behavior aligns with approved service account profile', 'No policy drift detected']
    },
    trace: {
      traceId: generateTraceId(traceRootSeed),
      spanId: generateSpanId(sourceSeed),
      callChain: ['flow-coordinator', 'iam-adapter', 'identity-risk-engine']
    },
    visual_hint: {
      renderType: isPositive ? 'TIMELINE_EVENT' : 'GRAPH_NODE',
      color: isPositive ? '#FF8C00' : '#708090',
      icon: 'identity',
      animation: isPositive ? 'FLASH' : 'NONE',
      description: isPositive
        ? 'Identity telemetry suggests privilege misuse during attack chain'
        : 'Identity telemetry remains stable and policy compliant'
    },
    status: {
      phase: 'CORRELATE',
      state: isPositive ? 'FOUND' : 'BENIGN',
      message: isPositive ? 'IAM telemetry indicates suspicious privilege escalation behavior' : 'IAM telemetry confirms baseline identity posture',
      updatedAt: timestamp
    }
  };
}
