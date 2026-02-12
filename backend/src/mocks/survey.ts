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

export function getSurveyInteraction(config: MockScenarioConfig): UnifiedInteractionResponse {
  const isPositive = config.mode === ScenarioMode.POSITIVE;
  const traceRootSeed = `${config.scenarioId}:${config.mode}:${config.targetAsset}`;
  const sourceSeed = `${traceRootSeed}:SURVEY`;
  const timestamp = generateTimestamp(sourceSeed, 5);

  return {
    metadata: {
      source: 'SURVEY',
      timestamp,
      queryContext: {
        taskId: getDeterministicId(`${config.scenarioId}:${config.targetAsset}`, 'task'),
        requesterAgentId: 'agent-flow-coordinator',
        params: {
          asset: config.targetAsset,
          scope: 'vuln_scan'
        }
      }
    },
    evidence: {
      type: 'VULNERABILITY',
      subject: {
        id: config.targetAsset,
        type: 'HOSTNAME',
        details: {
          os_fingerprint: 'Linux 5.4.0-generic',
          open_ports: [80, 443, 22]
        }
      },
      content: {
        normalizedData: {
          cve_id: isPositive ? 'CVE-2024-CRITICAL-001' : 'CVE-2021-LOW-999',
          cvss_score: isPositive ? 9.8 : 3.5,
          vector: isPositive ? 'NETWORK' : 'LOCAL',
          exploit_available: isPositive,
          description: isPositive ? 'Remote Code Execution in Web Service' : 'Local minor info leak'
        }
      }
    },
    risk: {
      level: isPositive ? 'CRITICAL' : 'LOW',
      score: isPositive ? 98 : 35,
      confidence: 100,
      factors: isPositive
        ? ['Public exploit available', 'High CVSS score', 'Remote exploitable']
        : ['Requires local access', 'Low impact', 'Patch available']
    },
    trace: {
      traceId: generateTraceId(traceRootSeed),
      spanId: generateSpanId(sourceSeed),
      callChain: ['flow-coordinator', 'survey-adapter', 'vuln-scanner']
    },
    visual_hint: {
      renderType: isPositive ? 'ALERT' : 'GRAPH_NODE',
      color: isPositive ? '#8B0000' : '#4682B4',
      icon: 'bug',
      animation: isPositive ? 'PULSE' : 'NONE',
      description: isPositive ? 'Critical RCE vulnerability confirmed' : 'Routine vulnerability scan completed'
    },
    status: {
      phase: 'ASSESS',
      state: isPositive ? 'FOUND' : 'BENIGN',
      message: isPositive ? 'Survey mapped exploitable vulnerability' : 'Survey shows low-impact findings only',
      updatedAt: timestamp
    }
  };
}
