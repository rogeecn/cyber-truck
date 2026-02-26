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

export function getThreatIntelInteraction(config: MockScenarioConfig): UnifiedInteractionResponse {
  const isPositive = config.mode === ScenarioMode.POSITIVE;
  const traceRootSeed = `${config.scenarioId}:${config.mode}:${config.targetAsset}`;
  const sourceSeed = `${traceRootSeed}:THREAT_INTEL`;
  const timestamp = generateTimestamp(sourceSeed, 7);

  return {
    metadata: {
      source: 'THREAT_INTEL',
      timestamp,
      queryContext: {
        taskId: getDeterministicId(`${config.scenarioId}:${config.targetAsset}`, 'task'),
        requesterAgentId: 'agent-flow-coordinator',
        params: {
          feed: 'global-ti-fusion',
          indicator_scope: 'asset-correlation'
        }
      }
    },
    evidence: {
      type: 'VULNERABILITY',
      subject: {
        id: config.targetAsset,
        type: 'IP',
        details: {
          campaign: isPositive ? 'Velvet-Torrent' : 'Routine scanner traffic',
          confidence_tier: isPositive ? 'tier-1' : 'tier-3'
        }
      },
      content: {
        normalizedData: {
          indicator_type: 'IP',
          indicator: isPositive ? '198.51.100.72' : '198.18.0.10',
          matched_on: isPositive ? 'C2 callback infrastructure overlap' : 'Known benign scanner list',
          first_seen: '2025-12-19T03:21:00.000Z',
          ttl_hours: 72,
          related_cve: isPositive ? 'CVE-2024-CRITICAL-001' : 'CVE-2021-LOW-999'
        }
      }
    },
    risk: {
      level: isPositive ? 'CRITICAL' : 'LOW',
      score: isPositive ? 91 : 18,
      confidence: 88,
      factors: isPositive
        ? ['Threat-intel feed maps indicator to active exploitation campaign', 'Indicator linked with in-the-wild CVE exploitation set']
        : ['Indicator exists in allowlisted scanner baseline', 'No active campaign correlation for current telemetry']
    },
    trace: {
      traceId: generateTraceId(traceRootSeed),
      spanId: generateSpanId(sourceSeed),
      callChain: ['flow-coordinator', 'threat-intel-adapter', 'intel-fusion-engine']
    },
    visual_hint: {
      renderType: isPositive ? 'ALERT' : 'GRAPH_NODE',
      color: isPositive ? '#B22222' : '#2E8B57',
      icon: 'intel',
      animation: isPositive ? 'PULSE' : 'NONE',
      description: isPositive
        ? 'Threat-intel confirms active campaign overlap with observed indicators'
        : 'Threat-intel correlation indicates low-confidence or benign overlap'
    },
    status: {
      phase: 'ASSESS',
      state: isPositive ? 'FOUND' : 'BENIGN',
      message: isPositive ? 'Threat-intel confirms high-risk campaign correlation' : 'Threat-intel correlation is low risk',
      updatedAt: timestamp
    }
  };
}
