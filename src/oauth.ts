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

export interface NoumenaOAuthDefaults {
  authorizationUrl: string;
  tokenUrl: string;
  clientId: string;
  betaHeader: typeof NOUMENA_OAUTH_BETA_HEADER;
  scopes: readonly string[];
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
