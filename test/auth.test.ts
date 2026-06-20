import type { PluginInput } from "@opencode-ai/plugin";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NOUMENA_PROVIDER_ID } from "../src/config.js";
import NoumenaPlugin from "../src/index.js";

async function loadAuthHook() {
  const hooks = await NoumenaPlugin({} as PluginInput);
  if (!hooks.auth) {
    throw new Error("Noumena plugin did not register an auth hook");
  }

  return hooks.auth;
}

describe("Noumena auth hook", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registers a plugin-owned stored API-key auth method", async () => {
    const auth = await loadAuthHook();

    expect(auth.provider).toBe(NOUMENA_PROVIDER_ID);
    expect(auth.methods).toEqual([
      {
        type: "api",
        label: "Noumena API key",
      },
    ]);
  });

  it("loads stored API keys into an x-api-key fetch override", async () => {
    const auth = await loadAuthHook();
    if (!auth.loader) {
      throw new Error("Noumena auth hook did not register a loader");
    }

    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response("ok", { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const signal = new AbortController().signal;
    const body = JSON.stringify({ model: "kimi-2.7-coder" });
    const options = await auth.loader(
      async () => ({ type: "api", key: "stored-noumena-key" }),
      {} as Parameters<typeof auth.loader>[1],
    );

    const customFetch = options.fetch as typeof fetch;
    await customFetch("https://api.noumena.test/v1/chat/completions", {
      body,
      headers: {
        Authorization: "Bearer sdk-key",
        "Content-Type": "application/json",
        "x-api-key": "sdk-api-key",
      },
      method: "POST",
      signal,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const call = fetchMock.mock.calls[0] as Parameters<typeof fetch>;
    const init = call[1];
    const headers = new Headers(init?.headers);
    expect(call[0]).toBe("https://api.noumena.test/v1/chat/completions");
    expect(init?.body).toBe(body);
    expect(init?.method).toBe("POST");
    expect(init?.signal).toBe(signal);
    expect(headers.get("authorization")).toBeNull();
    expect(headers.get("x-api-key")).toBe("stored-noumena-key");
    expect(headers.get("content-type")).toBe("application/json");
  });
});
