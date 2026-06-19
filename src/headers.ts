import { NOUMENA_OAUTH_BETA_HEADER } from "./config.js";

function copyHeadersWithoutSdkAuth(input?: HeadersInit): Headers {
  const headers = new Headers(input);
  headers.delete("authorization");
  headers.delete("x-api-key");
  return headers;
}

export function withNoumenaApiKeyHeaders(
  apiKey: string,
  input?: HeadersInit,
): Headers {
  const headers = copyHeadersWithoutSdkAuth(input);
  headers.set("x-api-key", apiKey);
  return headers;
}

export function withNoumenaOAuthHeaders(
  accessToken: string,
  input?: HeadersInit,
): Headers {
  const headers = copyHeadersWithoutSdkAuth(input);
  headers.set("authorization", `Bearer ${accessToken}`);
  headers.set("anthropic-beta", NOUMENA_OAUTH_BETA_HEADER);
  return headers;
}
