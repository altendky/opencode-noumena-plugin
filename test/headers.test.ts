import { describe, expect, it } from "vitest";
import {
  withNoumenaApiKeyHeaders,
  withNoumenaApiKeyRequestInit,
  withNoumenaOAuthHeaders,
  withNoumenaOAuthRequestInit,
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
    const dummySdkApiKey = "dummy-sdk-api-key";
    const headers = withNoumenaOAuthHeaders(
      "noumena-token",
      new Headers([
        ["AUTHORIZATION", `Bearer ${dummySdkApiKey}`],
        ["X-API-KEY", dummySdkApiKey],
        ["content-type", "application/json"],
      ]),
    );

    expect(headers.get("authorization")).toBe("Bearer noumena-token");
    expect(headers.get("x-api-key")).toBeNull();
    expect(headers.get("anthropic-beta")).toBe("oauth-2025-04-20");
    expect(headers.get("content-type")).toBe("application/json");
    expect(Array.from(headers.values()).join("\n")).not.toContain(
      dummySdkApiKey,
    );
  });

  it("strips duplicate SDK auth headers from tuple header input", () => {
    const headers = withNoumenaOAuthHeaders("noumena-token", [
      ["Authorization", "Bearer first-sdk-key"],
      ["authorization", "Bearer second-sdk-key"],
      ["X-API-KEY", "first-sdk-api-key"],
      ["x-api-key", "second-sdk-api-key"],
      ["accept", "application/json"],
    ]);

    expect(headers.get("authorization")).toBe("Bearer noumena-token");
    expect(headers.get("x-api-key")).toBeNull();
    expect(headers.get("accept")).toBe("application/json");
    const headerValues = Array.from(headers.values()).join("\n");
    expect(headerValues).not.toContain("sdk-key");
    expect(headerValues).not.toContain("sdk-api-key");
  });

  it("does not mutate an input Headers object", () => {
    const input = new Headers({ Authorization: "Bearer sdk-key" });

    const output = withNoumenaApiKeyHeaders("noumena-key", input);

    expect(input.get("authorization")).toBe("Bearer sdk-key");
    expect(output.get("authorization")).toBeNull();
  });

  it("copies API-key request init while preserving fetch options", () => {
    const body = JSON.stringify({ prompt: "hello" });
    const signal = new AbortController().signal;
    const input: RequestInit = {
      body,
      credentials: "include",
      headers: new Headers({
        Accept: "application/json",
        Authorization: "Bearer sdk-key",
        "x-api-key": "sdk-api-key",
      }),
      method: "POST",
      signal,
    };

    const output = withNoumenaApiKeyRequestInit("noumena-key", input);
    const headers = output.headers as Headers;

    expect(output).not.toBe(input);
    expect(output.body).toBe(body);
    expect(output.credentials).toBe("include");
    expect(output.method).toBe("POST");
    expect(output.signal).toBe(signal);
    expect(headers.get("authorization")).toBeNull();
    expect(headers.get("x-api-key")).toBe("noumena-key");
    expect(headers.get("accept")).toBe("application/json");
    const inputHeaders = input.headers as Headers;
    expect(inputHeaders.get("authorization")).toBe("Bearer sdk-key");
    expect(inputHeaders.get("x-api-key")).toBe("sdk-api-key");
  });

  it("copies OAuth request init while preserving fetch options", () => {
    const signal = new AbortController().signal;
    const input: RequestInit = {
      cache: "no-store",
      headers: {
        Authorization: "Bearer dummy-sdk-api-key",
        "x-api-key": "dummy-sdk-api-key",
        "x-request-id": "request-id",
      },
      keepalive: true,
      signal,
    };

    const output = withNoumenaOAuthRequestInit("noumena-token", input);
    const headers = output.headers as Headers;

    expect(output).not.toBe(input);
    expect(output.cache).toBe("no-store");
    expect(output.keepalive).toBe(true);
    expect(output.signal).toBe(signal);
    expect(headers.get("authorization")).toBe("Bearer noumena-token");
    expect(headers.get("x-api-key")).toBeNull();
    expect(headers.get("anthropic-beta")).toBe("oauth-2025-04-20");
    expect(headers.get("x-request-id")).toBe("request-id");
    expect(Array.from(headers.values()).join("\n")).not.toContain(
      "dummy-sdk-api-key",
    );
  });
});
