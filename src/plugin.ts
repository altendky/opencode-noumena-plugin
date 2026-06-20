import type { AuthHook, Plugin } from "@opencode-ai/plugin";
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
  startNoumenaOAuthCallbackServer,
} from "./oauth.js";
import { applyNoumenaProviderDefaults } from "./provider.js";

const NOUMENA_OAUTH_DUMMY_API_KEY = "opencode-noumena-oauth";

const auth: AuthHook = {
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
      return {
        apiKey: NOUMENA_OAUTH_DUMMY_API_KEY,
        fetch: async (input: RequestInfo | URL, init?: RequestInit) =>
          fetch(input, withNoumenaOAuthRequestInit(stored.access, init)),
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

export const NoumenaPlugin: Plugin = async () => {
  return {
    auth,
    config: async (cfg) => {
      applyNoumenaProviderDefaults(cfg);
    },
  };
};

export default NoumenaPlugin;
