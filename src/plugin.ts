import type { AuthHook, Plugin } from "@opencode-ai/plugin";
import { NOUMENA_PROVIDER_ID } from "./config.js";
import { withNoumenaApiKeyRequestInit } from "./headers.js";
import { applyNoumenaProviderDefaults } from "./provider.js";

const auth: AuthHook = {
  provider: NOUMENA_PROVIDER_ID,
  methods: [
    {
      type: "api",
      label: "Noumena API key",
    },
  ],
  loader: async (loadAuth) => {
    const stored = await loadAuth();

    if (stored.type !== "api") {
      return {};
    }

    return {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) =>
        fetch(input, withNoumenaApiKeyRequestInit(stored.key, init)),
    };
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
