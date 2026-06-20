# opencode-noumena-plugin

Noumena provider plugin for opencode.

## What This Is

This repository is for an external opencode plugin that packages the useful parts
of [anomalyco/opencode#33021](https://github.com/anomalyco/opencode/pull/33021)
without carrying a patched opencode build.

The intended plugin will register Noumena as an opencode provider, expose Noumena
authentication methods, and normalize request headers for Noumena's API contract.

## Status

Package scaffold is in place.
The repository now contains a TypeScript-authored npm package that builds to
compiled ESM JavaScript under `dist/`.

Runtime provider registration, stored API-key authentication, browser OAuth
method wiring, request-header normalization helpers, and local/mock opencode
smoke tests are in place.
Hosted relay/manual OAuth, paste-code fallback, OAuth auth-loader refresh, and
env-only API-key fetch override work remain pending.

## Intended Use

The expected installed configuration will be:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["opencode-noumena-plugin"]
}
```

After installation, users should be able to authenticate with either Noumena OAuth
or a Noumena API key, then select the Noumena Kimi coding model from opencode.

## Scope

The plugin is expected to support:

- Provider registration for `noumena`.
- The current Noumena Kimi coding model entry.
- OAuth browser login with explicit loopback IP callbacks.
- OAuth hosted relay/manual login and paste-code fallback where feasible.
- Stored API-key login.
- `NOUMENA_API_KEY` environment variable authentication.
- `NOUMENA_BASE_URL` overrides for testing or non-production deployments.
- Header normalization for OAuth and API-key requests.

The plugin is not expected to support opencode core-only behavior that is not
available through the public plugin API.
That includes the PR's core `Integration` v2 registration and native-runtime
allowlisting unless opencode exposes suitable plugin hooks later.

## Project Documentation

For project scope, architecture, implementation plans, and release notes, see
[`docs/src/project/`](docs/src/project/index.md).

The scaffold plan is in
[`docs/src/project/plans/scaffold.md`](docs/src/project/plans/scaffold.md).

## License

This project uses `MIT OR Apache-2.0`, matching the author's current repository
convention.
