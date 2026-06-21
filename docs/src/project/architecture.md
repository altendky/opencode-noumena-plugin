# Architecture

The plugin should be a small TypeScript package that exports an opencode plugin
function.

The implementation should avoid opencode core internals and use only the public
`@opencode-ai/plugin` surface.

## Public Plugin Hooks

The intended hooks are:

| Hook | Purpose |
| ---- | ------- |
| `config` | Inject `provider.noumena` metadata and model defaults into opencode config. |
| `auth` | Add Noumena login methods and provider option loading. |
| `dispose` | Clean up only if implementation later owns long-lived resources. |

The plugin does not currently need custom tools, event handling, or chat message
transforms.

## Provider Registration

The `config` hook should ensure `cfg.provider.noumena` exists.

The default provider entry should include:

| Field | Planned Value |
| ----- | ------------- |
| Provider ID | `noumena` |
| Name | `Noumena` |
| Env var | `NOUMENA_API_KEY` |
| npm provider | `@ai-sdk/openai-compatible` |
| Default inference traffic | `https://api.noumena.com/v1/...` |
| Model ID | `kimi-2.7-coder` |
| Model API ID | `/data/models/hf/moonshotai__Kimi-K2.7-Code` |

The hook should merge with user-provided config instead of replacing it.
User config should be able to override model details, options, allowlists, and
blacklists.

The implementation should verify the exact opencode provider base URL shape that
produces Noumena's expected `/v1/...` request paths.

The Kimi defaults should follow `ncode`: display name `Kimi 2.7 Coder`, context
and prompt limit `200000`, and max-token limit `256000`.
Kimi pricing should remain omitted or unknown until Noumena provides official
pricing.

## Request Header Policy

Noumena needs different headers for OAuth and API-key authentication.

OAuth requests should:

- Strip SDK-provided `Authorization` headers.
- Strip SDK-provided `x-api-key` headers.
- Set `Authorization: Bearer <access token>`.
- Set `anthropic-beta: oauth-2025-04-20`.

API-key requests should:

- Strip SDK-provided `Authorization` headers.
- Strip SDK-provided `x-api-key` headers.
- Set `x-api-key: <api key>`.

This normalization should happen in a fetch override passed through opencode
provider options.

## Auth Loader

The `auth.loader` hook should translate stored opencode credentials into provider
options.

For OAuth credentials, it should return a dummy API key plus a fetch override.
The dummy key is needed because OpenAI-compatible SDKs usually require an API-key
option even when actual auth is handled by custom fetch headers.
Expired OAuth credentials refresh lazily in the loader before returning provider
options, and refreshed credentials are persisted through the public SDK auth
client under provider ID `noumena`.
Concurrent refresh attempts are coalesced inside one plugin process; concurrent
opencode processes can still race on the same stored credential.
The public SDK auth-set body available to plugins does not currently include
`accountId`, so refresh persistence writes only the public OAuth fields accepted
by that SDK type.

For stored API-key credentials, it should return a fetch override that sends the
key as `x-api-key`.

For environment-variable credentials, the config hook installs the fetch override
when `NOUMENA_API_KEY` is set because opencode only calls `auth.loader` when
stored auth exists. The environment key is captured in the fetch closure rather
than written to provider `options.apiKey`, and opencode's public provider env
loading still supplies the key needed by the OpenAI-compatible SDK. User-provided
provider overrides, including `options.fetch`, remain authoritative.

Current local smoke coverage proves the env-only model request can use the
plugin config fetch override without invoking `auth.loader`, while sending
`x-api-key` and no bearer authorization to a local mock model endpoint.

The current opencode development build also contains core Noumena provider header
handling. That core fetch override runs after external plugin auth loaders, so an
end-to-end smoke test in that build can prove the external plugin loader was
invoked and that the final mocked model request used `x-api-key`, but it cannot
prove the plugin loader's returned fetch is the final fetch implementation.

## OAuth Runtime Smoke

Current local smoke coverage can exercise opencode's public external-plugin
OAuth method runtime without real Noumena traffic. An instrumented plugin adds
mock `auto` and `code` OAuth methods under provider ID `noumena`, verifies the
CLI method picker exposes them alongside the real browser OAuth method, verifies
selected mock `auto` login calls `authorize` before `callback` and persists
returned OAuth credentials, verifies failed callbacks complete without hanging,
and verifies public HTTP authorize/callback routes invoke a `code` callback and
persist credentials.

A separate local-only smoke uses the real browser OAuth method with a mock OAuth
issuer/token endpoint. It follows the authorization URL printed by opencode's
public CLI, hits the plugin-owned loopback callback server, verifies the token
exchange request shape, and verifies OAuth credentials persist under `noumena`.

This proves the public opencode runtime shape used by the browser OAuth method.
A separate local-only mock smoke verifies expired stored OAuth refresh, refreshed
bearer model traffic, and refreshed public OAuth `auth.set` fields. These smokes
do not prove Noumena's redirect allowlist, actual browser opening behavior,
hosted relay/manual behavior, or paste-code login.

## Core-Only PR Behavior

The original opencode PR also changed core surfaces:

- It registered Noumena in core provider ID schemas.
- It added `Integration` v2 OAuth methods.
- It added native-runtime provider allowlisting for Noumena.
- It patched CLI behavior around bare provider IDs.

Those are outside the public external plugin API today.
This plugin should document those gaps clearly rather than depending on private
implementation details.
