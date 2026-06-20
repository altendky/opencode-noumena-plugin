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
    vi.unstubAllGlobals();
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

  it("installs an env-only API-key fetch override outside auth.loader", async () => {
    vi.stubEnv("NOUMENA_API_KEY", " env-noumena-key ");
    vi.stubEnv("NOUMENA_BASE_URL", " https://api.env.noumena.test/v1/ ");
    const config: Config = {};

    await applyPluginConfig(config);

    const provider = config.provider?.[NOUMENA_PROVIDER_ID];
    expect(provider?.api).toBe("https://api.env.noumena.test/v1");
    expect(provider?.options?.baseURL).toBe("https://api.env.noumena.test/v1");
    expect(provider?.options?.apiKey).toBeUndefined();
    expect(typeof provider?.options?.fetch).toBe("function");

    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response("ok", { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const signal = new AbortController().signal;
    const body = JSON.stringify({ model: "kimi-2.7-coder" });
    const customFetch = provider?.options?.fetch;
    if (typeof customFetch !== "function") {
      throw new Error("Noumena env-only fetch override was not installed");
    }

    await (customFetch as typeof fetch)(
      "https://api.env.noumena.test/v1/chat/completions",
      {
        body,
        headers: {
          Authorization: "Bearer sdk-env-key",
          "Content-Type": "application/json",
          "x-api-key": "sdk-env-key",
        },
        method: "POST",
        signal,
      },
    );

    expect(fetchMock).toHaveBeenCalledOnce();
    const call = fetchMock.mock.calls[0] as Parameters<typeof fetch>;
    const init = call[1];
    const headers = new Headers(init?.headers);
    expect(call[0]).toBe("https://api.env.noumena.test/v1/chat/completions");
    expect(init?.body).toBe(body);
    expect(init?.method).toBe("POST");
    expect(init?.signal).toBe(signal);
    expect(headers.get("authorization")).toBeNull();
    expect(headers.get("x-api-key")).toBe("env-noumena-key");
    expect(headers.get("content-type")).toBe("application/json");
  });

  it("preserves a user configured Noumena fetch override", async () => {
    vi.stubEnv("NOUMENA_API_KEY", "env-noumena-key");
    const userFetch = vi.fn<typeof fetch>(
      async () => new Response("ok", { status: 200 }),
    );
    const config: Config = {
      provider: {
        [NOUMENA_PROVIDER_ID]: {
          options: {
            baseURL: "https://api.user.noumena.test/v1",
            fetch: userFetch,
          },
        },
      },
    };

    await applyPluginConfig(config);

    expect(config.provider?.[NOUMENA_PROVIDER_ID]?.options?.fetch).toBe(
      userFetch,
    );
  });

  it("uses the final provider env list for the env-only fetch override", async () => {
    vi.stubEnv("NOUMENA_API_KEY", "default-env-key");
    vi.stubEnv("CUSTOM_NOUMENA_API_KEY", "custom-env-key");
    const config: Config = {
      provider: {
        [NOUMENA_PROVIDER_ID]: {
          env: ["CUSTOM_NOUMENA_API_KEY"],
        },
      },
    };

    await applyPluginConfig(config);

    const customFetch = config.provider?.[NOUMENA_PROVIDER_ID]?.options?.fetch;
    if (typeof customFetch !== "function") {
      throw new Error("Noumena env-only fetch override was not installed");
    }
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response("ok", { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await (customFetch as typeof fetch)("https://api.noumena.test/v1/models", {
      headers: {
        Authorization: "Bearer default-env-key",
      },
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const init = fetchMock.mock.calls[0]?.[1];
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBeNull();
    expect(headers.get("x-api-key")).toBe("custom-env-key");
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
