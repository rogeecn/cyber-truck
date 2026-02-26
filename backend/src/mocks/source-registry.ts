import { MockScenarioConfig, UnifiedInteractionResponse } from '../types/unified-contract';
import { getDNSInteraction } from './dns';
import { getEDRInteraction } from './edr';
import { getIAMInteraction } from './iam';
import { getNDRInteraction } from './ndr';
import { getNGFWInteraction } from './ngfw';
import { getSurveyInteraction } from './survey';
import { getThreatIntelInteraction } from './threat-intel';

export type TelemetrySourceId =
  | 'NDR'
  | 'EDR'
  | 'NGFW'
  | 'SURVEY'
  | 'DNS'
  | 'IAM'
  | 'THREAT_INTEL';

export interface TelemetrySourceAdapter {
  id: TelemetrySourceId;
  buildInteraction(config: MockScenarioConfig): UnifiedInteractionResponse;
}

const telemetrySourceRegistry: Record<TelemetrySourceId, TelemetrySourceAdapter> = {
  NDR: {
    id: 'NDR',
    buildInteraction: getNDRInteraction
  },
  EDR: {
    id: 'EDR',
    buildInteraction: getEDRInteraction
  },
  NGFW: {
    id: 'NGFW',
    buildInteraction: getNGFWInteraction
  },
  SURVEY: {
    id: 'SURVEY',
    buildInteraction: getSurveyInteraction
  },
  DNS: {
    id: 'DNS',
    buildInteraction: getDNSInteraction
  },
  IAM: {
    id: 'IAM',
    buildInteraction: getIAMInteraction
  },
  THREAT_INTEL: {
    id: 'THREAT_INTEL',
    buildInteraction: getThreatIntelInteraction
  }
};

export function listTelemetrySourceIds(): TelemetrySourceId[] {
  return Object.keys(telemetrySourceRegistry) as TelemetrySourceId[];
}

export function isTelemetrySourceId(value: string): value is TelemetrySourceId {
  return value in telemetrySourceRegistry;
}

export function getTelemetrySourceAdapter(sourceId: TelemetrySourceId): TelemetrySourceAdapter {
  return telemetrySourceRegistry[sourceId];
}

export function buildTelemetryInteraction(
  sourceId: TelemetrySourceId,
  config: MockScenarioConfig
): UnifiedInteractionResponse {
  return getTelemetrySourceAdapter(sourceId).buildInteraction(config);
}
