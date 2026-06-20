import type { Config } from "@opencode-ai/plugin";
import {
  DEFAULT_NOUMENA_BASE_URL,
  NOUMENA_API_KEY_ENV,
  NOUMENA_BASE_URL_ENV,
  NOUMENA_MODEL_API_ID,
  NOUMENA_MODEL_ID,
  NOUMENA_MODEL_NAME,
  NOUMENA_PROVIDER_ID,
  NOUMENA_PROVIDER_NAME,
} from "./config.js";

export type Environment = Record<string, string | undefined>;
export type NoumenaProviderDefaults = NonNullable<Config["provider"]>[string];
type NoumenaProviderModels = NonNullable<NoumenaProviderDefaults["models"]>;
type NoumenaProviderModel = NoumenaProviderModels[string];

export function resolveNoumenaBaseURL(
  env: Environment = process.env,
): string {
  const configured = env[NOUMENA_BASE_URL_ENV]?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  return DEFAULT_NOUMENA_BASE_URL;
}

export function createNoumenaProviderDefaults(
  env: Environment = process.env,
): NoumenaProviderDefaults {
  const provider = {
    id: NOUMENA_PROVIDER_ID,
    name: NOUMENA_PROVIDER_NAME,
    env: [NOUMENA_API_KEY_ENV],
    npm: "@ai-sdk/openai-compatible",
    api: resolveNoumenaBaseURL(env),
    options: {
      baseURL: resolveNoumenaBaseURL(env),
    },
    models: {
      [NOUMENA_MODEL_ID]: {
        id: NOUMENA_MODEL_API_ID,
        name: NOUMENA_MODEL_NAME,
        limit: {
          context: 200_000,
          output: 256_000,
        },
      },
    },
  } satisfies NoumenaProviderDefaults;

  return provider;
}

function mergeNoumenaModelDefaults(
  defaults: NoumenaProviderModel,
  override: NoumenaProviderModel,
): NoumenaProviderModel {
  const merged = {
    ...defaults,
    ...override,
  };
  const limit = defaults.limit ?? override.limit;

  if (limit) {
    merged.limit = {
      ...limit,
      ...override.limit,
    };
  }

  return merged;
}

function mergeNoumenaProviderDefaults(
  defaults: NoumenaProviderDefaults,
  override: NoumenaProviderDefaults,
): NoumenaProviderDefaults {
  const models = {
    ...defaults.models,
    ...override.models,
  };
  const defaultKimiModel = defaults.models?.[NOUMENA_MODEL_ID];
  const overrideKimiModel = override.models?.[NOUMENA_MODEL_ID];

  if (defaultKimiModel && overrideKimiModel) {
    models[NOUMENA_MODEL_ID] = mergeNoumenaModelDefaults(
      defaultKimiModel,
      overrideKimiModel,
    );
  }
  const api =
    override.api ??
    (typeof override.options?.baseURL === "string"
      ? override.options.baseURL
      : defaults.api);

  const merged = {
    ...defaults,
    ...override,
    options: {
      ...defaults.options,
      ...override.options,
    },
    models,
  };
  const env = override.env ?? defaults.env;

  if (env) {
    merged.env = env;
  }
  if (api !== undefined) {
    merged.api = api;
  }

  return merged;
}

export function applyNoumenaProviderDefaults(
  cfg: Config,
  env: Environment = process.env,
): void {
  const defaults = createNoumenaProviderDefaults(env);

  cfg.provider ??= {};
  const override = cfg.provider[NOUMENA_PROVIDER_ID];
  cfg.provider[NOUMENA_PROVIDER_ID] = override
    ? mergeNoumenaProviderDefaults(defaults, override)
    : defaults;
}
