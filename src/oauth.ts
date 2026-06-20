import { createHash, randomBytes } from "node:crypto";
import { createServer, type RequestListener, type Server } from "node:http";

import {
  DEFAULT_NOUMENA_OAUTH_CLIENT_ID,
  DEFAULT_NOUMENA_OAUTH_ISSUER_BASE_URL,
  DEFAULT_NOUMENA_OAUTH_WEB_BASE_URL,
  NOUMENA_ISSUER_BASE_URL_ENV,
  NOUMENA_OAUTH_BETA_HEADER,
  NOUMENA_OAUTH_CLIENT_ID_ENV,
  NOUMENA_OAUTH_SCOPES,
  NOUMENA_OAUTH_WEB_BASE_URL_ENV,
} from "./config.js";
import type { Environment } from "./provider.js";

const NOUMENA_OAUTH_PKCE_METHOD = "S256";
const NOUMENA_OAUTH_RANDOM_BYTE_LENGTH = 32;
const NOUMENA_OAUTH_CALLBACK_PATH = "/callback";
const NOUMENA_OAUTH_CALLBACK_TIMEOUT_MS = 5 * 60 * 1000;
const NOUMENA_OAUTH_TOKEN_EXCHANGE_TIMEOUT_MS = 60 * 1000;
const NOUMENA_OAUTH_CALLBACK_ADDRESSES = ["127.0.0.1", "::1"] as const;

export interface NoumenaOAuthDefaults {
  authorizationUrl: string;
  tokenUrl: string;
  clientId: string;
  betaHeader: typeof NOUMENA_OAUTH_BETA_HEADER;
  scopes: readonly string[];
}

export interface NoumenaPkcePair {
  verifier: string;
  challenge: string;
  method: typeof NOUMENA_OAUTH_PKCE_METHOD;
}

export interface NoumenaAuthorizationURLOptions {
  redirectURI: string;
  pkce: NoumenaPkcePair;
  state: string;
  defaults?: NoumenaOAuthDefaults;
}

export interface NoumenaLoopbackAvailability {
  ipv4: boolean;
  ipv6: boolean;
}

export type NoumenaLoopbackAddress = "127.0.0.1" | "::1";

export type NoumenaOAuthCallbackResult =
  | {
      type: "success";
      code: string;
      state: string;
    }
  | {
      type: "error";
      reason:
        | "missing_state"
        | "state_mismatch"
        | "oauth_error"
        | "missing_code"
        | "timeout"
        | "cancelled";
      state?: string;
      error?: string;
      errorDescription?: string;
    };

export interface NoumenaTokenExchangeRequestOptions {
  code: string;
  codeVerifier: string;
  redirectURI: string;
  defaults?: NoumenaOAuthDefaults;
}

export interface NoumenaTokenExchangeOptions
  extends NoumenaTokenExchangeRequestOptions {
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  timeoutMs?: number;
}

export interface NoumenaTokenRefreshRequestOptions {
  refreshToken: string;
  defaults?: NoumenaOAuthDefaults;
}

export interface NoumenaTokenRefreshOptions
  extends NoumenaTokenRefreshRequestOptions {
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  timeoutMs?: number;
}

export interface NoumenaTokenExchangeRequest {
  url: string;
  init: RequestInit;
  body: URLSearchParams;
}

export interface NoumenaOAuthCredential {
  access: string;
  refresh: string;
  expires: number;
  accountId?: string;
  enterpriseUrl?: string;
}

export interface NoumenaOAuthCallbackServerOptions {
  state: string;
  address?: NoumenaLoopbackAddress;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface NoumenaOAuthCallbackServer {
  address: NoumenaLoopbackAddress;
  port: number;
  redirectURI: string;
  result: Promise<NoumenaOAuthCallbackResult>;
  close(): Promise<void>;
}

function cleanBaseURL(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

function envOrDefault(
  env: Environment,
  key: string,
  fallback: string,
): string {
  const configured = env[key]?.trim();
  return configured ? configured : fallback;
}

function base64UrlEncode(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

export function createNoumenaPkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function createNoumenaPkcePair(
  bytes: Uint8Array = randomBytes(NOUMENA_OAUTH_RANDOM_BYTE_LENGTH),
): NoumenaPkcePair {
  const verifier = base64UrlEncode(bytes);

  return {
    verifier,
    challenge: createNoumenaPkceChallenge(verifier),
    method: NOUMENA_OAUTH_PKCE_METHOD,
  };
}

export function createNoumenaOAuthState(
  bytes: Uint8Array = randomBytes(NOUMENA_OAUTH_RANDOM_BYTE_LENGTH),
): string {
  return base64UrlEncode(bytes);
}

export function createNoumenaOAuthDefaults(
  env: Environment = process.env,
): NoumenaOAuthDefaults {
  const webBaseURL = cleanBaseURL(
    envOrDefault(
      env,
      NOUMENA_OAUTH_WEB_BASE_URL_ENV,
      DEFAULT_NOUMENA_OAUTH_WEB_BASE_URL,
    ),
  );
  const issuerBaseURL = cleanBaseURL(
    envOrDefault(
      env,
      NOUMENA_ISSUER_BASE_URL_ENV,
      DEFAULT_NOUMENA_OAUTH_ISSUER_BASE_URL,
    ),
  );

  return {
    authorizationUrl: `${webBaseURL}/oauth/authorize`,
    tokenUrl: `${issuerBaseURL}/oauth/token`,
    clientId: envOrDefault(
      env,
      NOUMENA_OAUTH_CLIENT_ID_ENV,
      DEFAULT_NOUMENA_OAUTH_CLIENT_ID,
    ),
    betaHeader: NOUMENA_OAUTH_BETA_HEADER,
    scopes: NOUMENA_OAUTH_SCOPES,
  };
}

export function createNoumenaAuthorizationURL(
  options: NoumenaAuthorizationURLOptions,
): URL {
  const defaults = options.defaults ?? createNoumenaOAuthDefaults();
  const url = new URL(defaults.authorizationUrl);

  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", defaults.clientId);
  url.searchParams.set("redirect_uri", options.redirectURI);
  url.searchParams.set("scope", defaults.scopes.join(" "));
  url.searchParams.set("code_challenge", options.pkce.challenge);
  url.searchParams.set("code_challenge_method", options.pkce.method);
  url.searchParams.set("state", options.state);

  return url;
}

export function selectNoumenaLoopbackAddress(
  availability: NoumenaLoopbackAvailability,
): NoumenaLoopbackAddress {
  if (availability.ipv4) {
    return "127.0.0.1";
  }
  if (availability.ipv6) {
    return "::1";
  }

  throw new Error("No explicit loopback address is available for Noumena OAuth");
}

function assertSafeLoopbackPort(port: number): void {
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`Invalid Noumena OAuth loopback port: ${port}`);
  }
}

function assertSafeLoopbackAddress(
  address: string,
): asserts address is NoumenaLoopbackAddress {
  if (address !== "127.0.0.1" && address !== "::1") {
    throw new Error(`Unsupported Noumena OAuth loopback address: ${address}`);
  }
}

export function formatNoumenaLoopbackRedirectURI(
  address: string,
  port: number,
): string {
  assertSafeLoopbackPort(port);
  assertSafeLoopbackAddress(address);

  if (address === "127.0.0.1") {
    return `http://127.0.0.1:${port}${NOUMENA_OAUTH_CALLBACK_PATH}`;
  }
  if (address === "::1") {
    return `http://[::1]:${port}${NOUMENA_OAUTH_CALLBACK_PATH}`;
  }

  throw new Error(`Unsupported Noumena OAuth loopback address: ${address}`);
}

export function parseNoumenaOAuthCallback(
  callbackURL: string | URL,
  expectedState: string,
): NoumenaOAuthCallbackResult {
  const url = callbackURL instanceof URL ? callbackURL : new URL(callbackURL);
  const returnedState = url.searchParams.get("state");

  if (!returnedState) {
    return { type: "error", reason: "missing_state" };
  }
  if (returnedState !== expectedState) {
    return {
      type: "error",
      reason: "state_mismatch",
      state: returnedState,
    };
  }

  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    const result: NoumenaOAuthCallbackResult = {
      type: "error",
      reason: "oauth_error",
      state: returnedState,
      error: oauthError,
    };
    const errorDescription = url.searchParams.get("error_description");
    if (errorDescription) {
      result.errorDescription = errorDescription;
    }

    return result;
  }

  const code = url.searchParams.get("code");
  if (!code) {
    return {
      type: "error",
      reason: "missing_code",
      state: returnedState,
    };
  }

  return { type: "success", code, state: returnedState };
}

function htmlNoumenaOAuthCallbackPage(
  result: NoumenaOAuthCallbackResult,
): string {
  const successful = result.type === "success";
  const title = successful
    ? "Noumena authentication complete"
    : "Noumena authentication failed";
  const detail = successful
    ? "You can return to opencode."
    : `Reason: ${result.reason.replaceAll("_", " ")}.`;

  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${title}</title>`,
    "</head>",
    "<body>",
    `<h1>${title}</h1>`,
    `<p>${detail}</p>`,
    "</body>",
    "</html>",
  ].join("\n");
}

function listenNoumenaOAuthCallbackServer(
  server: Server,
  address: NoumenaLoopbackAddress,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      server.off("error", onError);
      server.off("listening", onListening);
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    const onListening = () => {
      cleanup();
      resolve();
    };

    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(0, address);
  });
}

function closeNoumenaOAuthCallbackServer(server: Server): Promise<void> {
  if (!server.listening) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
    server.closeAllConnections();
  });
}

function getNoumenaOAuthCallbackServerPort(server: Server): number {
  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("Noumena OAuth callback server did not bind a TCP port");
  }

  return address.port;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function assertJsonObject(
  value: unknown,
  operation: string,
): asserts value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Noumena OAuth token ${operation} returned invalid JSON`);
  }
}

function readRequiredStringField(
  json: Record<string, unknown>,
  field: string,
): string {
  const value = json[field];

  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Noumena OAuth token response is missing ${field}`);
  }

  return value;
}

function readOptionalStringField(
  json: Record<string, unknown>,
  ...fields: string[]
): string | undefined {
  for (const field of fields) {
    const value = json[field];

    if (typeof value === "string" && value.length > 0) {
      return value;
    }
  }

  return undefined;
}

function readExpiresIn(json: Record<string, unknown>): number {
  const value = json.expires_in;

  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error("Noumena OAuth token response is missing expires_in");
  }

  return value;
}

function readRefreshTokenField(
  json: Record<string, unknown>,
  fallback?: string | undefined,
): string {
  if (Object.hasOwn(json, "refresh_token")) {
    return readRequiredStringField(json, "refresh_token");
  }

  if (fallback !== undefined) {
    return fallback;
  }

  return readRequiredStringField(json, "refresh_token");
}

interface NoumenaTokenResponseOptions {
  now?: (() => number) | undefined;
  refreshFallback?: string | undefined;
}

interface NoumenaTokenFetchOptions {
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
}

function createNoumenaOAuthCredentialFromTokenResponse(
  json: Record<string, unknown>,
  options: NoumenaTokenResponseOptions,
): NoumenaOAuthCredential {
  const access = readRequiredStringField(json, "access_token");
  const refresh = readRefreshTokenField(json, options.refreshFallback);
  const expiresIn = readExpiresIn(json);
  const credential: NoumenaOAuthCredential = {
    access,
    refresh,
    expires: Math.floor((options.now ?? Date.now)() + expiresIn * 1000),
  };
  const accountId = readOptionalStringField(json, "account_id", "accountId");
  const enterpriseUrl = readOptionalStringField(
    json,
    "enterprise_url",
    "enterpriseUrl",
  );

  if (accountId !== undefined) {
    credential.accountId = accountId;
  }
  if (enterpriseUrl !== undefined) {
    credential.enterpriseUrl = enterpriseUrl;
  }

  return credential;
}

async function fetchNoumenaOAuthTokenResponse(
  request: NoumenaTokenExchangeRequest,
  options: NoumenaTokenFetchOptions,
  operation: string,
): Promise<Record<string, unknown>> {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const abortController = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    abortController.abort();
  }, options.timeoutMs ?? NOUMENA_OAUTH_TOKEN_EXCHANGE_TIMEOUT_MS);
  timeout.unref?.();
  let json: unknown;

  try {
    const response = await fetchImpl(request.url, {
      ...request.init,
      signal: abortController.signal,
    });

    if (!response.ok) {
      throw new Error(
        `Noumena OAuth token ${operation} failed with HTTP ${response.status}`,
      );
    }

    try {
      json = await response.json();
    } catch (error) {
      if (timedOut) {
        throw error;
      }

      throw new Error(`Noumena OAuth token ${operation} returned invalid JSON`);
    }
  } catch (error) {
    if (timedOut) {
      throw new Error(`Noumena OAuth token ${operation} timed out`);
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }

  assertJsonObject(json, operation);
  return json;
}

export async function startNoumenaOAuthCallbackServer(
  options: NoumenaOAuthCallbackServerOptions,
): Promise<NoumenaOAuthCallbackServer> {
  let server: Server | undefined;
  let redirectURI = "";
  let closePromise: Promise<void> | undefined;
  let settled = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let resolveResult: (result: NoumenaOAuthCallbackResult) => void = () => {};
  const result = new Promise<NoumenaOAuthCallbackResult>((resolve) => {
    resolveResult = resolve;
  });

  function closeBoundServer(): Promise<void> {
    if (!server) {
      return Promise.resolve();
    }

    closePromise ??= closeNoumenaOAuthCallbackServer(server);
    return closePromise;
  }

  function onAbort(): void {
    settle({ type: "error", reason: "cancelled" });
  }

  function cleanup(): void {
    if (timeout) {
      clearTimeout(timeout);
      timeout = undefined;
    }
    options.signal?.removeEventListener("abort", onAbort);
  }

  function settle(callbackResult: NoumenaOAuthCallbackResult): void {
    if (settled) {
      return;
    }

    settled = true;
    cleanup();
    void closeBoundServer()
      .catch(() => undefined)
      .then(() => resolveResult(callbackResult));
  }

  const handler: RequestListener = (request, response) => {
    const callbackURL = new URL(request.url ?? "/", redirectURI);

    if (callbackURL.pathname !== NOUMENA_OAUTH_CALLBACK_PATH) {
      response.writeHead(404, {
        "cache-control": "no-store",
        connection: "close",
        "content-type": "text/plain; charset=utf-8",
      });
      response.end("Not found");
      return;
    }

    const callbackResult = parseNoumenaOAuthCallback(
      callbackURL,
      options.state,
    );
    response.writeHead(callbackResult.type === "success" ? 200 : 400, {
      "cache-control": "no-store",
      connection: "close",
      "content-type": "text/html; charset=utf-8",
    });
    response.end(htmlNoumenaOAuthCallbackPage(callbackResult), () => {
      settle(callbackResult);
    });
  };
  const addresses = options.address
    ? [options.address]
    : NOUMENA_OAUTH_CALLBACK_ADDRESSES;
  let lastError: unknown;

  for (const address of addresses) {
    assertSafeLoopbackAddress(address);
    const candidate = createServer(handler);

    try {
      await listenNoumenaOAuthCallbackServer(candidate, address);
      const port = getNoumenaOAuthCallbackServerPort(candidate);
      server = candidate;
      redirectURI = formatNoumenaLoopbackRedirectURI(address, port);

      timeout = setTimeout(
        () => settle({ type: "error", reason: "timeout" }),
        options.timeoutMs ?? NOUMENA_OAUTH_CALLBACK_TIMEOUT_MS,
      );
      timeout.unref?.();

      if (options.signal?.aborted) {
        settle({ type: "error", reason: "cancelled" });
      } else {
        options.signal?.addEventListener("abort", onAbort, { once: true });
      }

      return {
        address,
        port,
        redirectURI,
        result,
        close: async () => {
          if (!settled) {
            settle({ type: "error", reason: "cancelled" });
          }
          await result;
        },
      };
    } catch (error) {
      lastError = error;
      await closeNoumenaOAuthCallbackServer(candidate).catch(() => undefined);
    }
  }

  throw new Error(
    [
      "Unable to bind Noumena OAuth callback server to an explicit loopback address",
      lastError ? errorMessage(lastError) : undefined,
    ]
      .filter(Boolean)
      .join(": "),
  );
}

export function createNoumenaTokenExchangeRequest(
  options: NoumenaTokenExchangeRequestOptions,
): NoumenaTokenExchangeRequest {
  const defaults = options.defaults ?? createNoumenaOAuthDefaults();
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: options.code,
    redirect_uri: options.redirectURI,
    client_id: defaults.clientId,
    code_verifier: options.codeVerifier,
  });

  return {
    url: defaults.tokenUrl,
    body,
    init: {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "anthropic-beta": defaults.betaHeader,
      },
      body,
    },
  };
}

export function createNoumenaTokenRefreshRequest(
  options: NoumenaTokenRefreshRequestOptions,
): NoumenaTokenExchangeRequest {
  const defaults = options.defaults ?? createNoumenaOAuthDefaults();
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: options.refreshToken,
    client_id: defaults.clientId,
  });

  return {
    url: defaults.tokenUrl,
    body,
    init: {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "anthropic-beta": defaults.betaHeader,
      },
      body,
    },
  };
}

export async function exchangeNoumenaOAuthCode(
  options: NoumenaTokenExchangeOptions,
): Promise<NoumenaOAuthCredential> {
  const request = createNoumenaTokenExchangeRequest(options);
  const json = await fetchNoumenaOAuthTokenResponse(request, options, "exchange");

  return createNoumenaOAuthCredentialFromTokenResponse(json, {
    now: options.now,
  });
}

export async function refreshNoumenaOAuthToken(
  options: NoumenaTokenRefreshOptions,
): Promise<NoumenaOAuthCredential> {
  const request = createNoumenaTokenRefreshRequest(options);
  const json = await fetchNoumenaOAuthTokenResponse(request, options, "refresh");

  return createNoumenaOAuthCredentialFromTokenResponse(json, {
    now: options.now,
    refreshFallback: options.refreshToken,
  });
}
