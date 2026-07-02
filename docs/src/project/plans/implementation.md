# Implementation Plan

This plan covers runtime behavior after the repository scaffold exists.

Implementation should follow the behavior of the canonical `ncode` launcher when
choosing Noumena defaults, while keeping explicit environment overrides for tests,
staging, and local smoke checks.

Do not publish until the whole plan is implemented and publishing is explicitly
revisited. Initial publishing is expected to be a `0.x` release, likely `0.1`,
after release readiness is complete.

## Phase 0: External Plugin Compatibility Spike

Prove opencode can load this package as an external compiled plugin before
depending on any runtime behavior.

Acceptance criteria:

- opencode starts with the local plugin path.
- opencode starts with the packed tarball installed into a temporary project.
- The tested package `main` and `exports` shape loads the compiled `dist/` entry.
- The `config` hook can inject a new provider before provider loading.
- The smoke check proves the external plugin supplied the behavior, not built-in
  Noumena support in the tested opencode build.

## Phase 1: Provider Defaults

Implement provider metadata injection through the `config` hook.

Acceptance criteria:

- `cfg.provider.noumena` is added when missing.
- Existing user `provider.noumena` values are preserved.
- Provider name defaults to `Noumena`.
- Provider uses the OpenAI-compatible AI SDK provider expected by opencode.
- Default inference traffic reaches `https://api.noumena.com/v1/...`.
- `NOUMENA_BASE_URL` overrides the default inference base for tests, staging, and
  user configuration.
- `kimi-2.7-coder` is registered with Noumena's API model ID.
- Kimi defaults match `ncode`: display name `Kimi 2.7 Coder`, API model ID
  `/data/models/hf/moonshotai__Kimi-K2.7-Code`, aliases where opencode supports
  them, context/prompt limit `200000`, and max-token limit `256000`.
- Kimi pricing is omitted or marked unknown until Noumena provides official
  pricing.
- `NOUMENA_API_KEY` is listed as the provider env var.
- Unit tests cover missing config and user override merge behavior.
- A smoke check verifies the opencode provider base URL shape produces the final
  request paths Noumena expects.

## Phase 2: Header Helpers

Implement pure helpers for request-header normalization.

Acceptance criteria:

- OAuth helper removes SDK auth headers and sets bearer plus beta headers.
- API-key helper removes SDK auth headers and sets `x-api-key`.
- OAuth helper never lets the dummy SDK API key reach Noumena.
- Header stripping is case-insensitive and handles duplicate auth headers.
- Unrelated headers are preserved.
- Helper behavior is explicit about whether input headers are mutated or copied.
- Request body, signal, and other fetch options are preserved.
- Header handling works for plain objects, `Headers`, and request init values
  that opencode or the AI SDK may pass through.

## Phase 3: API-Key Auth Methods

Implement explicit stored API-key authentication before OAuth.
Keep env-only API-key support as a separate fetch-override path in Phase 6.

Acceptance criteria:

- `opencode auth login --provider noumena` offers a Noumena API-key login method.
- Stored API-key credentials are saved under provider ID `noumena`.
- Stored API keys are sent as `x-api-key`, never as bearer tokens.
- Stored API-key login does not rely on opencode's generic API-key fallback.
- Stored auth wins when opencode is using stored auth for provider `noumena`.
- Unit and smoke tests cover the stored API-key path.

Current smoke coverage uses a local mock model endpoint and an instrumented wrapper
around the compiled plugin to prove stored auth causes opencode to invoke the
plugin `auth.loader`, the loader returns a fetch override, and the final model
request sends the stored key as `x-api-key` without bearer auth. In opencode
builds that include core Noumena provider header handling, core applies its
built-in Noumena fetch override after plugin auth loaders, so the smoke cannot
prove the plugin-returned fetch is the final fetch implementation in those
builds. Unit coverage remains the direct proof of the plugin loader fetch helper.

## Phase 4: OAuth Methods

Implement browser OAuth, hosted relay/manual OAuth, and paste-code fallback where
the public Noumena and opencode APIs allow it.

Acceptance criteria:

- OAuth defaults match launched `ncode` behavior.
- Authorization URL defaults to `https://code.noumena.com/oauth/authorize`.
- Token exchange defaults to `https://code.noumena.com/oauth/token` and can be
  overridden with `NOUMENA_ISSUER_BASE_URL`.
- Client ID defaults to `noumena-code` and can be overridden with
  `NOUMENA_OAUTH_CLIENT_ID`.
- Scopes include `org:create_api_key`, `user:profile`, `user:inference`,
  `user:sessions:ncode`, `user:mcp_servers`, and `user:file_upload`.
- Authorization URL includes PKCE S256, state, client ID, redirect URI, and
  scopes.
- Browser mode binds to an explicit loopback address, not `localhost`.
- Browser mode prefers IPv4 `127.0.0.1`; if IPv4 is unavailable and IPv6 works,
  it binds to `::1`.
- Browser redirect URI exactly matches the bound address family and port:
  `http://127.0.0.1:<port>/callback` or `http://[::1]:<port>/callback`.
- Browser mode never binds to `0.0.0.0`, `::`, or an external interface.
- Browser mode validates returned `state` before accepting the code.
- Browser mode closes the callback server after success, failure, timeout, or
  cancellation.
- Browser mode renders minimal success and failure pages.
- Tests verify Noumena accepts explicit loopback IP redirect URIs; if it does not,
  browser OAuth falls back to hosted relay/manual support until the product
  allowlist changes.
- Hosted relay/manual mode follows `ncode` behavior if the relay API is usable
  from the plugin.
- Paste-code mode is available as a fallback where opencode's auth UI permits it.
- Token exchange includes the beta header.
- Tests cover URL construction, IPv4 and IPv6 redirect URI formatting, state
  validation, callback failure handling, and token exchange request shape.

Current implementation covers defaults, PKCE S256 verifier/challenge generation,
OAuth state generation, authorization URL construction, explicit loopback address
selection and redirect URI formatting, callback state/error/code parsing,
token-exchange request construction and timeout-bounded execution with the
Noumena beta header, and a local loopback callback server that validates state,
renders minimal success/failure pages, and closes after success, failure,
timeout, or cancellation. The browser `auto` auth method is wired through the
public external-plugin API and turns a successful callback code into opencode
OAuth credentials under provider ID `noumena`.
Current smoke coverage uses an instrumented local plugin that wraps the compiled
plugin config hook and adds mock OAuth methods under provider ID `noumena`. It
proves current opencode external-plugin OAuth methods appear in
`opencode auth login --provider noumena`, selected `auto` login calls
`authorize` before `callback`, returned OAuth credentials persist under
`noumena`, failed `auto` callbacks resolve without hanging, and public
authorize/callback routes invoke a `code` callback and persist returned OAuth
credentials. A separate local-only smoke drives the real browser OAuth method
through opencode's public CLI, a mock OAuth authorize/token endpoint, and the
plugin-owned loopback callback server, proving token-exchange request shape and
credential persistence without Noumena traffic.
Actual browser opening is delegated to opencode's public OAuth flow and is not
directly asserted by the smoke. Hosted relay/manual login, paste-code login,
and real Noumena redirect allowlist verification are not wired yet. Token-refresh
smoke coverage is local-only and mock-only: it stores expired OAuth credentials
through public opencode auth storage, points `NOUMENA_ISSUER_BASE_URL` at a local
token endpoint, triggers a Noumena model request through public opencode server
routes, verifies a refresh-token grant with the Noumena beta header, verifies the
mock model request uses the refreshed bearer token without refresh-token leakage,
and verifies refreshed public OAuth fields are submitted through the public SDK
auth client. The public plugin OAuth callback contract does not expose a
cancellation signal;
plugin-owned timeout or cancellation handling must resolve the callback as failed
rather than expecting opencode to interrupt it.

## Phase 5: Auth Loader

Implement `auth.loader` for stored OAuth and API-key credentials.

Acceptance criteria:

- OAuth credentials return a dummy API key plus fetch override.
- Expired OAuth credentials refresh before the model request.
- Refreshed credentials are persisted through opencode's auth client.
- Refresh uses the refresh-token grant.
- Refresh preserves the old refresh token if the response omits a new one.
- Concurrent refresh attempts are coalesced inside a single plugin process.
- Cross-process refresh races are documented rather than locked in the first
  implementation.
- Stored API keys return a fetch override that sends `x-api-key`.
- Unit tests cover refresh, refresh failure, refresh-token rotation/preservation,
  persistence failure, concurrency, and request header behavior.

Current implementation covers the stored credential loader paths: stored OAuth
credentials return a dummy SDK API key plus a fetch override that sends
`Authorization: Bearer <access token>` and
`anthropic-beta: oauth-2025-04-20` while stripping SDK auth headers, expired
OAuth credentials refresh through the refresh-token grant before the model
request, refreshed credentials persist through the public SDK auth client under
provider ID `noumena`, omitted refresh tokens are preserved, rotated refresh
tokens are persisted, and concurrent refresh attempts are coalesced inside a
single plugin process. Stored API-key credentials continue to return a fetch
override that sends `x-api-key`. Cross-process refresh races remain a documented
limitation rather than a locked path. The public SDK client available through
`PluginInput.client` does not currently type `accountId` on `auth.set` OAuth
bodies, so refresh persistence writes only the public SDK fields until a
compatible public persistence path is confirmed.

## Phase 6: Env-Only API-Key Fetch Override

Ensure `NOUMENA_API_KEY` works without stored auth even when opencode does not
call `auth.loader` for env-only credentials.

Acceptance criteria:

- Provider loaded from env sends `x-api-key`, not bearer auth.
- Env-only auth applies when no stored auth is selected or available.
- `NOUMENA_BASE_URL` is respected.
- Tests document why this path is handled outside `auth.loader`.
- Mocked model-server tests capture outgoing headers without sending real model
  traffic.

Current implementation covers the env-only API-key path through the public
`config` hook. When `NOUMENA_API_KEY` is set, the injected Noumena provider
options include a fetch override that strips SDK bearer and `x-api-key` headers
and sends the environment key as `x-api-key`. The key is captured in the fetch
closure and is not written to provider `options.apiKey`. `NOUMENA_BASE_URL`
continues to set the provider API/base URL. User-provided `provider.noumena`
values, including an explicit `options.fetch`, are preserved by the existing
merge behavior. Unit coverage documents that env-only auth is handled outside
`auth.loader` because opencode does not call the loader without stored auth.
Smoke coverage uses a local mock model server and an instrumented wrapper around
the compiled plugin to prove the env-only model request invokes the plugin
config fetch override, does not invoke `auth.loader`, sends `x-api-key`, omits
bearer auth, and sends no real Noumena traffic.

## Phase 7: opencode Smoke Testing

Test the package with a local opencode config.

Acceptance criteria:

- opencode starts with the local plugin path.
- `opencode auth login --provider noumena` shows Noumena plugin auth methods.
- Stored API-key login can be exercised without sending real model traffic.
- `NOUMENA_API_KEY=test opencode models` includes the Noumena provider or reaches
  the expected point for the installed opencode version.
- A mocked or non-production base URL can verify outgoing headers without sending
  real model traffic.
- Test fixtures include a mock OAuth issuer/token endpoint, mock model endpoint
  that captures headers, and temporary opencode config/auth storage.
- Logs, snapshots, and CI output redact tokens and API keys.

The stored API-key smoke currently covers the mock model endpoint and temporary
opencode config/auth storage for API-key auth. The env-only API-key smoke covers
mock model traffic with `NOUMENA_API_KEY` and no stored auth. The OAuth runtime
smoke covers mock external-plugin OAuth method discovery, callback invocation,
failed-callback completion, code callbacks through public opencode routes, and
credential persistence. A local mock OAuth issuer/token fixture now drives the
real browser OAuth method through the public CLI and verifies the authorize and
token-exchange request shapes without real Noumena traffic. The same local/mock
fixture now verifies expired stored OAuth refresh, refreshed bearer model
headers, and refreshed public OAuth persistence through the public SDK auth
client without real Noumena traffic. Local opencode route calls inside the mock
smoke suite are timeout-bounded so compatibility stalls fail with phase-specific
diagnostics rather than only hitting the outer per-version smoke timeout.

## Phase 8: Publish Readiness

Before first npm publish, after explicit approval to publish:

- Confirm the implemented defaults still match actual `ncode` behavior.
- Determine the supported opencode version policy, including whether first
  release docs list an exact tested-version set or a minimum range.
- Decide whether to add `engines.opencode` after compatibility smoke tests prove
  the chosen support shape and opencode engine-field behavior is understood.
- Add CI tarball install test.
- Verify opencode can import the installed compiled plugin entry.
- Update README from planned wording to actual usage.
- Cut the first changelog entry.
- Document supported opencode versions, auth modes, known limitations versus
  first-class opencode provider support, and unknown pricing.

Current release-readiness prep has updated the README and changelog from planned
wording to current usage/status, auth modes, mock smoke coverage, compatibility
unknowns, limitations, and pre-publish blockers. The Phase 8 CI tarball
install/import criterion is now prepared through a GitHub Actions workflow for
pull requests, `main` branch pushes, and manual dispatch. It runs build,
typecheck, unit tests, Markdown lint, mdBook build/test, the existing
local/mock-only smoke suite, dry-run packaging with package-contents assertions,
the smoke suite's generated-tarball install/import checks, and a public
`engines.opencode` fixture probe. PR, push, and manual CI runs default to
the current proposed pinned pre-publish matrix: `opencode-ai@1.15.13`, `1.16.2`,
`1.17.8`, and `1.17.9`. A local mock-only compatibility smoke runner makes
additional released CLI probes repeatable without declaring support prematurely.
A named `test:compat:pinned` script now runs the same proposed pinned matrix for
local release-prep evidence.
The GitHub Actions workflow now writes no-secrets Step Summary evidence for the
docs job and for each compatibility-matrix job so the release-prep packet can be
filled from summarized CI status rather than raw logs. The docs summary now
records Markdown lint, mdBook build/test status, and release-candidate guardrails
for package version, package name, `private: true`, `engines.opencode`, tag,
publish route, and publish approval; each matrix summary records a concise package
file summary from `pack:dry-run`. The workflow actions are now pinned to full
commit SHAs, with comments recording the source tags, so release-prep evidence
does not depend on mutable action references.
CI and local docs checks now include a local-only release-readiness audit that
verifies the package version remains `0.0.0`, the package name remains
`opencode-noumena-plugin`, the temporary `private: true` guard remains present,
`engines.opencode` remains absent, release-prep docs mention the evidence skeleton
and release-candidate fields, workflow action references stay pinned to full
commit SHAs, the pinned compatibility matrix stays aligned across
`test:compat:pinned`, CI defaults, the manual-dispatch fallback, README wording,
and the evidence packet, the CI release-candidate, release-audit, and package
file-summary evidence rows remain visible, and no publish workflow has been
enabled.
Contributor documentation now mirrors the release-readiness guardrails: checks
stay local-only and mock-only, release evidence uses summaries instead of raw logs,
the package version/name remain unresolved, `private: true` remains present,
`engines.opencode` remains absent, and publishing workflow fields stay disabled
unless explicit publish approval exists.
Open release-prep questions are now triaged by blocker, approval-only,
deferred/non-blocking, and resolved status. Package metadata now narrows the
`@opencode-ai/plugin` peer dependency to `>=1.15.13 <2.0.0` because public
`@opencode-ai/plugin@1.0.0` tarball types do not export the `AuthHook` and
`Config` types this package imports, while public `1.15.13`, `1.16.2`, `1.17.8`,
and `1.17.9` tarball types expose the used auth/config surface.
Its parser coverage now exercises full-SHA action pin detection, real publish
signals with trailing comments, comment-only publish-signal false positives, YAML
block-scalar false positives, local action references, publish-like workflow
filenames, and both `uses:` and inline `- uses:` step syntax.
Local compatibility smoke passed on 2026-06-22 as one full pinned batch against
released CLI packages `opencode-ai@1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9`.
The integrated public engine-field probe loaded the compatible fixture and did
not load the incompatible `engines.opencode: ">=999.0.0"` fixture under each of
those released CLIs. A separate local public engine-field probe on 2026-06-21
showed the workspace development opencode CLI loading a tarball plugin even when
it declared the impossible engine range. Release documentation now records
pre-publish gates, a candidate docs-only exact tested-version support-policy
draft, CI evidence expectations, non-publishing CI status, a compatibility
decision packet checklist, and mock-only token-refresh smoke coverage. Release
documentation now also includes a first release-prep evidence packet checklist, a
reusable evidence packet template with a copyable PR body skeleton and a
first-release notes draft, per-version CI matrix evidence rows, support wording
for the current tested-version-set draft plus fallback wording for other
explicitly chosen support shapes, defaults-recheck provenance fields and wording,
dedicated actual-browser-opening and real redirect allowlist evidence fields, and
a tag-triggered publish workflow draft without enabling publishing. A
first-release OAuth scope decision now records browser OAuth and lazy stored OAuth
refresh as local/mock-verified surfaces, keeps hosted relay/manual OAuth and
paste-code login deferred unless public contracts are confirmed before publish,
and keeps real Noumena redirect allowlist verification approval-only and outside
CI. The eventual npm tarball file list now includes `CHANGELOG.md`, and
`pack:dry-run` verifies the intended package file set before publish. Package
metadata now includes `private: true` as an accidental-publish guard while these
gates remain open; remove it only in an approved release-prep change. Do not
publish until defaults are reconfirmed against actual `ncode`, compatibility
range and `engines.opencode` policy are decided, the `@opencode-ai/plugin` peer
dependency evidence is confirmed, the first-release OAuth scope decision is
confirmed for release notes, real Noumena redirect allowlist behavior is verified
or documented as unverified, and explicit publish approval is given.
