# Decisions

## Use An External Plugin First

Decision: build `opencode-noumena-plugin` as an external opencode plugin before
continuing first-class provider work in opencode core.

Reasoning:

- Users can install and iterate on Noumena support without a custom opencode
  build.
- Provider config and auth hooks cover most of the useful PR behavior.
- The implementation can move faster while Noumena production details are still
  being confirmed.
- The plugin can later inform a cleaner upstream core abstraction if one is
  needed.

Tradeoff:

- Some PR behavior is core-only and cannot be reproduced through the current
  public plugin API.

## Publish Compiled JavaScript

Decision: write the plugin in TypeScript and publish compiled ESM JavaScript
under `dist/`.

Reasoning:

- Compiled JavaScript avoids relying on opencode's TypeScript package loading
  behavior across versions.
- It is the safest npm distribution shape for users.
- Tarball smoke tests can verify the same package shape users install.

Tradeoff:

- The scaffold needs a build step and exact `main` / `exports` compatibility
  testing.

## Follow Launched ncode Defaults

Decision: use the behavior of the launched `ncode` product as the canonical
Noumena contract where it differs from source fallbacks.

Reasoning:

- `ncode` is the canonical reference for this plugin.
- The launcher represents what users actually run.
- The launcher intentionally keeps OAuth authorize, callback, success, and token
  exchange endpoints on `code.noumena.com`.

Tradeoff:

- The plugin should keep environment overrides so tests and future endpoint
  changes do not require code changes.

## Use Explicit Loopback Callback Addresses

Decision: browser OAuth must bind to and generate redirect URIs with explicit
loopback IP addresses, never `localhost`.

Reasoning:

- The implementation should know whether it bound IPv4 or IPv6.
- Redirect URIs should exactly match the bound address family and port.
- Avoiding `localhost` removes resolver ambiguity.

Tradeoff:

- Noumena must accept explicit loopback IP redirect URIs, or browser OAuth must
  fall back to hosted relay/manual login until the allowlist changes.

## Keep Core-Only Behavior Out Of The Plugin

Decision: do not depend on opencode private internals for core `Integration` v2
or native-runtime support.

Reasoning:

- Private imports create a fragile plugin that may break on opencode updates.
- The public plugin API already supports the primary provider/auth behavior.
- Missing core-only features can be documented clearly.

Tradeoff:

- The plugin may not be perfectly equivalent to a first-class provider.

## First-Release OAuth Scope

Decision: first release scope includes the wired browser OAuth method and lazy
stored OAuth refresh as local/mock-verified surfaces. Hosted relay/manual OAuth
and paste-code login are deferred unless public contracts are confirmed before
publish. Do not implement them through private opencode internals or unverified
Noumena endpoints.

Reasoning:

- The public `@opencode-ai/plugin` OAuth method contract exposes the `auto` and
  `code` callback shapes covered by local smoke tests.
- Browser OAuth has local/mock-only smoke coverage through the public opencode
  CLI and server routes, a mock OAuth issuer/token endpoint, and the
  plugin-owned loopback callback server.
- Token refresh has local/mock-only smoke coverage for refresh-token grants,
  refreshed bearer model traffic, and public OAuth `auth.set` fields.
- Hosted relay/manual behavior is not confirmed as a public Noumena contract that
  an external plugin can use.
- Paste-code login still needs a public opencode auth UI contract for collecting
  and exchanging a code; do not infer one from private internals.
- Real Noumena redirect allowlist verification may contact Noumena, so it
  requires explicit approval and must remain outside CI.

First-release note requirements:

- If real redirect allowlist verification is not complete, describe browser OAuth
  as local/mock-verified only.
- State that hosted relay/manual OAuth and paste-code login are deferred.
- State that OAuth token refresh has local/mock-only smoke coverage and no
  real-token-endpoint verification.
- Record only pass/fail summary for any approved allowlist check; do not record
  tokens, authorization codes, refresh tokens, API keys, raw request headers, or
  full real-service logs.

Tradeoff:

- This narrows the first release scope but avoids depending on private opencode
  APIs or sending unapproved real Noumena traffic.

## Narrow Public Plugin Peer Dependency

Decision: narrow the `@opencode-ai/plugin` peer dependency from `>=1.0.0` to
`>=1.15.13 <2.0.0` before first publish.

Reasoning:

- The package imports the public `Plugin`, `PluginInput`, `AuthHook`, and `Config`
  types and uses the public auth/config hook shapes.
- Public `@opencode-ai/plugin@1.0.0` tarball types do not export `AuthHook` or
  `Config`, so the broad `>=1.0.0` range overclaims compatibility with the public
  package surface used by this plugin.
- Public `@opencode-ai/plugin@1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9` tarball
  types expose the used `AuthHook`, `Config`, `PluginInput.client`, OAuth `auto`
  and `code` result shapes, and optional OAuth `accountId`/`enterpriseUrl` fields.
- `1.15.13` is also the oldest currently proposed pinned `opencode-ai` CLI matrix
  version, keeping the package peer lower bound aligned with current
  release-prep evidence without declaring an open-ended CLI support range.
- The `<2.0.0` upper bound avoids claiming compatibility with a future major
  public plugin surface before release prep has evidence for it.

Tradeoff:

- The package may exclude older 1.x public plugin packages that could work at
  runtime, but it avoids publishing a peer contract broader than the documented
  public package-surface evidence.

## Require Pinned Compatibility Evidence

Decision: use a docs-only exact tested-version set as the current first-release
support-policy draft. Document the pinned released `opencode-ai` versions that
pass release-prep CI, keep `engines.opencode` absent, and do not claim a final
supported set or range until the release-prep decision packet approves the exact
wording.

Reasoning:

- External plugin loading, auth methods, provider injection, and fetch override
  ordering are all opencode-version-sensitive.
- The configured CI matrix is useful release-readiness evidence when it passes,
  but it does not by itself choose a final supported set or minimum supported
  range.
- Local mock-only compatibility smoke passed on 2026-06-22 against pinned
  released packages `opencode-ai@1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9`, but
  that evidence still needs to be turned into an intentional support policy.
- A docs-only tested-version set is the most conservative first-release shape:
  it avoids inferring an open-ended minimum from the oldest passing version and
  avoids depending on `engines.opencode` semantics before they are intentionally
  chosen for this package.
- Local mock smoke route calls are timeout-bounded so future compatibility stalls
  should identify the affected public opencode route phase before the outer
  per-version timeout expires.
- A local compatibility runner and manual CI matrix can test additional released
  versions without sending Noumena traffic.
- Public tarball plugin fixture probes on 2026-06-21 showed version-dependent
  `engines.opencode` behavior: the workspace development opencode CLI ignored an
  impossible range, while released `opencode-ai@1.15.13`, `1.16.2`, `1.17.8`,
  and `1.17.9` loaded the compatible fixture but did not load the incompatible
  fixture.
- The first release-prep packet must record per-version CI results and exact
  README/release-note support wording so compatibility evidence and user-facing
  claims stay aligned.

Tradeoff:

- Users get documented exact-version evidence for the first release rather than
  a package-manager-enforced compatibility range.
