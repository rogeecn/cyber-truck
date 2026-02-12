declare function require(moduleName: string): unknown;
declare const process: {
  env: Record<string, string | undefined>;
};

interface GenkitGenerateResult {
  text?: string;
}

interface GenkitRuntime {
  generate(options: unknown): Promise<GenkitGenerateResult>;
}

interface GoogleAIFactory {
  (options?: { apiKey?: string }): unknown;
  model(modelName: string): unknown;
}

export interface GenkitHandle {
  generate(options: unknown): Promise<GenkitGenerateResult>;
  model: unknown;
}

let cachedHandle: GenkitHandle | null | undefined;

function loadGenkitHandle(): GenkitHandle | null {
  try {
    const genkitModule = require('genkit') as {
      genkit: (options: unknown) => GenkitRuntime;
    };

    const googleModule = require('@genkit-ai/google-genai') as {
      googleAI: GoogleAIFactory;
    };

    const modelName = process.env.AI_ANALYSIS_MODEL ?? 'gemini-2.5-flash';

    const ai = genkitModule.genkit({
      plugins: [
        googleModule.googleAI({
          apiKey: process.env.GEMINI_API_KEY
        })
      ]
    });

    return {
      generate: ai.generate.bind(ai),
      model: googleModule.googleAI.model(modelName)
    };
  } catch {
    return null;
  }
}

export function getGenkitHandle(): GenkitHandle | null {
  if (cachedHandle !== undefined) {
    return cachedHandle;
  }

  cachedHandle = loadGenkitHandle();
  return cachedHandle;
}
