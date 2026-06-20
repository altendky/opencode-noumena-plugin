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
  formatNoumenaLoopbackRedirectURI,
  parseNoumenaOAuthCallback,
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
