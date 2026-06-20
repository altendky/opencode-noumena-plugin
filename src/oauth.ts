import { createHash, randomBytes } from "node:crypto";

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
        | "missing_code";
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

export interface NoumenaTokenExchangeRequest {
  url: string;
  init: RequestInit;
  body: URLSearchParams;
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

export function formatNoumenaLoopbackRedirectURI(
  address: string,
  port: number,
): string {
  assertSafeLoopbackPort(port);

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
