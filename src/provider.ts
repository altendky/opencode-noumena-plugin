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
