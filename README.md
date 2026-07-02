# opencode-noumena-plugin

Noumena provider plugin for opencode.

## What This Is

This is an external opencode plugin that packages the public-plugin-compatible
parts of
[anomalyco/opencode#33021](https://github.com/anomalyco/opencode/pull/33021)
without requiring a patched opencode build.

The plugin registers Noumena as an opencode provider, adds the Noumena Kimi
coding model, exposes Noumena authentication methods, and normalizes request
headers for Noumena's API contract.

## Status

This package is not published yet.
`package.json` intentionally has `private: true` as an accidental-publish guard
while release-readiness gates remain open. Remove that guard only in an approved
release-prep change that also confirms the version, compatibility policy, and
publish route.

The current implementation is a TypeScript-authored npm package that builds to
compiled ESM JavaScript under `dist/` and uses only the public
`@opencode-ai/plugin` API.

Current local and mock-only coverage verifies:

- Local path plugin loading.
- Packed tarball plugin loading.
- Installed tarball import of the compiled `dist/index.js` entry.
- Noumena provider and model metadata injection.
- Stored API-key login and model-request headers.
- Env-only `NOUMENA_API_KEY` model-request headers.
- Browser OAuth against a local mock authorize/token endpoint.
- Expired stored OAuth token refresh against a local mock token endpoint.
- Public external-plugin OAuth method discovery and callback persistence.
- User-visible authorization URL and callback behavior for browser OAuth against
  local mock endpoints only; this does not prove real OS browser launch or access
  the real Noumena authorization endpoint.
- Bounded local opencode route calls in smoke tests so route stalls fail with
  phase-specific timeout diagnostics.
- Public tarball plugin loading with compatible and incompatible
  `engines.opencode` fixture ranges.

Repository CI is configured to run build, typecheck, unit tests, Markdown lint,
mdBook build/test, mock smoke tests, dry-run packaging with package-contents
assertions, and tarball install/import coverage on pull requests and `main`
branch pushes. CI writes no-secrets GitHub Step Summary evidence rows for the
docs job and each compatibility-matrix job, including release-candidate guardrail
rows for package version, package name, `private: true`, `engines.opencode`, tag,
publish route, publish approval, package-contents evidence routing,
compatibility decision readiness, OAuth scope decision readiness, and release
notes readiness. Workflow actions are pinned to full commit SHAs. PR, push, and
manual CI runs default to the current proposed pinned pre-publish `opencode-ai`
matrix. The local
`test:compat:pinned` script runs the same proposed pinned matrix for
release-prep evidence. The manual CI dispatch accepts an `opencode_cli_versions`
JSON array for exploratory compatibility smoke runs against additional released
CLI versions.

Open before first publish:

- Confirm implemented defaults still match public `ncode` or Noumena surfaces.
- Confirm the draft first-release compatibility shape: a docs-only exact
  tested-version set for pinned released `opencode-ai` versions that pass
  release-prep CI.
- Confirm the narrowed `@opencode-ai/plugin` peer range still matches public
  plugin-surface evidence.
- Record CI evidence for the candidate pinned matrix before turning local
  compatibility evidence into a support declaration.
- Keep `engines.opencode` absent unless a later explicit release-prep decision
  intentionally chooses a metadata-enforced range.
- Keep CI green for build, tests, docs, pack dry-run/package-contents checks,
  and tarball install/import smoke.
- Verify the real Noumena redirect allowlist for explicit loopback IP callbacks
  with explicit approval, or document browser OAuth as local/mock-verified and
  real redirect allowlist behavior as unverified.
- Confirm the recorded first-release OAuth scope decision; hosted relay/manual
  OAuth and paste-code login remain deferred unless public plugin and Noumena
  contracts are confirmed before publish.
- Fill the release-prep evidence packet with CI links, local command summaries,
  per-version CI matrix results, package contents, compatibility policy, defaults
  recheck provenance, OAuth scope, actual browser-opening status, redirect
  allowlist status, and release notes.
- Add and review a tag-triggered publish workflow from the release documentation
  before pushing the first `v*` tag.
- Remove the temporary `private: true` package guard only after explicit publish
  approval and the release-prep packet are complete.
- Get explicit publish approval, cut a version, tag, and publish.

## Usage

After publish, add the package to opencode config:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["opencode-noumena-plugin"]
}
```

During local development, load this checkout directly:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["/path/to/opencode-noumena-plugin"]
}
```

opencode loads plugins at startup. Restart opencode after changing plugin files
or plugin config.

Select the default Noumena model with:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["opencode-noumena-plugin"],
  "model": "noumena/kimi-2.7-coder"
}
```

The plugin maps `noumena/kimi-2.7-coder` to Noumena's API model ID
`/data/models/hf/moonshotai__Kimi-K2.7-Code`, display name `Kimi 2.7 Coder`,
context limit `200000`, and output limit `256000`.
Pricing is intentionally omitted until Noumena provides official pricing.

## Authentication

Use opencode's provider login flow:

```sh
opencode auth login --provider noumena
```

The plugin currently exposes:

- `Noumena OAuth (browser)` for browser OAuth with PKCE and an explicit loopback
  IP callback server.
- `Noumena API key` for stored API-key auth.
- `NOUMENA_API_KEY` for env-only API-key auth without stored credentials.

Stored API keys and env-only API keys are sent as `x-api-key`, never bearer auth.
Stored OAuth credentials are sent as bearer auth with Noumena's OAuth beta
header. Expired stored OAuth credentials refresh lazily before model requests,
and concurrent refreshes are coalesced inside one plugin process.

The public SDK `auth.set` type available to plugins does not currently expose an
`accountId` field for refresh persistence. Refreshed credentials therefore write
only the public SDK OAuth fields until a compatible public path is confirmed.

## Environment

| Variable | Purpose |
| -------- | ------- |
| `NOUMENA_API_KEY` | Direct API-key authentication. |
| `NOUMENA_BASE_URL` | Override Noumena inference base URL. |
| `NOUMENA_ISSUER_BASE_URL` | Override OAuth token issuer for tests or staging. |
| `NOUMENA_OAUTH_WEB_BASE_URL` | Override OAuth authorization host for tests. |
| `NOUMENA_OAUTH_CLIENT_ID` | Override OAuth client ID for tests or staging. |

## Compatibility

The minimum supported opencode version for an open-ended range is not determined
yet, so the package does not declare `engines.opencode`.
The package peer dependency on `@opencode-ai/plugin` is `>=1.15.13 <2.0.0`.
That is public plugin API metadata, not an opencode CLI support declaration. It
was narrowed from `>=1.0.0` because the public `@opencode-ai/plugin@1.0.0`
tarball does not export `AuthHook` or `Config`, while public `1.15.13`,
`1.16.2`, `1.17.8`, and `1.17.9` tarballs expose the `AuthHook`, `Config`,
`PluginInput.client`, and OAuth result fields used here. Release-prep CI still
chooses the exact documented CLI versions.
The current first-release support-policy draft is a docs-only exact
tested-version set for `opencode-ai` `1.15.13`, `1.16.2`, `1.17.8`, and
`1.17.9`: compatibility would be documented for those versions and not enforced
by package metadata. Keep `engines.opencode` absent unless a later explicit
release-prep decision adds an intentional range. This draft is not a final
support declaration until release-prep CI evidence exists and the release-prep
decision packet approves the exact wording.
Current local smoke coverage has been run against the development opencode CLI
available in this workspace, observed as `0.0.0-dev-202606182233`.
Repository CI is configured to install and smoke-test against the proposed pinned
pre-publish `opencode-ai` matrix by default, but that configured matrix is not
yet a supported-version range.

Mock-only compatibility smoke passed locally as one full pinned batch on
2026-06-22 against these released CLI packages:

- `opencode-ai@1.15.13`
- `opencode-ai@1.16.2`
- `opencode-ai@1.17.8`
- `opencode-ai@1.17.9`

This is release-readiness evidence, not a declared support range or minimum
supported version, until release-prep CI evidence and approval finalize the
compatibility wording.

Local public engine-field probes on 2026-06-21 found version-dependent behavior:
the workspace development opencode CLI loaded both a compatible fixture and an
impossible `engines.opencode: ">=999.0.0"` fixture, while
`opencode-ai@1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9` loaded the compatible
fixture but did not load the incompatible fixture. Do not add
`engines.opencode` until the supported-version matrix and field semantics are
intentional.

Compatibility probes are mock-only and can be run locally against explicit
released CLI versions:

```sh
mise exec -- npm run test:compat:pinned
mise exec -- npm run test:engines
```

The `test:compat:pinned` script currently runs `opencode-ai@1.15.13`, `1.16.2`,
`1.17.8`, and `1.17.9`, matching the default CI matrix. To test other candidate
versions, run `test:compat` with explicit version specs or set
`OPENCODE_COMPAT_VERSIONS`. Mutable dist-tags such as `latest` are useful for
exploratory drift checks, but support decisions should be based on pinned
released versions. Slow compatibility runs can raise the per-version smoke
timeout with `OPENCODE_NOUMENA_COMPAT_SMOKE_TIMEOUT_MS`. The compatibility
runner preserves failed-version artifacts for debugging and removes successful
per-version artifacts to keep local temp usage bounded. The mock smoke suite
also bounds local opencode HTTP route calls so a stalled local route reports the
affected phase instead of only consuming the outer compatibility timeout.

Before publish, compatibility smoke tests should prove the chosen support shape.
For the current draft, the package should document only the exact CI-passing
released versions here and should not infer an open-ended minimum from the oldest
passing version. Any `engines.opencode` field should be added only after a later
explicit decision that the range and advisory/enforced semantics are intentional.
The release documentation includes the current support-policy draft, CI evidence
checklist, release-prep evidence packet template with a copyable PR body skeleton,
tested-version-set wording and fallback support-shape options, OAuth
release-scope decision checklist, browser-opening and redirect allowlist evidence
fields, and draft tag-triggered publish workflow shape; no publishing workflow is
enabled yet.

## Scope

The plugin supports:

- Provider registration for `noumena`.
- The current Noumena Kimi coding model entry, with unknown pricing.
- OAuth browser login with explicit loopback IP callbacks.
- Lazy stored OAuth token refresh.
- Stored API-key login.
- `NOUMENA_API_KEY` environment variable authentication.
- `NOUMENA_BASE_URL` overrides for testing or non-production deployments.
- Header normalization for OAuth and API-key requests.

Current limitations:

- Hosted relay/manual OAuth and paste-code login are not implemented yet.
- Real Noumena redirect allowlist compatibility for explicit loopback IP callback
  URIs has not been verified.
- Actual browser opening is delegated to opencode's public OAuth flow and is not
  directly asserted by the smoke suite.
- OAuth token refresh has local mock-only smoke coverage but has not been verified
  against real Noumena token endpoints.
- Cross-process OAuth refresh races are documented but not locked.
- Current opencode development builds with built-in Noumena header handling may
  apply a core fetch override after external plugin auth loaders. In that case,
  smoke proves the plugin loader was invoked and final headers are correct, while
  unit tests remain the direct proof of the plugin loader's returned fetch helper.
- Core-only behavior from the source PR is not implemented unless opencode exposes
  public plugin APIs for it. This includes core `Integration` v2 registration and
  native-runtime provider allowlisting.

## Development

Local checks:

```sh
mise exec -- npm run build
mise exec -- npm run typecheck
mise exec -- npm test
mise exec -- markdownlint-cli2 "**/*.md"
mise exec -- npm run release:audit
mise exec -- mdbook build docs
mise exec -- mdbook test docs
mise exec -- npm run test:smoke
mise exec -- npm run test:compat:pinned
mise exec -- npm run test:engines
mise exec -- npm run pack:dry-run
```

The release audit is local-only and checks that release blockers remain explicit:
the package version remains `0.0.0`, the package name remains
`opencode-noumena-plugin`, `private: true` is still present,
`engines.opencode` is absent, release-prep docs mention the evidence skeleton and
release-candidate fields, workflow action references stay pinned to full commit
SHAs, the pinned compatibility matrix stays aligned across `test:compat:pinned`,
CI defaults, the manual-dispatch fallback, README wording, and the evidence
packet, the `@opencode-ai/plugin` peer range remains narrowed to
`>=1.15.13 <2.0.0`, CI still exposes the release-candidate, release-audit, and
package file-summary evidence rows, and no publish workflow is enabled. The smoke
suite uses temporary opencode config/auth storage, local mock OAuth and model
endpoints, and redacted output. It must not send real Noumena traffic or print
tokens/API keys. The pack dry run verifies that the npm package contains only
`dist/`, README, changelog, license files, and `package.json`.

## Project Documentation

For project scope, architecture, implementation plans, and release notes, see
[`docs/src/project/`](docs/src/project/index.md).

The scaffold plan is in
[`docs/src/project/plans/scaffold.md`](docs/src/project/plans/scaffold.md).

## License

This project uses `MIT OR Apache-2.0`, matching the author's current repository
convention.
