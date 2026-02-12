import type {
  MockScenarioConfig,
  ScenarioResult,
  ScenarioStreamEvent
} from '../types/unified-contract';

const BASE_URL = '';
const API_PREFIX = '/api/mock';

function toQuery(config: MockScenarioConfig): string {
  const params = new URLSearchParams({
    scenarioId: config.scenarioId,
    mode: config.mode,
    targetAsset: config.targetAsset
  });

  if (config.decision) {
    params.set('decision', config.decision);
  }

  return params.toString();
}

export async function triggerScenario(config: MockScenarioConfig): Promise<ScenarioResult> {
  const endpoint = config.scenarioId === 'ACUTE_0DAY_CVE_INTAKE'
    ? `${BASE_URL}${API_PREFIX}/cve/intake`
    : `${BASE_URL}${API_PREFIX}/scenario/payload`;

  const payload = config.scenarioId === 'ACUTE_0DAY_CVE_INTAKE'
    ? {
        cveId: 'CVE-2021-44228',
        pocSummary: 'Non-destructive JNDI probe observed in telemetry',
        targetAsset: config.targetAsset,
        decision: config.decision
      }
    : config;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error(`Scenario trigger failed: ${response.status} ${response.statusText}`);
  }

  const data = await response.json() as unknown;

  if (config.scenarioId === 'ACUTE_0DAY_CVE_INTAKE') {
    const intakeData = data as { scenarioResult: ScenarioResult };
    return intakeData.scenarioResult;
  }

  return data as ScenarioResult;
}

export function subscribeToStream(
  config: MockScenarioConfig,
  onMessage: (event: ScenarioStreamEvent) => void,
  onError: (error: Event) => void
): EventSource {
  const eventSource = new EventSource(`${BASE_URL}${API_PREFIX}/scenario/stream?${toQuery(config)}`);

  const parse = (eventType: ScenarioStreamEvent['type']) => (message: MessageEvent<string>): void => {
    try {
      const payload = JSON.parse(message.data) as ScenarioStreamEvent;
      if (payload.type === eventType) {
        onMessage(payload);
      }
    } catch (error) {
      onError(new Event(`parse-error:${String(error)}`));
    }
  };

  eventSource.addEventListener('thought', parse('thought'));
  eventSource.addEventListener('action', parse('action'));
  eventSource.addEventListener('progress', parse('progress'));
  eventSource.addEventListener('evidence', parse('evidence'));
  eventSource.addEventListener('complete', parse('complete'));

  eventSource.onerror = onError;

  return eventSource;
}
