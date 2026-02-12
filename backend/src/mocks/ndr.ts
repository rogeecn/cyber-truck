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

export function getNDRInteraction(config: MockScenarioConfig): UnifiedInteractionResponse {
  const isPositive = config.mode === ScenarioMode.POSITIVE;
  const traceRootSeed = `${config.scenarioId}:${config.mode}:${config.targetAsset}`;
  const sourceSeed = `${traceRootSeed}:NDR`;
  const timestamp = generateTimestamp(sourceSeed, 2);

  return {
    metadata: {
      source: 'NDR',
      timestamp,
      queryContext: {
        taskId: getDeterministicId(`${config.scenarioId}:${config.targetAsset}`, 'task'),
        requesterAgentId: 'agent-flow-coordinator',
        params: {
          target_ip: config.targetAsset,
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
          hostname: `host-${config.targetAsset.replace(/\./g, '-')}`,
          subnet: '10.0.0.0/8'
        }
      },
      content: {
        normalizedData: {
          protocol: 'TCP',
          src_ip: isPositive ? '198.51.100.72' : '192.168.1.100',
          dst_ip: config.targetAsset,
          dst_port: 443,
          bytes_out: isPositive ? 1500000 : 2500,
          flags: isPositive ? ['SYN', 'ACK', 'PSH'] : ['SYN', 'ACK'],
          app_proto: 'tls',
          ja3_hash: isPositive ? 'suspicious_ja3_hash_123' : 'standard_browser_ja3'
        }
      }
    },
    risk: {
      level: isPositive ? 'CRITICAL' : 'LOW',
      score: isPositive ? 95 : 15,
      confidence: 90,
      factors: isPositive
        ? ['Large outbound data transfer', 'Unusual JA3 fingerprint', 'Known C2 communication pattern']
        : ['Standard TLS handshake', 'Known browser signature']
    },
    trace: {
      traceId: generateTraceId(traceRootSeed),
      spanId: generateSpanId(sourceSeed),
      callChain: ['flow-coordinator', 'ndr-adapter', 'ndr-engine']
    },
    visual_hint: {
      renderType: isPositive ? 'ALERT' : 'LOG_STREAM',
      color: isPositive ? '#FF0000' : '#00FF00',
      icon: 'network-check',
      animation: isPositive ? 'PULSE' : 'NONE',
      description: isPositive ? 'High volume data exfiltration detected' : 'Normal traffic patterns observed'
    },
    status: {
      phase: 'COLLECT',
      state: isPositive ? 'FOUND' : 'BENIGN',
      message: isPositive ? 'NDR detected suspicious exfiltration flow' : 'NDR observed benign network behavior',
      updatedAt: timestamp
    }
  };
}
