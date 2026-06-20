import { NOUMENA_OAUTH_BETA_HEADER } from "./config.js";

function copyHeadersWithoutSdkAuth(input?: HeadersInit): Headers {
  // Always copy before normalizing so callers can safely reuse their headers.
  const headers = new Headers(input);
  headers.delete("authorization");
  headers.delete("x-api-key");
  return headers;
}

/** Returns a new Headers object; the input headers are never mutated. */
export function withNoumenaApiKeyHeaders(
  apiKey: string,
  input?: HeadersInit,
): Headers {
  const headers = copyHeadersWithoutSdkAuth(input);
  headers.set("x-api-key", apiKey);
  return headers;
}

/** Returns a new Headers object; the input headers are never mutated. */
export function withNoumenaOAuthHeaders(
  accessToken: string,
  input?: HeadersInit,
): Headers {
  const headers = copyHeadersWithoutSdkAuth(input);
  headers.set("authorization", `Bearer ${accessToken}`);
  headers.set("anthropic-beta", NOUMENA_OAUTH_BETA_HEADER);
  return headers;
}

/**
 * Returns a shallow-copied RequestInit with normalized Noumena API-key headers.
 * Body, signal, and all other fetch options are preserved by reference.
 */
export function withNoumenaApiKeyRequestInit(
  apiKey: string,
  input: RequestInit = {},
): RequestInit {
  return {
    ...input,
    headers: withNoumenaApiKeyHeaders(apiKey, input.headers),
  };
}

/**
 * Returns a shallow-copied RequestInit with normalized Noumena OAuth headers.
 * Body, signal, and all other fetch options are preserved by reference.
 */
export function withNoumenaOAuthRequestInit(
  accessToken: string,
  input: RequestInit = {},
): RequestInit {
  return {
    ...input,
    headers: withNoumenaOAuthHeaders(accessToken, input.headers),
  };
}
