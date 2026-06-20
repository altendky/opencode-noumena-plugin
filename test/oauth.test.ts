import { connect, type Socket } from "node:net";

import { describe, expect, it } from "vitest";
import { NOUMENA_OAUTH_SCOPES } from "../src/config.js";
import {
  createNoumenaAuthorizationURL,
  createNoumenaOAuthDefaults,
  createNoumenaOAuthState,
  createNoumenaPkceChallenge,
  createNoumenaPkcePair,
  createNoumenaTokenExchangeRequest,
  createNoumenaTokenRefreshRequest,
  exchangeNoumenaOAuthCode,
  formatNoumenaLoopbackRedirectURI,
  parseNoumenaOAuthCallback,
  refreshNoumenaOAuthToken,
  selectNoumenaLoopbackAddress,
  startNoumenaOAuthCallbackServer,
} from "../src/oauth.js";

async function expectLoopbackServerClosed(url: string): Promise<void> {
  await expect(fetch(url)).rejects.toThrow();
}

function openSocket(port: number): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = connect(port, "127.0.0.1");
    const onError = (error: Error) => {
      socket.destroy();
      reject(error);
    };

    socket.once("error", onError);
    socket.once("connect", () => {
      socket.off("error", onError);
      resolve(socket);
    });
  });
}

async function withTestTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error(`Timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timeout) {
      clearTimeout(timeout);
    }
  }
}

describe("Noumena OAuth defaults", () => {
  it("matches the planned ncode OAuth endpoints and client", () => {
    const defaults = createNoumenaOAuthDefaults({});

    expect(defaults.authorizationUrl).toBe(
      "https://code.noumena.com/oauth/authorize",
    );
    expect(defaults.tokenUrl).toBe("https://code.noumena.com/oauth/token");
    expect(defaults.clientId).toBe("noumena-code");
    expect(defaults.betaHeader).toBe("oauth-2025-04-20");
    expect(defaults.scopes).toContain("org:create_api_key");
    expect(defaults.scopes).toContain("user:sessions:ncode");
    expect(defaults.scopes).toEqual(NOUMENA_OAUTH_SCOPES);
  });

  it("supports test and staging OAuth environment overrides", () => {
    const defaults = createNoumenaOAuthDefaults({
      NOUMENA_ISSUER_BASE_URL: " https://issuer.noumena.test/ ",
      NOUMENA_OAUTH_WEB_BASE_URL: " https://web.noumena.test/ ",
      NOUMENA_OAUTH_CLIENT_ID: "noumena-test-client",
    });

    expect(defaults.authorizationUrl).toBe(
      "https://web.noumena.test/oauth/authorize",
    );
    expect(defaults.tokenUrl).toBe("https://issuer.noumena.test/oauth/token");
    expect(defaults.clientId).toBe("noumena-test-client");
  });

  it("builds PKCE S256 values and OAuth state without padding", () => {
    expect(
      createNoumenaPkceChallenge(
        "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
      ),
    ).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");

    const pkce = createNoumenaPkcePair(new Uint8Array(32).fill(255));

    expect(pkce.method).toBe("S256");
    expect(pkce.verifier).not.toContain("=");
    expect(pkce.challenge).toBe(createNoumenaPkceChallenge(pkce.verifier));
    expect(createNoumenaOAuthState(Uint8Array.of(255, 238, 221))).toBe(
      "_-7d",
    );
  });

  it("constructs an authorization URL with PKCE, state, redirect URI, and scopes", () => {
    const redirectURI = "http://127.0.0.1:49152/callback";
    const url = createNoumenaAuthorizationURL({
      defaults: createNoumenaOAuthDefaults({}),
      redirectURI,
      pkce: {
        verifier: "verifier",
        challenge: "challenge",
        method: "S256",
      },
      state: "state-value",
    });

    expect(`${url.origin}${url.pathname}`).toBe(
      "https://code.noumena.com/oauth/authorize",
    );
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("client_id")).toBe("noumena-code");
    expect(url.searchParams.get("redirect_uri")).toBe(redirectURI);
    expect(url.searchParams.get("scope")).toBe(NOUMENA_OAUTH_SCOPES.join(" "));
    expect(url.searchParams.get("code_challenge")).toBe("challenge");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("state")).toBe("state-value");
  });

  it("prefers IPv4 loopback and formats IPv4 and IPv6 redirect URIs", () => {
    expect(selectNoumenaLoopbackAddress({ ipv4: true, ipv6: true })).toBe(
      "127.0.0.1",
    );
    expect(selectNoumenaLoopbackAddress({ ipv4: false, ipv6: true })).toBe(
      "::1",
    );
    expect(formatNoumenaLoopbackRedirectURI("127.0.0.1", 49152)).toBe(
      "http://127.0.0.1:49152/callback",
    );
    expect(formatNoumenaLoopbackRedirectURI("::1", 49152)).toBe(
      "http://[::1]:49152/callback",
    );
  });

  it("rejects unsafe loopback bindings before a callback server is started", async () => {
    expect(() => selectNoumenaLoopbackAddress({ ipv4: false, ipv6: false })).toThrow(
      /No explicit loopback address/,
    );
    expect(() => formatNoumenaLoopbackRedirectURI("localhost", 49152)).toThrow(
      /Unsupported Noumena OAuth loopback address/,
    );
    expect(() => formatNoumenaLoopbackRedirectURI("0.0.0.0", 49152)).toThrow(
      /Unsupported Noumena OAuth loopback address/,
    );
    expect(() => formatNoumenaLoopbackRedirectURI("127.0.0.1", 0)).toThrow(
      /Invalid Noumena OAuth loopback port/,
    );
    await expect(
      startNoumenaOAuthCallbackServer({
        address: "0.0.0.0" as never,
        state: "expected",
      }),
    ).rejects.toThrow(/Unsupported Noumena OAuth loopback address/);
  });

  it("validates callback state before accepting an authorization code", () => {
    expect(
      parseNoumenaOAuthCallback(
        "http://127.0.0.1:49152/callback?code=code&state=expected",
        "expected",
      ),
    ).toEqual({ type: "success", code: "code", state: "expected" });

    expect(
      parseNoumenaOAuthCallback(
        "http://127.0.0.1:49152/callback?code=code&state=attacker",
        "expected",
      ),
    ).toEqual({ type: "error", reason: "state_mismatch", state: "attacker" });
  });

  it("reports callback failure cases without accepting missing or errored codes", () => {
    expect(
      parseNoumenaOAuthCallback(
        "http://127.0.0.1:49152/callback?code=code",
        "expected",
      ),
    ).toEqual({ type: "error", reason: "missing_state" });

    expect(
      parseNoumenaOAuthCallback(
        "http://127.0.0.1:49152/callback?error=access_denied&error_description=Denied&state=expected",
        "expected",
      ),
    ).toEqual({
      type: "error",
      reason: "oauth_error",
      state: "expected",
      error: "access_denied",
      errorDescription: "Denied",
    });

    expect(
      parseNoumenaOAuthCallback(
        "http://127.0.0.1:49152/callback?state=expected",
        "expected",
      ),
    ).toEqual({ type: "error", reason: "missing_code", state: "expected" });
  });

  it("creates a token exchange request with the Noumena OAuth beta header", () => {
    const request = createNoumenaTokenExchangeRequest({
      defaults: createNoumenaOAuthDefaults({}),
      code: "authorization-code",
      codeVerifier: "pkce-verifier",
      redirectURI: "http://[::1]:49152/callback",
    });
    const headers = new Headers(request.init.headers);

    expect(request.url).toBe("https://code.noumena.com/oauth/token");
    expect(request.init.method).toBe("POST");
    expect(request.init.body).toBe(request.body);
    expect(headers.get("content-type")).toBe(
      "application/x-www-form-urlencoded",
    );
    expect(headers.get("anthropic-beta")).toBe("oauth-2025-04-20");
    expect(request.body.get("grant_type")).toBe("authorization_code");
    expect(request.body.get("code")).toBe("authorization-code");
    expect(request.body.get("redirect_uri")).toBe(
      "http://[::1]:49152/callback",
    );
    expect(request.body.get("client_id")).toBe("noumena-code");
    expect(request.body.get("code_verifier")).toBe("pkce-verifier");
    expect(request.body.has("refresh_token")).toBe(false);
  });

  it("creates a refresh-token grant request with the Noumena OAuth beta header", () => {
    const request = createNoumenaTokenRefreshRequest({
      defaults: createNoumenaOAuthDefaults({
        NOUMENA_ISSUER_BASE_URL: "https://issuer.noumena.test",
        NOUMENA_OAUTH_CLIENT_ID: "mock-client-id",
      }),
      refreshToken: "old-refresh-token",
    });
    const headers = new Headers(request.init.headers);

    expect(request.url).toBe("https://issuer.noumena.test/oauth/token");
    expect(request.init.method).toBe("POST");
    expect(request.init.body).toBe(request.body);
    expect(headers.get("content-type")).toBe(
      "application/x-www-form-urlencoded",
    );
    expect(headers.get("anthropic-beta")).toBe("oauth-2025-04-20");
    expect(request.body.get("grant_type")).toBe("refresh_token");
    expect(request.body.get("refresh_token")).toBe("old-refresh-token");
    expect(request.body.get("client_id")).toBe("mock-client-id");
    expect(request.body.has("code")).toBe(false);
    expect(request.body.has("code_verifier")).toBe(false);
    expect(request.body.has("redirect_uri")).toBe(false);
  });

  it("exchanges token responses into opencode OAuth credential fields", async () => {
    const fetchMock = async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);

      expect(input).toBe("https://issuer.noumena.test/oauth/token");
      expect(init?.method).toBe("POST");
      expect(headers.get("anthropic-beta")).toBe("oauth-2025-04-20");
      expect(init?.body).toBeInstanceOf(URLSearchParams);

      const body = init?.body as URLSearchParams;
      expect(body.get("code")).toBe("authorization-code");
      expect(body.get("code_verifier")).toBe("pkce-verifier");

      return new Response(
        JSON.stringify({
          access_token: "access-token",
          refresh_token: "refresh-token",
          expires_in: 60,
          account_id: "account-id",
        }),
        { headers: { "content-type": "application/json" } },
      );
    };

    await expect(
      exchangeNoumenaOAuthCode({
        code: "authorization-code",
        codeVerifier: "pkce-verifier",
        defaults: createNoumenaOAuthDefaults({
          NOUMENA_ISSUER_BASE_URL: "https://issuer.noumena.test",
        }),
        fetch: fetchMock,
        now: () => 1_000,
        redirectURI: "http://127.0.0.1:49152/callback",
      }),
    ).resolves.toEqual({
      access: "access-token",
      refresh: "refresh-token",
      expires: 61_000,
      accountId: "account-id",
    });
  });

  it("refreshes OAuth tokens and preserves the previous refresh token when omitted", async () => {
    const fetchMock = async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);

      expect(input).toBe("https://issuer.noumena.test/oauth/token");
      expect(init?.method).toBe("POST");
      expect(headers.get("anthropic-beta")).toBe("oauth-2025-04-20");
      expect(init?.body).toBeInstanceOf(URLSearchParams);

      const body = init?.body as URLSearchParams;
      expect(body.get("grant_type")).toBe("refresh_token");
      expect(body.get("refresh_token")).toBe("old-refresh-token");
      expect(body.get("client_id")).toBe("noumena-code");

      return new Response(
        JSON.stringify({
          access_token: "new-access-token",
          expires_in: 120,
          enterprise_url: "https://enterprise.noumena.test",
        }),
        { headers: { "content-type": "application/json" } },
      );
    };

    await expect(
      refreshNoumenaOAuthToken({
        defaults: createNoumenaOAuthDefaults({
          NOUMENA_ISSUER_BASE_URL: "https://issuer.noumena.test",
        }),
        fetch: fetchMock,
        now: () => 2_000,
        refreshToken: "old-refresh-token",
      }),
    ).resolves.toEqual({
      access: "new-access-token",
      refresh: "old-refresh-token",
      expires: 122_000,
      enterpriseUrl: "https://enterprise.noumena.test",
    });
  });

  it("uses a rotated refresh token from refresh responses", async () => {
    const fetchMock = async () =>
      new Response(
        JSON.stringify({
          access_token: "rotated-access-token",
          refresh_token: "rotated-refresh-token",
          expires_in: 90,
        }),
        { headers: { "content-type": "application/json" } },
      );

    await expect(
      refreshNoumenaOAuthToken({
        defaults: createNoumenaOAuthDefaults({
          NOUMENA_ISSUER_BASE_URL: "https://issuer.noumena.test",
        }),
        fetch: fetchMock,
        now: () => 10_000,
        refreshToken: "old-refresh-token",
      }),
    ).resolves.toEqual({
      access: "rotated-access-token",
      refresh: "rotated-refresh-token",
      expires: 100_000,
    });
  });

  it("rejects malformed refresh tokens instead of treating them as omitted", async () => {
    const fetchMock = async () =>
      new Response(
        JSON.stringify({
          access_token: "new-access-token",
          refresh_token: "",
          expires_in: 90,
        }),
        { headers: { "content-type": "application/json" } },
      );

    await expect(
      refreshNoumenaOAuthToken({
        defaults: createNoumenaOAuthDefaults({
          NOUMENA_ISSUER_BASE_URL: "https://issuer.noumena.test",
        }),
        fetch: fetchMock,
        refreshToken: "old-refresh-token",
      }),
    ).rejects.toThrow("Noumena OAuth token response is missing refresh_token");
  });

  it("reports refresh HTTP failures without exposing token values", async () => {
    await expect(
      refreshNoumenaOAuthToken({
        defaults: createNoumenaOAuthDefaults({
          NOUMENA_ISSUER_BASE_URL: "https://issuer.noumena.test",
        }),
        fetch: async () => new Response("unauthorized", { status: 401 }),
        refreshToken: "old-refresh-token",
      }),
    ).rejects.toThrow("Noumena OAuth token refresh failed with HTTP 401");
  });

  it("times out token exchange fetches that do not resolve", async () => {
    const fetchMock = async (_input: RequestInfo | URL, init?: RequestInit) => {
      return await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true },
        );
      });
    };

    await expect(
      exchangeNoumenaOAuthCode({
        code: "authorization-code",
        codeVerifier: "pkce-verifier",
        defaults: createNoumenaOAuthDefaults({
          NOUMENA_ISSUER_BASE_URL: "https://issuer.noumena.test",
        }),
        fetch: fetchMock,
        redirectURI: "http://127.0.0.1:49152/callback",
        timeoutMs: 1,
      }),
    ).rejects.toThrow("Noumena OAuth token exchange timed out");
  });
});

describe("Noumena OAuth callback server", () => {
  it("validates callback state, renders success, and closes after success", async () => {
    const server = await startNoumenaOAuthCallbackServer({
      address: "127.0.0.1",
      state: "expected-state",
      timeoutMs: 10_000,
    });

    try {
      expect(server.address).toBe("127.0.0.1");
      expect(server.redirectURI).toBe(
        `http://127.0.0.1:${server.port}/callback`,
      );

      const response = await fetch(
        `${server.redirectURI}?code=authorization-code&state=expected-state`,
      );
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(body).toContain("Noumena authentication complete");
      expect(body).toContain("You can return to opencode.");
      expect(body).not.toContain("authorization-code");
      expect(await server.result).toEqual({
        type: "success",
        code: "authorization-code",
        state: "expected-state",
      });
      await expectLoopbackServerClosed(server.redirectURI);
    } finally {
      await server.close();
    }
  });

  it("renders failure and closes after callback state mismatch", async () => {
    const server = await startNoumenaOAuthCallbackServer({
      address: "127.0.0.1",
      state: "expected-state",
      timeoutMs: 10_000,
    });

    try {
      const response = await fetch(
        `${server.redirectURI}?code=authorization-code&state=attacker-state`,
      );
      const body = await response.text();

      expect(response.status).toBe(400);
      expect(body).toContain("Noumena authentication failed");
      expect(body).toContain("Reason: state mismatch.");
      expect(body).not.toContain("authorization-code");
      expect(body).not.toContain("attacker-state");
      expect(await server.result).toEqual({
        type: "error",
        reason: "state_mismatch",
        state: "attacker-state",
      });
      await expectLoopbackServerClosed(server.redirectURI);
    } finally {
      await server.close();
    }
  });

  it("closes the callback server after timeout", async () => {
    const server = await startNoumenaOAuthCallbackServer({
      address: "127.0.0.1",
      state: "expected-state",
      timeoutMs: 5,
    });

    try {
      expect(await server.result).toEqual({
        type: "error",
        reason: "timeout",
      });
      await expectLoopbackServerClosed(server.redirectURI);
    } finally {
      await server.close();
    }
  });

  it("closes active callback-server connections after timeout", async () => {
    const server = await startNoumenaOAuthCallbackServer({
      address: "127.0.0.1",
      state: "expected-state",
      timeoutMs: 5,
    });
    const socket = await openSocket(server.port);
    const socketClosed = new Promise<void>((resolve) => {
      socket.once("close", () => resolve());
    });

    try {
      expect(await withTestTimeout(server.result, 1_000)).toEqual({
        type: "error",
        reason: "timeout",
      });
      await withTestTimeout(socketClosed, 1_000);
      await expectLoopbackServerClosed(server.redirectURI);
    } finally {
      socket.destroy();
      await server.close();
    }
  });

  it("closes the callback server after cancellation", async () => {
    const controller = new AbortController();
    const server = await startNoumenaOAuthCallbackServer({
      address: "127.0.0.1",
      signal: controller.signal,
      state: "expected-state",
      timeoutMs: 10_000,
    });

    try {
      controller.abort();

      expect(await server.result).toEqual({
        type: "error",
        reason: "cancelled",
      });
      await expectLoopbackServerClosed(server.redirectURI);
    } finally {
      await server.close();
    }
  });
});
