# opencode-noumena-plugin

`opencode-noumena-plugin` is planned as an external opencode plugin for Noumena
provider support.

The immediate goal is to convert the useful behavior from
[anomalyco/opencode#33021](https://github.com/anomalyco/opencode/pull/33021)
into a standalone npm package instead of requiring a patched opencode checkout.

## Goals

- Keep Noumena support installable through normal opencode plugin configuration.
- Register provider and model metadata without requiring manual user config.
- Support Noumena OAuth and API-key authentication.
- Keep request-header behavior close to Noumena's expected production contract.
- Document which parts of the original core PR cannot be implemented by a public
  plugin today.

## Non-Goals

- Fork or vendor opencode.
- Depend on unpublished opencode internals.
- Reproduce core-only `Integration` v2 behavior unless opencode exposes a public
  hook for it.
- Force native-runtime support if opencode only allows that through core code.

## Source References

The source PR changed both public plugin-level surfaces and opencode core
surfaces.
This project should extract only the parts that can be maintained as an external
plugin.

Important local reference paths from the opencode checkout:

- `packages/opencode/src/plugin/noumena.ts`
- `packages/opencode/src/provider/provider.ts`
- `packages/opencode/src/cli/cmd/providers.ts`
- `packages/core/src/plugin/provider/noumena-auth.ts`
- `packages/core/test/plugin/provider-noumena.test.ts`
- `packages/opencode/test/provider/provider.test.ts`
