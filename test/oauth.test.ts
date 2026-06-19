import { describe, expect, it } from "vitest";
import { createNoumenaOAuthDefaults } from "../src/oauth.js";

describe("Noumena OAuth defaults", () => {
  it("matches the planned ncode OAuth endpoints and client", () => {
    const defaults = createNoumenaOAuthDefaults({});

    expect(defaults.authorizationUrl).toBe(
      "https://code.noumena.com/oauth/authorize",
    );
    expect(defaults.tokenUrl).toBe("https://code.noumena.com/oauth/token");
    expect(defaults.clientId).toBe("noumena-code");
    expect(defaults.betaHeader).toBe("oauth-2025-04-20");
    expect(defaults.scopes).toContain("org:create_api_key");
    expect(defaults.scopes).toContain("user:sessions:ncode");
  });

  it("supports test and staging OAuth environment overrides", () => {
    const defaults = createNoumenaOAuthDefaults({
      NOUMENA_ISSUER_BASE_URL: " https://issuer.noumena.test/ ",
      NOUMENA_OAUTH_WEB_BASE_URL: " https://web.noumena.test/ ",
      NOUMENA_OAUTH_CLIENT_ID: "noumena-test-client",
    });

    expect(defaults.authorizationUrl).toBe(
      "https://web.noumena.test/oauth/authorize",
    );
    expect(defaults.tokenUrl).toBe("https://issuer.noumena.test/oauth/token");
    expect(defaults.clientId).toBe("noumena-test-client");
  });
});
