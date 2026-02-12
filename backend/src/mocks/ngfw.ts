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

export function getNGFWInteraction(config: MockScenarioConfig): UnifiedInteractionResponse {
  const isPositive = config.mode === ScenarioMode.POSITIVE;
  const traceRootSeed = `${config.scenarioId}:${config.mode}:${config.targetAsset}`;
  const sourceSeed = `${traceRootSeed}:NGFW`;
  const timestamp = generateTimestamp(sourceSeed, 3);

  return {
    metadata: {
      source: 'NGFW',
      timestamp,
      queryContext: {
        taskId: getDeterministicId(`${config.scenarioId}:${config.targetAsset}`, 'task'),
        requesterAgentId: 'agent-flow-coordinator',
        params: {
          zone: 'DMZ',
          policy_id: 'WEB-INBOUND'
        }
      }
    },
    evidence: {
      type: 'POLICY_HIT',
      subject: {
        id: config.targetAsset,
        type: 'IP',
        details: {
          geo: 'US',
          reputation: isPositive ? 'Botnet' : 'Business'
        }
      },
      content: {
        normalizedData: {
          action: 'ALLOW',
          rule_name: isPositive ? 'ANY-ANY-TEMP-DEBUG' : 'WEB-HTTPS-IN',
          application: 'https',
          threat_id: isPositive ? 'CVE-2023-1234' : 'None',
          interface_in: 'eth0',
          interface_out: 'eth1'
        }
      }
    },
    risk: {
      level: isPositive ? 'MEDIUM' : 'INFO',
      score: isPositive ? 60 : 5,
      confidence: 80,
      factors: isPositive
        ? ['Matches known exploit signature', 'Permissive rule match']
        : ['Standard web traffic', 'TLS 1.3']
    },
    trace: {
      traceId: generateTraceId(traceRootSeed),
      spanId: generateSpanId(sourceSeed),
      callChain: ['flow-coordinator', 'ngfw-adapter', 'firewall-log-parser']
    },
    visual_hint: {
      renderType: isPositive ? 'ALERT' : 'GRAPH_NODE',
      color: isPositive ? '#FFA500' : '#0000FF',
      icon: 'shield-check',
      animation: isPositive ? 'PULSE' : 'NONE',
      description: isPositive ? 'Exploit attempt matched permissive policy' : 'Traffic matched hardened policy'
    },
    status: {
      phase: 'ASSESS',
      state: isPositive ? 'FOUND' : 'BENIGN',
      message: isPositive ? 'NGFW policy allows risky signature path' : 'NGFW policy enforcement is normal',
      updatedAt: timestamp
    }
  };
}
