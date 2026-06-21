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

## Require Pinned Compatibility Evidence

Decision: do not add `engines.opencode` or claim a supported opencode range from
one passing CLI version.

Reasoning:

- External plugin loading, auth methods, provider injection, and fetch override
  ordering are all opencode-version-sensitive.
- The configured CI matrix is useful release-readiness evidence when it passes,
  but it does not by itself choose a minimum supported range.
- Local mock-only compatibility smoke passed on 2026-06-21 against pinned
  released packages `opencode-ai@1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9`, but
  that evidence still needs to be turned into an intentional support policy.
- A local compatibility runner and manual CI matrix can test additional released
  versions without sending Noumena traffic.
- Public tarball plugin fixture probes on 2026-06-21 showed version-dependent
  `engines.opencode` behavior: the workspace development opencode CLI ignored an
  impossible range, while `opencode-ai@1.17.8` did not load that incompatible
  fixture.

Tradeoff:

- The package stays conservative and omits `engines.opencode` until a pinned
  version matrix is chosen and the field's purpose is intentional for that
  supported range.
