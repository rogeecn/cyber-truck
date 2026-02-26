import { startMockServer } from './index';

function parsePort(raw: string | undefined): number {
  if (!raw) {
    return 3000;
  }

  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed <= 0 || parsed > 65535) {
    return 3000;
  }

  return parsed;
}

function parseHost(raw: string | undefined): string {
  if (!raw || raw.trim().length === 0) {
    return '0.0.0.0';
  }

  return raw;
}

function isAnalysisEnabled(raw: string | undefined): boolean {
  const normalized = raw?.toLowerCase();
  return normalized === '1' || normalized === 'true';
}

interface AnalysisStartupSummary {
  mode: 'mock-only' | 'model-attempt';
  provider: 'google' | 'compat';
  configuredModel: string;
  runtimeModel: string;
}

function resolveAnalysisStartupSummary(env: Record<string, string | undefined>): AnalysisStartupSummary {
  const configuredModel = env.AI_ANALYSIS_MODEL?.trim() || 'gemini-2.5-flash';
  const enabled = isAnalysisEnabled(env.AI_ANALYSIS_ENABLED);

  if (configuredModel.startsWith('compat:')) {
    const compatModel = configuredModel.slice('compat:'.length).trim();
    const runtimeModel = compatModel.length > 0 ? `compat/${compatModel}` : 'compat/<missing-model>';

    return {
      mode: enabled ? 'model-attempt' : 'mock-only',
      provider: 'compat',
      configuredModel,
      runtimeModel
    };
  }

  return {
    mode: enabled ? 'model-attempt' : 'mock-only',
    provider: 'google',
    configuredModel,
    runtimeModel: configuredModel
  };
}

declare const process: {
  env: Record<string, string | undefined>;
  stdout: { write(text: string): void };
};

const host = parseHost(process.env.MOCK_SERVER_HOST);
const port = parsePort(process.env.MOCK_SERVER_PORT);

startMockServer({ host, port });

process.stdout.write(`[mock-server] started at http://${host}:${port}\n`);
process.stdout.write('[mock-server] health: GET /healthz\n');
process.stdout.write('[mock-server] payload: POST /api/mock/scenario/payload\n');
process.stdout.write('[mock-server] stream: GET /api/mock/scenario/stream?scenarioId=...&mode=...\n');
process.stdout.write('[mock-server] cve intake: POST /api/mock/cve/intake\n');
const analysisSummary = resolveAnalysisStartupSummary(process.env);
process.stdout.write(
  `[mock-server] analysis mode: ${analysisSummary.mode}; provider=${analysisSummary.provider}\n`
 );
process.stdout.write(
  `[mock-server] analysis model: configured=${analysisSummary.configuredModel}; runtime=${analysisSummary.runtimeModel}\n`
 );
