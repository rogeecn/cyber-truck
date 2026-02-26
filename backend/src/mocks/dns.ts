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

export function getDNSInteraction(config: MockScenarioConfig): UnifiedInteractionResponse {
  const isPositive = config.mode === ScenarioMode.POSITIVE;
  const traceRootSeed = `${config.scenarioId}:${config.mode}:${config.targetAsset}`;
  const sourceSeed = `${traceRootSeed}:DNS`;
  const timestamp = generateTimestamp(sourceSeed, 4);

  return {
    metadata: {
      source: 'DNS',
      timestamp,
      queryContext: {
        taskId: getDeterministicId(`${config.scenarioId}:${config.targetAsset}`, 'task'),
        requesterAgentId: 'agent-flow-coordinator',
        params: {
          target_fqdn: `${config.targetAsset}.corp.example`,
          window: '30m'
        }
      }
    },
    evidence: {
      type: 'TRAFFIC',
      subject: {
        id: config.targetAsset,
        type: 'IP',
        details: {
          resolver: 'dns-resolver-01',
          network_zone: 'production'
        }
      },
      content: {
        normalizedData: {
          query_name: isPositive ? 'api-backup-sync.edge-updates.net' : 'updates.corp.example',
          record_type: 'A',
          response_code: 'NOERROR',
          answer: isPositive ? '203.0.113.45' : '198.18.0.21',
          ttl: 60,
          entropy_score: isPositive ? 7.2 : 2.1,
          beacon_interval_sec: isPositive ? 90 : 0
        }
      }
    },
    risk: {
      level: isPositive ? 'HIGH' : 'LOW',
      score: isPositive ? 78 : 12,
      confidence: 86,
      factors: isPositive
        ? ['High-entropy domain resolved by production host', 'Periodic DNS pattern aligned with beaconing cadence']
        : ['Domain belongs to trusted enterprise update service', 'Resolution pattern matches baseline cadence']
    },
    trace: {
      traceId: generateTraceId(traceRootSeed),
      spanId: generateSpanId(sourceSeed),
      callChain: ['flow-coordinator', 'dns-adapter', 'dns-telemetry-engine']
    },
    visual_hint: {
      renderType: isPositive ? 'ALERT' : 'LOG_STREAM',
      color: isPositive ? '#8A2BE2' : '#3CB371',
      icon: 'dns',
      animation: isPositive ? 'PULSE' : 'NONE',
      description: isPositive
        ? 'DNS telemetry indicates potential beaconing domain'
        : 'DNS telemetry aligns with enterprise baseline'
    },
    status: {
      phase: 'COLLECT',
      state: isPositive ? 'FOUND' : 'BENIGN',
      message: isPositive ? 'DNS telemetry matched suspicious beaconing pattern' : 'DNS telemetry remains within baseline',
      updatedAt: timestamp
    }
  };
}
