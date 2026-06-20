import type { Plugin } from "@opencode-ai/plugin";
import { applyNoumenaProviderDefaults } from "./provider.js";

export const NoumenaPlugin: Plugin = async () => {
  return {
    config: async (cfg) => {
      applyNoumenaProviderDefaults(cfg);
    },
  };
};

export default NoumenaPlugin;
