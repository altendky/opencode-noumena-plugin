import { describe, expect, it } from "vitest";
import {
  withNoumenaApiKeyHeaders,
  withNoumenaOAuthHeaders,
} from "../src/headers.js";

describe("Noumena header helpers", () => {
  it("sends API keys as x-api-key and removes SDK auth headers", () => {
    const headers = withNoumenaApiKeyHeaders("noumena-key", {
      Authorization: "Bearer sdk-key",
      Accept: "application/json",
      "x-api-key": "sdk-api-key",
    });

    expect(headers.get("authorization")).toBeNull();
    expect(headers.get("x-api-key")).toBe("noumena-key");
    expect(headers.get("accept")).toBe("application/json");
  });

  it("sends OAuth tokens as bearer auth with Noumena beta headers", () => {
    const headers = withNoumenaOAuthHeaders(
      "noumena-token",
      new Headers([
        ["AUTHORIZATION", "Bearer sdk-key"],
        ["X-API-KEY", "sdk-api-key"],
        ["content-type", "application/json"],
      ]),
    );

    expect(headers.get("authorization")).toBe("Bearer noumena-token");
    expect(headers.get("x-api-key")).toBeNull();
    expect(headers.get("anthropic-beta")).toBe("oauth-2025-04-20");
    expect(headers.get("content-type")).toBe("application/json");
  });

  it("does not mutate an input Headers object", () => {
    const input = new Headers({ Authorization: "Bearer sdk-key" });

    const output = withNoumenaApiKeyHeaders("noumena-key", input);

    expect(input.get("authorization")).toBe("Bearer sdk-key");
    expect(output.get("authorization")).toBeNull();
  });
});
