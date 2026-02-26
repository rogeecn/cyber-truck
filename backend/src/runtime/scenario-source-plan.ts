import { TelemetrySourceId } from '../mocks/source-registry';
import { ScenarioId } from '../types/unified-contract';

const scenarioSourcePlan: Record<ScenarioId, TelemetrySourceId[]> = {
  ACUTE_0DAY_BLOCK: ['NDR', 'NGFW', 'EDR', 'DNS', 'THREAT_INTEL'],
  ACUTE_0DAY_PENDING_APPROVAL: ['NDR', 'NGFW', 'EDR', 'DNS', 'THREAT_INTEL', 'IAM'],
  ACUTE_0DAY_CVE_INTAKE: ['SURVEY', 'THREAT_INTEL', 'EDR', 'NGFW', 'IAM'],
  SYSTEM_VULN_CHECK: ['SURVEY', 'EDR', 'NGFW', 'THREAT_INTEL', 'IAM', 'DNS']
};

export function getScenarioSourcePlan(scenarioId: ScenarioId): TelemetrySourceId[] {
  return [...scenarioSourcePlan[scenarioId]];
}

export function appendUniqueSources(
  baseSources: TelemetrySourceId[],
  extraSources: TelemetrySourceId[]
): TelemetrySourceId[] {
  const merged = [...baseSources];
  const seen = new Set<TelemetrySourceId>(merged);

  for (const sourceId of extraSources) {
    if (seen.has(sourceId)) {
      continue;
    }

    merged.push(sourceId);
    seen.add(sourceId);
  }

  return merged;
}
