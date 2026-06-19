import { describe, expect, it } from "vitest";
import {
  DEFAULT_NOUMENA_BASE_URL,
  NOUMENA_MODEL_API_ID,
  NOUMENA_MODEL_ID,
} from "../src/config.js";
import {
  createNoumenaProviderDefaults,
  resolveNoumenaBaseURL,
} from "../src/provider.js";

describe("Noumena provider defaults", () => {
  it("defines the planned provider and Kimi model metadata", () => {
    const provider = createNoumenaProviderDefaults({});

    expect(provider).toMatchObject({
      id: "noumena",
      name: "Noumena",
      env: ["NOUMENA_API_KEY"],
      npm: "@ai-sdk/openai-compatible",
      options: {
        baseURL: DEFAULT_NOUMENA_BASE_URL,
      },
    });
    const model = provider.models?.[NOUMENA_MODEL_ID];
    expect(model).toBeDefined();
    expect(model).toMatchObject({
      id: NOUMENA_MODEL_API_ID,
      name: "Kimi 2.7 Coder",
      limit: {
        context: 200_000,
        output: 256_000,
      },
    });
  });

  it("uses a trimmed NOUMENA_BASE_URL override when provided", () => {
    expect(
      resolveNoumenaBaseURL({ NOUMENA_BASE_URL: " https://api.noumena.test/v1/ " }),
    ).toBe("https://api.noumena.test/v1");
  });

  it("falls back to the production API base URL for blank overrides", () => {
    expect(resolveNoumenaBaseURL({ NOUMENA_BASE_URL: "   " })).toBe(
      DEFAULT_NOUMENA_BASE_URL,
    );
  });
});
