import { createServer } from "node:http";

import type { AuthHook, PluginInput } from "@opencode-ai/plugin";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  NOUMENA_API_KEY_METHOD_LABEL,
  NOUMENA_OAUTH_BROWSER_METHOD_LABEL,
  NOUMENA_PROVIDER_ID,
} from "../src/config.js";
import NoumenaPlugin from "../src/index.js";

interface MockAuthSetOptions {
  body?: unknown;
  path: {
    id: string;
  };
}

function createAuthSetResult(data: boolean | undefined, error?: unknown) {
  return {
    data,
    error,
    request: new Request("http://opencode.test/auth/noumena"),
    response: new Response(null, { status: error ? 400 : 200 }),
  };
}

function createMockPluginInput(
  authSet = vi.fn(async (_options: MockAuthSetOptions) =>
    createAuthSetResult(true),
  ),
) {
  return {
    authSet,
    input: {
      client: {
        auth: {
          set: authSet,
        },
      },
    } as unknown as PluginInput,
  };
}

async function loadAuthHook(input: PluginInput = {} as PluginInput) {
  const hooks = await NoumenaPlugin(input);
  if (!hooks.auth) {
    throw new Error("Noumena plugin did not register an auth hook");
  }

  return hooks.auth;
}

function getBrowserOAuthMethod(auth: AuthHook) {
  const method = auth.methods.find(
    (candidate) =>
      candidate.type === "oauth" &&
      candidate.label === NOUMENA_OAUTH_BROWSER_METHOD_LABEL,
  );

  if (!method || method.type !== "oauth") {
    throw new Error("Noumena browser OAuth method was not registered");
  }

  return method;
}

interface MockTokenRequest {
  body: string;
  headers: Headers;
  method: string;
  url: string;
}

async function startMockTokenServer() {
  let resolveRequest: (request: MockTokenRequest) => void = () => {};
  const request = new Promise<MockTokenRequest>((resolve) => {
    resolveRequest = resolve;
  });
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.from(chunk));
    }

    resolveRequest({
      body: Buffer.concat(chunks).toString("utf8"),
      headers: new Headers(req.headers as HeadersInit),
      method: req.method ?? "",
      url: req.url ?? "",
    });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        access_token: "mock-access-token",
        refresh_token: "mock-refresh-token",
        expires_in: 3600,
        account_id: "mock-account",
        enterprise_url: "https://enterprise.noumena.test",
      }),
    );
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Mock token server did not bind a TCP port");
  }

  return {
    issuerBaseURL: `http://127.0.0.1:${address.port}`,
    waitForRequest: () => request,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

describe("Noumena auth hook", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("registers plugin-owned API-key and browser OAuth auth methods", async () => {
    const auth = await loadAuthHook();

    expect(auth.provider).toBe(NOUMENA_PROVIDER_ID);
    expect(auth.methods).toContainEqual({
      type: "api",
      label: NOUMENA_API_KEY_METHOD_LABEL,
    });
    expect(auth.methods).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "oauth",
          label: NOUMENA_OAUTH_BROWSER_METHOD_LABEL,
        }),
      ]),
    );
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

  it("loads stored OAuth credentials into a bearer fetch override", async () => {
    const { authSet, input } = createMockPluginInput();
    const auth = await loadAuthHook(input);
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
      async () => ({
        type: "oauth",
        access: "stored-access-token",
        refresh: "stored-refresh-token",
        expires: Date.now() + 60_000,
      }),
      {} as Parameters<typeof auth.loader>[1],
    );

    if (typeof options.apiKey !== "string") {
      throw new Error("Noumena OAuth loader did not return a dummy API key");
    }
    const dummyApiKey = options.apiKey;

    expect(dummyApiKey).not.toBe("stored-access-token");

    const customFetch = options.fetch as typeof fetch;
    await customFetch("https://api.noumena.test/v1/chat/completions", {
      body,
      headers: {
        Authorization: `Bearer ${dummyApiKey}`,
        "Content-Type": "application/json",
        "x-api-key": dummyApiKey,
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
    expect(headers.get("authorization")).toBe("Bearer stored-access-token");
    expect(headers.get("x-api-key")).toBeNull();
    expect(headers.get("anthropic-beta")).toBe("oauth-2025-04-20");
    expect(headers.get("content-type")).toBe("application/json");
    expect(Array.from(headers.values()).join("\n")).not.toContain(dummyApiKey);
    expect(authSet).not.toHaveBeenCalled();
  });

  it("refreshes expired OAuth credentials, persists them, and uses the refreshed access token", async () => {
    vi.stubEnv("NOUMENA_ISSUER_BASE_URL", "https://issuer.noumena.test");
    const { authSet, input } = createMockPluginInput();
    const tokenBodies: URLSearchParams[] = [];
    const tokenHeaders: Headers[] = [];
    const modelHeaders: Headers[] = [];
    const fetchMock = vi.fn<typeof fetch>(
      async (request: RequestInfo | URL, init?: RequestInit) => {
        const url = request instanceof Request ? request.url : String(request);

        if (url === "https://issuer.noumena.test/oauth/token") {
          tokenBodies.push(init?.body as URLSearchParams);
          tokenHeaders.push(new Headers(init?.headers));
          return new Response(
            JSON.stringify({
              access_token: "refreshed-access-token",
              expires_in: 120,
            }),
            { headers: { "content-type": "application/json" } },
          );
        }

        modelHeaders.push(new Headers(init?.headers));
        return new Response("ok", { status: 200 });
      },
    );
    vi.stubGlobal("fetch", fetchMock);
    const auth = await loadAuthHook(input);
    if (!auth.loader) {
      throw new Error("Noumena auth hook did not register a loader");
    }

    const options = await auth.loader(
      async () => ({
        type: "oauth",
        access: "expired-access-token",
        accountId: "stored-account-id",
        refresh: "stored-refresh-token",
        expires: Date.now() - 1,
      }),
      {} as Parameters<typeof auth.loader>[1],
    );

    expect(tokenBodies).toHaveLength(1);
    expect(tokenBodies[0]?.get("grant_type")).toBe("refresh_token");
    expect(tokenBodies[0]?.get("refresh_token")).toBe("stored-refresh-token");
    expect(tokenHeaders[0]?.get("anthropic-beta")).toBe("oauth-2025-04-20");
    expect(authSet).toHaveBeenCalledOnce();
    const persisted = authSet.mock.calls[0]?.[0];
    expect(persisted).toMatchObject({
      path: { id: NOUMENA_PROVIDER_ID },
      body: {
        type: "oauth",
        access: "refreshed-access-token",
        refresh: "stored-refresh-token",
        expires: expect.any(Number),
      },
    });
    expect(persisted?.body).not.toHaveProperty("accountId");

    if (typeof options.apiKey !== "string") {
      throw new Error("Noumena OAuth loader did not return a dummy API key");
    }
    const customFetch = options.fetch as typeof fetch;
    await customFetch("https://api.noumena.test/v1/chat/completions", {
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "x-api-key": options.apiKey,
      },
    });

    expect(modelHeaders).toHaveLength(1);
    expect(modelHeaders[0]?.get("authorization")).toBe(
      "Bearer refreshed-access-token",
    );
    expect(modelHeaders[0]?.get("x-api-key")).toBeNull();
  });

  it("persists rotated refresh tokens from OAuth refresh responses", async () => {
    vi.stubEnv("NOUMENA_ISSUER_BASE_URL", "https://issuer.noumena.test");
    const { authSet, input } = createMockPluginInput();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(
        async () =>
          new Response(
            JSON.stringify({
              access_token: "rotated-access-token",
              refresh_token: "rotated-refresh-token",
              expires_in: 120,
            }),
            { headers: { "content-type": "application/json" } },
          ),
      ),
    );
    const auth = await loadAuthHook(input);
    if (!auth.loader) {
      throw new Error("Noumena auth hook did not register a loader");
    }

    await auth.loader(
      async () => ({
        type: "oauth",
        access: "expired-access-token",
        refresh: "stored-refresh-token",
        expires: Date.now() - 1,
      }),
      {} as Parameters<typeof auth.loader>[1],
    );

    expect(authSet).toHaveBeenCalledOnce();
    expect(authSet.mock.calls[0]?.[0]).toMatchObject({
      body: {
        type: "oauth",
        access: "rotated-access-token",
        refresh: "rotated-refresh-token",
      },
    });
  });

  it("fails expired OAuth loading when token refresh fails", async () => {
    vi.stubEnv("NOUMENA_ISSUER_BASE_URL", "https://issuer.noumena.test");
    const { authSet, input } = createMockPluginInput();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        new Response("unauthorized", { status: 401 }),
      ),
    );
    const auth = await loadAuthHook(input);
    if (!auth.loader) {
      throw new Error("Noumena auth hook did not register a loader");
    }

    await expect(
      auth.loader(
        async () => ({
          type: "oauth",
          access: "expired-access-token",
          refresh: "stored-refresh-token",
          expires: Date.now() - 1,
        }),
        {} as Parameters<typeof auth.loader>[1],
      ),
    ).rejects.toThrow("Noumena OAuth token refresh failed with HTTP 401");
    expect(authSet).not.toHaveBeenCalled();
  });

  it("fails expired OAuth loading when refreshed credentials cannot be persisted", async () => {
    vi.stubEnv("NOUMENA_ISSUER_BASE_URL", "https://issuer.noumena.test");
    const authSet = vi.fn(async (_options: MockAuthSetOptions) =>
      createAuthSetResult(undefined, { message: "bad request" }),
    );
    const { input } = createMockPluginInput(authSet);
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(
        async () =>
          new Response(
            JSON.stringify({
              access_token: "refreshed-access-token",
              expires_in: 120,
            }),
            { headers: { "content-type": "application/json" } },
          ),
      ),
    );
    const auth = await loadAuthHook(input);
    if (!auth.loader) {
      throw new Error("Noumena auth hook did not register a loader");
    }

    await expect(
      auth.loader(
        async () => ({
          type: "oauth",
          access: "expired-access-token",
          refresh: "stored-refresh-token",
          expires: Date.now() - 1,
        }),
        {} as Parameters<typeof auth.loader>[1],
      ),
    ).rejects.toThrow("Failed to persist refreshed Noumena OAuth credentials");
    expect(authSet).toHaveBeenCalledOnce();
  });

  it("coalesces concurrent expired OAuth refreshes in one plugin process", async () => {
    vi.stubEnv("NOUMENA_ISSUER_BASE_URL", "https://issuer.noumena.test");
    const { authSet, input } = createMockPluginInput();
    let resolveRefresh: (() => void) | undefined;
    const refreshReady = new Promise<void>((resolve) => {
      resolveRefresh = resolve;
    });
    const tokenBodies: URLSearchParams[] = [];
    const modelHeaders: Headers[] = [];
    const fetchMock = vi.fn<typeof fetch>(
      async (request: RequestInfo | URL, init?: RequestInit) => {
        const url = request instanceof Request ? request.url : String(request);

        if (url === "https://issuer.noumena.test/oauth/token") {
          tokenBodies.push(init?.body as URLSearchParams);
          await refreshReady;
          return new Response(
            JSON.stringify({
              access_token: "coalesced-access-token",
              refresh_token: "coalesced-refresh-token",
              expires_in: 120,
            }),
            { headers: { "content-type": "application/json" } },
          );
        }

        modelHeaders.push(new Headers(init?.headers));
        return new Response("ok", { status: 200 });
      },
    );
    vi.stubGlobal("fetch", fetchMock);
    const auth = await loadAuthHook(input);
    if (!auth.loader) {
      throw new Error("Noumena auth hook did not register a loader");
    }
    const loadExpiredAuth = async () => ({
      type: "oauth" as const,
      access: "expired-access-token",
      refresh: "stored-refresh-token",
      expires: Date.now() - 1,
    });

    const first = auth.loader(
      loadExpiredAuth,
      {} as Parameters<typeof auth.loader>[1],
    );
    const second = auth.loader(
      loadExpiredAuth,
      {} as Parameters<typeof auth.loader>[1],
    );
    await Promise.resolve();
    resolveRefresh?.();
    const [firstOptions, secondOptions] = await Promise.all([first, second]);

    expect(tokenBodies).toHaveLength(1);
    expect(tokenBodies[0]?.get("refresh_token")).toBe("stored-refresh-token");
    expect(authSet).toHaveBeenCalledOnce();
    expect(authSet.mock.calls[0]?.[0]).toMatchObject({
      body: {
        access: "coalesced-access-token",
        refresh: "coalesced-refresh-token",
      },
    });

    await Promise.all([
      (firstOptions.fetch as typeof fetch)(
        "https://api.noumena.test/v1/chat/completions",
      ),
      (secondOptions.fetch as typeof fetch)(
        "https://api.noumena.test/v1/chat/completions",
      ),
    ]);

    expect(modelHeaders.map((headers) => headers.get("authorization"))).toEqual([
      "Bearer coalesced-access-token",
      "Bearer coalesced-access-token",
    ]);
  });

  it("exchanges a browser OAuth callback code into opencode OAuth credentials", async () => {
    const tokenServer = await startMockTokenServer();
    vi.stubEnv("NOUMENA_ISSUER_BASE_URL", tokenServer.issuerBaseURL);
    vi.stubEnv("NOUMENA_OAUTH_WEB_BASE_URL", "https://auth.noumena.test");
    vi.stubEnv("NOUMENA_OAUTH_CLIENT_ID", "mock-client-id");
    const auth = await loadAuthHook();
    const method = getBrowserOAuthMethod(auth);

    try {
      const authorization = await method.authorize();
      const authorizationURL = new URL(authorization.url);
      const redirectURI = authorizationURL.searchParams.get("redirect_uri");
      const state = authorizationURL.searchParams.get("state");

      expect(authorization.method).toBe("auto");
      if (authorization.method !== "auto") {
        throw new Error("Expected the Noumena browser OAuth method to use auto mode");
      }
      expect(`${authorizationURL.origin}${authorizationURL.pathname}`).toBe(
        "https://auth.noumena.test/oauth/authorize",
      );
      expect(authorizationURL.searchParams.get("client_id")).toBe(
        "mock-client-id",
      );
      expect(redirectURI).toMatch(/^http:\/\/(?:127\.0\.0\.1|\[::1])\:\d+\/callback$/);
      expect(state).toBeTruthy();
      expect(
        authorizationURL.searchParams.get("code_challenge_method"),
      ).toBe("S256");

      if (!redirectURI || !state) {
        throw new Error("Authorization URL did not include redirect_uri and state");
      }

      const callback = authorization.callback();
      const browserResponse = await fetch(
        `${redirectURI}?code=mock-authorization-code&state=${state}`,
      );

      expect(browserResponse.status).toBe(200);
      await expect(callback).resolves.toEqual({
        type: "success",
        provider: NOUMENA_PROVIDER_ID,
        access: "mock-access-token",
        refresh: "mock-refresh-token",
        expires: expect.any(Number),
        accountId: "mock-account",
        enterpriseUrl: "https://enterprise.noumena.test",
      });

      const tokenRequest = await tokenServer.waitForRequest();
      const body = new URLSearchParams(tokenRequest.body);

      expect(tokenRequest.method).toBe("POST");
      expect(tokenRequest.url).toBe("/oauth/token");
      expect(tokenRequest.headers.get("anthropic-beta")).toBe(
        "oauth-2025-04-20",
      );
      expect(body.get("grant_type")).toBe("authorization_code");
      expect(body.get("code")).toBe("mock-authorization-code");
      expect(body.get("redirect_uri")).toBe(redirectURI);
      expect(body.get("client_id")).toBe("mock-client-id");
      expect(body.get("code_verifier")).toBeTruthy();
    } finally {
      await tokenServer.close();
    }
  });

  it("returns failed when browser OAuth callback validation fails", async () => {
    vi.stubEnv("NOUMENA_OAUTH_WEB_BASE_URL", "https://auth.noumena.test");
    const auth = await loadAuthHook();
    const method = getBrowserOAuthMethod(auth);
    const authorization = await method.authorize();
    if (authorization.method !== "auto") {
      throw new Error("Expected the Noumena browser OAuth method to use auto mode");
    }
    const authorizationURL = new URL(authorization.url);
    const redirectURI = authorizationURL.searchParams.get("redirect_uri");

    if (!redirectURI) {
      throw new Error("Authorization URL did not include redirect_uri");
    }

    const callback = authorization.callback();
    const browserResponse = await fetch(
      `${redirectURI}?code=mock-authorization-code&state=attacker-state`,
    );

    expect(browserResponse.status).toBe(400);
    await expect(callback).resolves.toEqual({ type: "failed" });
    await expect(fetch(redirectURI)).rejects.toThrow();
  });
});
