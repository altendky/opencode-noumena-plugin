export const NOUMENA_PROVIDER_ID = "noumena";
export const NOUMENA_PROVIDER_NAME = "Noumena";
export const NOUMENA_API_KEY_METHOD_LABEL = "Noumena API key";
export const NOUMENA_OAUTH_BROWSER_METHOD_LABEL = "Noumena OAuth (browser)";
export const NOUMENA_API_KEY_ENV = "NOUMENA_API_KEY";
export const NOUMENA_BASE_URL_ENV = "NOUMENA_BASE_URL";
export const NOUMENA_ISSUER_BASE_URL_ENV = "NOUMENA_ISSUER_BASE_URL";
export const NOUMENA_OAUTH_WEB_BASE_URL_ENV = "NOUMENA_OAUTH_WEB_BASE_URL";
export const NOUMENA_OAUTH_CLIENT_ID_ENV = "NOUMENA_OAUTH_CLIENT_ID";

export const DEFAULT_NOUMENA_BASE_URL = "https://api.noumena.com/v1";
export const DEFAULT_NOUMENA_OAUTH_WEB_BASE_URL = "https://code.noumena.com";
export const DEFAULT_NOUMENA_OAUTH_ISSUER_BASE_URL = "https://code.noumena.com";
export const DEFAULT_NOUMENA_OAUTH_CLIENT_ID = "noumena-code";
export const NOUMENA_OAUTH_BETA_HEADER = "oauth-2025-04-20";

export const NOUMENA_MODEL_ID = "kimi-2.7-coder";
export const NOUMENA_MODEL_API_ID = "/data/models/hf/moonshotai__Kimi-K2.7-Code";
export const NOUMENA_MODEL_NAME = "Kimi 2.7 Coder";

export const NOUMENA_OAUTH_SCOPES = [
  "org:create_api_key",
  "user:profile",
  "user:inference",
  "user:sessions:ncode",
  "user:mcp_servers",
  "user:file_upload",
] as const;
