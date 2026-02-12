import { MockBuilder } from './builder/mock-builder';
import { startMockServer } from './server';
import { ScenarioMode } from './types/unified-contract';
import type { ScenarioResult } from './builder/mock-builder';
import type { ApprovalDecision, ScenarioId } from './types/unified-contract';
import type { MockServerOptions } from './server';

export * from './types/unified-contract';
export { MockBuilder, startMockServer };
export type { ScenarioResult, MockServerOptions };

export function fetchScenarioPayload(
  scenarioId: ScenarioId,
  mode: ScenarioMode,
  targetAsset?: string,
  decision?: ApprovalDecision
): ScenarioResult {
  return MockBuilder.build(scenarioId, mode, targetAsset, decision);
}
