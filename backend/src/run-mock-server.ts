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
