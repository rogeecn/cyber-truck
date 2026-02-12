import { MockBuilder, ScenarioResult } from './builder/mock-builder';
import { startMockServer, MockServerOptions } from './server';
import { ApprovalDecision, ScenarioId, ScenarioMode } from './types/unified-contract';

export * from './types/unified-contract';
export { MockBuilder, ScenarioResult, startMockServer, MockServerOptions };

export function fetchScenarioPayload(
  scenarioId: ScenarioId,
  mode: ScenarioMode,
  targetAsset?: string,
  decision?: ApprovalDecision
): ScenarioResult {
  return MockBuilder.build(scenarioId, mode, targetAsset, decision);
}
