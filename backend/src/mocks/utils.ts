function hashSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getDeterministicId(seed: string, prefix: string): string {
  const hash = hashSeed(seed).toString(16).padStart(8, '0');
  return `${prefix}-${hash}`;
}

export function generateTraceId(seed: string): string {
  const a = hashSeed(`trace:${seed}`).toString(16).padStart(8, '0');
  const b = hashSeed(`trace:${seed}:b`).toString(16).padStart(8, '0');
  return `trace-${a}${b}`;
}

export function generateSpanId(seed: string): string {
  return hashSeed(`span:${seed}`).toString(16).padStart(16, '0').slice(0, 16);
}

export function generateTimestamp(seed: string, offsetMinutes: number = 0): string {
  const base = Date.parse('2026-01-01T00:00:00.000Z');
  const drift = hashSeed(`time:${seed}`) % 20000;
  const offset = offsetMinutes * 60 * 1000;
  return new Date(base + drift - offset).toISOString();
}

