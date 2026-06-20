import type { AuthHook, Plugin, PluginInput } from "@opencode-ai/plugin";
import {
  NOUMENA_API_KEY_METHOD_LABEL,
  NOUMENA_OAUTH_BROWSER_METHOD_LABEL,
  NOUMENA_PROVIDER_ID,
} from "./config.js";
import {
  withNoumenaApiKeyRequestInit,
  withNoumenaOAuthRequestInit,
} from "./headers.js";
import {
  createNoumenaAuthorizationURL,
  createNoumenaOAuthDefaults,
  createNoumenaOAuthState,
  createNoumenaPkcePair,
  exchangeNoumenaOAuthCode,
  refreshNoumenaOAuthToken,
  startNoumenaOAuthCallbackServer,
} from "./oauth.js";
import { applyNoumenaProviderDefaults } from "./provider.js";

const NOUMENA_OAUTH_DUMMY_API_KEY = "opencode-noumena-oauth";

type AuthLoader = NonNullable<AuthHook["loader"]>;
type StoredAuth = Awaited<ReturnType<Parameters<AuthLoader>[0]>>;
type StoredOAuthAuth = Extract<StoredAuth, { type: "oauth" }>;
type OpencodeClient = PluginInput["client"];

interface PersistedOAuthAuth {
  type: "oauth";
  access: string;
  refresh: string;
  expires: number;
  enterpriseUrl?: string;
}

function isExpiredOAuthCredential(stored: StoredOAuthAuth): boolean {
  return stored.expires <= Date.now();
}

async function persistNoumenaOAuthCredential(
  client: OpencodeClient,
  credential: StoredOAuthAuth,
): Promise<void> {
  const body: PersistedOAuthAuth = {
    type: "oauth",
    access: credential.access,
    refresh: credential.refresh,
    expires: credential.expires,
  };

  if (credential.enterpriseUrl !== undefined) {
    body.enterpriseUrl = credential.enterpriseUrl;
  }

  const result = await client.auth.set({
    path: { id: NOUMENA_PROVIDER_ID },
    body,
  });

  if (result.error !== undefined || result.data !== true) {
    throw new Error("Failed to persist refreshed Noumena OAuth credentials");
  }
}

async function refreshAndPersistNoumenaOAuthCredential(
  client: OpencodeClient,
  stored: StoredOAuthAuth,
): Promise<StoredOAuthAuth> {
  const refreshed = await refreshNoumenaOAuthToken({
    refreshToken: stored.refresh,
  });
  const credential: StoredOAuthAuth = {
    type: "oauth",
    access: refreshed.access,
    refresh: refreshed.refresh,
    expires: refreshed.expires,
  };

  if (stored.accountId !== undefined) {
    credential.accountId = stored.accountId;
  }
  if (stored.enterpriseUrl !== undefined) {
    credential.enterpriseUrl = stored.enterpriseUrl;
  }
  if (refreshed.accountId !== undefined) {
    credential.accountId = refreshed.accountId;
  }
  if (refreshed.enterpriseUrl !== undefined) {
    credential.enterpriseUrl = refreshed.enterpriseUrl;
  }

  await persistNoumenaOAuthCredential(client, credential);
  return credential;
}

function refreshNoumenaOAuthCredential(
  client: OpencodeClient,
  refreshes: Map<string, Promise<StoredOAuthAuth>>,
  stored: StoredOAuthAuth,
): Promise<StoredOAuthAuth> {
  const existing = refreshes.get(stored.refresh);
  if (existing) {
    return existing;
  }

  let refresh: Promise<StoredOAuthAuth>;
  refresh = refreshAndPersistNoumenaOAuthCredential(client, stored).finally(
    () => {
      if (refreshes.get(stored.refresh) === refresh) {
        refreshes.delete(stored.refresh);
      }
    },
  );
  refreshes.set(stored.refresh, refresh);
  return refresh;
}

function createNoumenaAuthHook(client: OpencodeClient): AuthHook {
  const refreshes = new Map<string, Promise<StoredOAuthAuth>>();

  return {
    provider: NOUMENA_PROVIDER_ID,
    methods: [
      {
        type: "api",
        label: NOUMENA_API_KEY_METHOD_LABEL,
      },
      {
        type: "oauth",
        label: NOUMENA_OAUTH_BROWSER_METHOD_LABEL,
        authorize: async () => {
          const defaults = createNoumenaOAuthDefaults();
          const pkce = createNoumenaPkcePair();
          const state = createNoumenaOAuthState();
          const callbackServer = await startNoumenaOAuthCallbackServer({ state });
          const authorizationURL = createNoumenaAuthorizationURL({
            defaults,
            pkce,
            redirectURI: callbackServer.redirectURI,
            state,
          });

          return {
            method: "auto",
            url: authorizationURL.toString(),
            instructions:
              "Complete Noumena authentication in your browser. If it does not open, visit the URL shown by opencode.",
            callback: async () => {
              try {
                const callbackResult = await callbackServer.result;

                if (callbackResult.type !== "success") {
                  return { type: "failed" };
                }

                const credential = await exchangeNoumenaOAuthCode({
                  code: callbackResult.code,
                  codeVerifier: pkce.verifier,
                  defaults,
                  redirectURI: callbackServer.redirectURI,
                });
                const result: {
                  type: "success";
                  provider: string;
                  access: string;
                  refresh: string;
                  expires: number;
                  accountId?: string;
                  enterpriseUrl?: string;
                } = {
                  type: "success",
                  provider: NOUMENA_PROVIDER_ID,
                  access: credential.access,
                  refresh: credential.refresh,
                  expires: credential.expires,
                };

                if (credential.accountId !== undefined) {
                  result.accountId = credential.accountId;
                }
                if (credential.enterpriseUrl !== undefined) {
                  result.enterpriseUrl = credential.enterpriseUrl;
                }

                return result;
              } catch {
                return { type: "failed" };
              } finally {
                await callbackServer.close().catch(() => undefined);
              }
            },
          };
        },
      },
    ],
    loader: async (loadAuth) => {
      const stored = await loadAuth();

      if (stored.type === "oauth") {
        const credential = isExpiredOAuthCredential(stored)
          ? await refreshNoumenaOAuthCredential(client, refreshes, stored)
          : stored;

        return {
          apiKey: NOUMENA_OAUTH_DUMMY_API_KEY,
          fetch: async (input: RequestInfo | URL, init?: RequestInit) =>
            fetch(input, withNoumenaOAuthRequestInit(credential.access, init)),
        };
      }

      if (stored.type === "api") {
        return {
          fetch: async (input: RequestInfo | URL, init?: RequestInit) =>
            fetch(input, withNoumenaApiKeyRequestInit(stored.key, init)),
        };
      }

      return {};
    },
  };
}

export const NoumenaPlugin: Plugin = async (input) => {
  return {
    auth: createNoumenaAuthHook(input.client),
    config: async (cfg) => {
      applyNoumenaProviderDefaults(cfg);
    },
  };
};

export default NoumenaPlugin;
