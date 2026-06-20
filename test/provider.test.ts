import type { Config, PluginInput } from "@opencode-ai/plugin";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_NOUMENA_BASE_URL,
  NOUMENA_MODEL_API_ID,
  NOUMENA_MODEL_ID,
  NOUMENA_MODEL_NAME,
  NOUMENA_PROVIDER_ID,
} from "../src/config.js";
import NoumenaPlugin from "../src/index.js";
import { resolveNoumenaBaseURL } from "../src/provider.js";

async function applyPluginConfig(config: Config): Promise<void> {
  const hooks = await NoumenaPlugin({} as PluginInput);
  if (!hooks.config) {
    throw new Error("Noumena plugin did not register a config hook");
  }

  await hooks.config(config);
}

describe("Noumena provider defaults", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("injects Noumena provider config when it is missing", async () => {
    const config: Config = {};

    await applyPluginConfig(config);

    expect(config.provider?.[NOUMENA_PROVIDER_ID]).toMatchObject({
      id: "noumena",
      name: "Noumena",
      env: ["NOUMENA_API_KEY"],
      npm: "@ai-sdk/openai-compatible",
      api: DEFAULT_NOUMENA_BASE_URL,
      options: {
        baseURL: DEFAULT_NOUMENA_BASE_URL,
      },
    });
  });

  it("preserves existing user Noumena provider overrides", async () => {
    vi.stubEnv("NOUMENA_BASE_URL", "https://api.env.noumena.test/v1");
    const config: Config = {
      provider: {
        [NOUMENA_PROVIDER_ID]: {
          name: "Custom Noumena",
          env: ["CUSTOM_NOUMENA_API_KEY"],
          npm: "@example/custom-provider",
          options: {
            baseURL: "https://api.user.noumena.test/v1",
            timeout: false,
          },
          models: {
            [NOUMENA_MODEL_ID]: {
              id: "custom-kimi-api-id",
              name: "Custom Kimi",
              limit: {
                context: 123,
                output: 456,
              },
              temperature: true,
            },
            "user-model": {
              name: "User Model",
              limit: {
                context: 10,
                output: 20,
              },
            },
          },
          whitelist: ["user-model"],
        },
      },
    };

    await applyPluginConfig(config);

    const provider = config.provider?.[NOUMENA_PROVIDER_ID];
    expect(provider).toMatchObject({
      id: "noumena",
      name: "Custom Noumena",
      env: ["CUSTOM_NOUMENA_API_KEY"],
      npm: "@example/custom-provider",
      api: "https://api.user.noumena.test/v1",
      options: {
        baseURL: "https://api.user.noumena.test/v1",
        timeout: false,
      },
      models: {
        [NOUMENA_MODEL_ID]: {
          id: "custom-kimi-api-id",
          name: "Custom Kimi",
          limit: {
            context: 123,
            output: 456,
          },
          temperature: true,
        },
        "user-model": {
          name: "User Model",
          limit: {
            context: 10,
            output: 20,
          },
        },
      },
      whitelist: ["user-model"],
    });
  });

  it("preserves an explicit user Noumena provider api override", async () => {
    const config: Config = {
      provider: {
        [NOUMENA_PROVIDER_ID]: {
          api: "https://api.user.explicit.noumena.test/v1",
          options: {
            baseURL: "https://api.user.options.noumena.test/v1",
          },
        },
      },
    };

    await applyPluginConfig(config);

    expect(config.provider?.[NOUMENA_PROVIDER_ID]?.api).toBe(
      "https://api.user.explicit.noumena.test/v1",
    );
    expect(
      config.provider?.[NOUMENA_PROVIDER_ID]?.options?.baseURL,
    ).toBe("https://api.user.options.noumena.test/v1");
  });

  it("uses NOUMENA_BASE_URL for the injected provider base URL", async () => {
    vi.stubEnv("NOUMENA_BASE_URL", " https://api.noumena.test/v1/ ");
    const config: Config = {};

    await applyPluginConfig(config);

    expect(
      config.provider?.[NOUMENA_PROVIDER_ID]?.api,
    ).toBe("https://api.noumena.test/v1");
    expect(
      config.provider?.[NOUMENA_PROVIDER_ID]?.options?.baseURL,
    ).toBe("https://api.noumena.test/v1");
  });

  it("registers Kimi model defaults through the config hook", async () => {
    const config: Config = {};

    await applyPluginConfig(config);

    const model =
      config.provider?.[NOUMENA_PROVIDER_ID]?.models?.[NOUMENA_MODEL_ID];
    expect(model).toBeDefined();
    expect(model).toMatchObject({
      id: NOUMENA_MODEL_API_ID,
      name: NOUMENA_MODEL_NAME,
      limit: {
        context: 200_000,
        output: 256_000,
      },
    });
    expect(model).not.toHaveProperty("cost");
  });

  it("uses a trimmed NOUMENA_BASE_URL override when provided", () => {
    expect(
      resolveNoumenaBaseURL({
        NOUMENA_BASE_URL: " https://api.noumena.test/v1/ ",
      }),
    ).toBe("https://api.noumena.test/v1");
  });

  it("falls back to the production API base URL for blank overrides", () => {
    expect(resolveNoumenaBaseURL({ NOUMENA_BASE_URL: "   " })).toBe(
      DEFAULT_NOUMENA_BASE_URL,
    );
  });
});
