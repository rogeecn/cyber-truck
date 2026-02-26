interface HttpResponse {
  ok: boolean;
  status: number;
  statusText: string;
  text(): Promise<string>;
}

type Provider = 'google' | 'compat';

interface CheckConfig {
  provider: Provider;
  configuredModel: string;
  endpoint: string;
  hasKey: boolean;
  keyHeader: string;
  timeoutMs: number;
}

function parsePositiveInteger(raw: string | undefined, fallback: number): number {
  const value = Number.parseInt(raw ?? '', 10);
  if (Number.isFinite(value) && value > 0) {
    return value;
  }

  return fallback;
}

function resolveConfiguredModel(): string {
  const raw = process.env.AI_ANALYSIS_MODEL?.trim();
  if (raw && raw.length > 0) {
    return raw;
  }

  return 'gemini-2.5-flash';
}

function resolveConfig(): CheckConfig {
  const configuredModel = resolveConfiguredModel();
  const timeoutMs = parsePositiveInteger(process.env.AI_ANALYSIS_TIMEOUT_MS, 60000);

  if (configuredModel.startsWith('compat:')) {
    const endpoint = (process.env.AI_COMPAT_BASE_URL ?? process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '');
    const key = process.env.AI_COMPAT_API_KEY ?? process.env.OPENAI_API_KEY;

    return {
      provider: 'compat',
      configuredModel,
      endpoint: `${endpoint}/models`,
      hasKey: typeof key === 'string' && key.trim().length > 0,
      keyHeader: 'Authorization: Bearer <AI_COMPAT_API_KEY|OPENAI_API_KEY>',
      timeoutMs
    };
  }

  return {
    provider: 'google',
    configuredModel,
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    hasKey: typeof process.env.GEMINI_API_KEY === 'string' && process.env.GEMINI_API_KEY.trim().length > 0,
    keyHeader: 'x-goog-api-key: <GEMINI_API_KEY>',
    timeoutMs
  };
}

function redact(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 300);
}

async function run(): Promise<void> {
  const config = resolveConfig();

  process.stdout.write(`[check:ai] provider=${config.provider} model=${config.configuredModel}\n`);
  process.stdout.write(`[check:ai] endpoint=${config.endpoint} timeoutMs=${config.timeoutMs}\n`);

  if (!config.hasKey) {
    process.stderr.write(`[check:ai] missing credentials, expected ${config.keyHeader}\n`);
    process.exit(2);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    let response: HttpResponse;

    if (config.provider === 'compat') {
      const key = (process.env.AI_COMPAT_API_KEY ?? process.env.OPENAI_API_KEY ?? '').trim();
      response = await fetch(config.endpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${key}`
        },
        signal: controller.signal
      });
    } else {
      const key = (process.env.GEMINI_API_KEY ?? '').trim();
      response = await fetch(config.endpoint, {
        method: 'GET',
        headers: {
          'x-goog-api-key': key
        },
        signal: controller.signal
      });
    }

    const body = await response.text();

    if (!response.ok) {
      process.stderr.write(
        `[check:ai] FAIL status=${response.status} ${response.statusText}; body=${redact(body)}\n`
      );
      process.exit(1);
    }

    process.stdout.write(
      `[check:ai] PASS status=${response.status}; provider=${config.provider}; reachable=true\n`
    );
  } catch (error) {
    process.stderr.write(
      `[check:ai] ERROR ${error instanceof Error ? error.message : 'unknown error'}\n`
    );
    process.exit(1);
  } finally {
    clearTimeout(timer);
  }
}

void run();
