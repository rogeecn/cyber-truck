declare function require(moduleName: string): unknown;
declare const process: {
  env: Record<string, string | undefined>;
};

interface GenkitGenerateResult {
  text?: string;
}

interface GenkitRuntime {
  generate(options: unknown): Promise<GenkitGenerateResult>;
  generateStream?(options: unknown): unknown;
}

interface GenkitModule {
  genkit(options: unknown): GenkitRuntime;
}

interface GoogleAIFactory {
  (options?: { apiKey?: string }): unknown;
  model(modelName: string): unknown;
}

interface GoogleGenkitModule {
  googleAI: GoogleAIFactory;
}

interface CompatOAIPluginFactory {
  (options: {
    name: string;
    apiKey?: string | false;
    baseURL?: string;
  }): unknown;
}

interface CompatOAIModule {
  default?: CompatOAIPluginFactory;
  openAICompatible?: CompatOAIPluginFactory;
}

interface ParsedAnalysisModel {
  rawModelId: string;
  provider: 'google' | 'compat';
  providerModelId: string;
}

export interface GenkitHandle {
  generate(options: unknown): Promise<GenkitGenerateResult>;
  generateStream?(options: unknown): unknown;
  model: unknown;
}

let cachedHandle: GenkitHandle | null | undefined;
let cachedLoadErrorMessage: string | null | undefined;

function toErrorMessage(error: unknown): string {
  if (error instanceof Error && typeof error.message === 'string' && error.message.length > 0) {
    return error.message;
  }

  return 'Unknown Genkit initialization error';
}

function getConfiguredModelId(): string {
  const raw = process.env.AI_ANALYSIS_MODEL?.trim();
  return raw && raw.length > 0 ? raw : 'gemini-2.5-flash';
}

function parseAnalysisModel(): ParsedAnalysisModel {
  const rawModelId = getConfiguredModelId();

  if (rawModelId.startsWith('compat:')) {
    const providerModelId = rawModelId.slice('compat:'.length).trim();
    if (providerModelId.length === 0) {
      throw new Error('AI_ANALYSIS_MODEL with compat: prefix must include a model name');
    }

    return {
      rawModelId,
      provider: 'compat',
      providerModelId
    };
  }

  return {
    rawModelId,
    provider: 'google',
    providerModelId: rawModelId
  };
}

function getCompatPluginFactory(): CompatOAIPluginFactory {
  const compatModule = require('@genkit-ai/compat-oai') as CompatOAIModule;
  const factory = compatModule.default ?? compatModule.openAICompatible;

  if (factory === undefined) {
    throw new Error('@genkit-ai/compat-oai plugin factory not found');
  }

  return factory;
}

function buildCompatHandle(genkitModule: GenkitModule, model: ParsedAnalysisModel): GenkitHandle {
  const openAICompatible = getCompatPluginFactory();
  const compatApiKey = process.env.AI_COMPAT_API_KEY ?? process.env.OPENAI_API_KEY;
  const compatBaseURL = process.env.AI_COMPAT_BASE_URL ?? process.env.OPENAI_BASE_URL;

  const pluginOptions: {
    name: string;
    apiKey?: string | false;
    baseURL?: string;
  } = {
    name: 'compat',
    apiKey: compatApiKey && compatApiKey.trim().length > 0 ? compatApiKey : false
  };

  if (compatBaseURL !== undefined && compatBaseURL.trim().length > 0) {
    pluginOptions.baseURL = compatBaseURL.trim();
  }

  const ai = genkitModule.genkit({
    plugins: [openAICompatible(pluginOptions)]
  });

  return {
    generate: ai.generate.bind(ai),
    generateStream: typeof ai.generateStream === 'function' ? ai.generateStream.bind(ai) : undefined,
    model: `compat/${model.providerModelId}`
  };
}

function buildGoogleHandle(genkitModule: GenkitModule, model: ParsedAnalysisModel): GenkitHandle {
  const googleModule = require('@genkit-ai/google-genai') as GoogleGenkitModule;

  const ai = genkitModule.genkit({
    plugins: [
      googleModule.googleAI({
        apiKey: process.env.GEMINI_API_KEY
      })
    ]
  });

  return {
    generate: ai.generate.bind(ai),
    generateStream: typeof ai.generateStream === 'function' ? ai.generateStream.bind(ai) : undefined,
    model: googleModule.googleAI.model(model.providerModelId)
  };
}

function loadGenkitHandle(): GenkitHandle | null {
  try {
    const genkitModule = require('genkit') as GenkitModule;
    const parsedModel = parseAnalysisModel();

    const handle = parsedModel.provider === 'compat'
      ? buildCompatHandle(genkitModule, parsedModel)
      : buildGoogleHandle(genkitModule, parsedModel);

    cachedLoadErrorMessage = null;
    return handle;
  } catch (error) {
    cachedLoadErrorMessage = toErrorMessage(error);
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


export function getLastGenkitLoadErrorMessage(): string | null {
  return cachedLoadErrorMessage ?? null;
}
