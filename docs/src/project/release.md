# Release

The planned distribution target is npm.
Publishing should not happen until the implementation plan is complete and
release timing/versioning are explicitly revisited.

## Package

The intended package name is `opencode-noumena-plugin`.

The package should expose a server plugin entry that opencode can load from a
normal plugin config entry:

```json
{
  "plugin": ["opencode-noumena-plugin"]
}
```

## Versioning

Use SemVer once releases begin.

Initial releases are expected to stay in `0.x`, likely starting around `0.1`.
Breaking behavior changes are acceptable across minor `0.x` releases but should
still be called out in the changelog.

## Release Flow

The first release flow should be simple:

1. Update `package.json` version.
2. Update `CHANGELOG.md`.
3. Open a release-prep PR.
4. Merge after CI passes.
5. Push a `vX.Y.Z` tag.
6. Publish the npm package from CI.

The preferred npm publish mechanism is GitHub Actions OIDC trusted publishing,
with an `NPM_TOKEN` fallback only if needed.

The repository currently has non-publishing CI only. Add and review the
tag-triggered publish workflow before the first tag is pushed. Do not publish
locally unless explicit publish approval also chooses that route.

The package metadata currently includes `private: true` as an accidental-publish
guard while first-release gates remain unresolved. Remove that guard only in an
approved release-prep change that also confirms the package version,
compatibility policy, and publish route. Do not bypass the guard with publish
flags or local workarounds.

## Pre-Publish Gates

First publish approval should wait for:

- Implemented defaults are rechecked against actual `ncode` behavior and any
  differences are documented.
- The supported opencode policy is chosen, including the minimum released CLI
  version and whether the supported range is open-ended or only documented as a
  tested-version set.
- The candidate released CLI matrix passes locally and in CI with pinned
  `opencode-ai` versions. Mutable dist-tags remain drift checks only.
- The `engines.opencode` decision is recorded. Keep the field absent until its
  range and advisory/enforced semantics are intentional.
- The `@opencode-ai/plugin` peer dependency range is confirmed with public
  plugin-surface evidence before first publish.
- CI release checks pass and evidence links or command summaries are attached to
  the release-prep PR.
- Hosted relay/manual OAuth and paste-code login are implemented, or they are
  explicitly out of scope for the first release notes.
- OAuth token-refresh smoke coverage stays green in the local/mock-only smoke
  suite and its evidence is included in the release-prep PR.
- Real Noumena redirect allowlist behavior for explicit loopback IP callback URIs
  is verified, or browser OAuth is documented as mock-verified only.
- `package.json` version, package contents, README compatibility notes, and
  `CHANGELOG.md` are reviewed.
- The temporary `private: true` package guard is either still present because the
  release is not approved, or is removed only as part of the approved
  release-prep change.

Evidence should summarize commands and results only. Do not include tokens, API
keys, or real Noumena request details in logs, PR bodies, or release notes.

## CI Release Checks

CI should validate release packaging on pull requests and main branch pushes.

Expected npm release checks:

- Install dependencies from lockfile.
- Build compiled JavaScript.
- Run TypeScript typecheck.
- Run tests.
- Run Markdown lint.
- Build and test the mdBook documentation.
- Run `npm pack --dry-run` or equivalent tarball packaging with package-contents
  assertions.
- Run the local release-readiness audit to keep pre-publish blockers explicit and
  publishing disabled.
- Install the generated tarball into a temporary project.
- Verify opencode can import the compiled plugin entry.
- Probe public plugin loading behavior for `engines.opencode`.

The repository now includes a GitHub Actions CI workflow for pull requests,
`main` branch pushes, and manual dispatch. It runs these checks without
publishing, using the existing local/mock-only smoke suite for tarball
install/import and opencode plugin loading coverage. A separate documentation
job installs the pinned mise Node, mdBook, and markdownlint tools, runs Markdown
lint, the release-readiness audit, and `mdbook build docs` plus
`mdbook test docs`, so docs breakages are covered outside the opencode
compatibility matrix. The docs job and each
compatibility-matrix job write a no-secrets GitHub Step Summary with
release-prep evidence rows, including Markdown lint, release-candidate guardrails,
evidence-packet alignment rows for package contents, compatibility decision
readiness, OAuth scope decision readiness, release notes readiness, the
release-readiness audit, the per-version mock smoke, tarball install/import,
engine-field, and pack-check results plus a concise package file-summary row. The
workflow actions are pinned to full commit SHAs, with comments recording the
resolved source tags, to avoid mutable action references in release evidence. PR,
push, and manual CI runs
default to the current proposed pinned pre-publish matrix: `1.15.13`, `1.16.2`,
`1.17.8`, and `1.17.9`. The dry-run packaging step now asserts the intended
package file set: `dist/`, README, changelog, licenses, and `package.json`, with
no extra top-level files. Manual workflow dispatch accepts an
`opencode_cli_versions` JSON array for exploratory compatibility smoke runs
against additional released CLI versions. Local release-prep evidence can run the
same proposed pinned matrix with `npm run test:compat:pinned`.

For the first release-prep PR, include the CI run URL for the default matrix and
fill the per-version evidence rows from the GitHub Step Summaries, not raw logs.
Summarize any local compatibility commands that were run. A local-only pass is
useful evidence, but it should not replace CI evidence for declaring support.

Publishing should happen only on `v*` tag pushes.

## Release-Prep Evidence Packet

The first release-prep PR should include a concise evidence packet in the PR body
or a linked PR comment. Include summaries and links, not raw logs.
Use the reusable [release-prep evidence packet](release-prep-evidence.md)
template as the starting point. It includes a copyable PR body skeleton that keeps
the release-prep evidence local-only, mock-only, public-surface-only, and
no-secrets unless an explicit real-service approval is recorded.

Expected evidence:

- CI run URL for the default pinned compatibility matrix on the release-prep PR.
- Confirmation that workflow actions used for release checks are pinned to full
  commit SHAs.
- Release-candidate guardrail rows for package version, package name, `private:
  true`, `engines.opencode`, proposed tag, publish route, and publish approval.
- Documentation Step Summary rows for package-contents evidence routing,
  compatibility decision readiness, OAuth scope decision readiness, and release
  notes readiness.
- Per-version CI job results for each default pinned `opencode-ai` version,
  including mock smoke, tarball install/import, and engine-field probe status.
- Exact pinned `opencode-ai` versions used for any additional manual-dispatch CI
  run, if it differs from the default matrix.
- Local command summaries for build, typecheck, unit tests, mock smoke tests,
  compatibility smoke, engine-field smoke, Markdown lint, documentation
  build/test, release-readiness audit, and dry-run packaging.
- `npm pack --dry-run` package-file summary, including confirmation that
  `dist/`, README, changelog, and license files are present, and completion of
  the pack-summary review checklist from the evidence template.
- Tarball install/import smoke result proving opencode can load the compiled
  package entry from an installed tarball.
- Compatibility decision summary: minimum opencode version, whether support is an
  open-ended range or tested-version set, and whether `engines.opencode` remains
  absent or is intentionally added.
- `@opencode-ai/plugin` peer dependency rationale for the narrowed package
  metadata range.
- Exact README and release-note compatibility wording that matches the selected
  support shape.
- OAuth release decision summary: hosted relay/manual login, paste-code login,
  token-refresh smoke evidence, actual browser-opening evidence, and real
  Noumena redirect allowlist status.
- Defaults recheck provenance: public `ncode` or Noumena surface inspected,
  version/date, and confirmation that no private opencode internals were used.
- Release-notes draft covering supported auth modes, known limitations, unknown
  pricing, and any first-release deferrals.

Evidence must not include tokens, API keys, refresh tokens, authorization codes,
or real Noumena request details.

The local release-readiness audit is a guardrail, not publish approval. It checks
that the package version remains `0.0.0`, the package name remains
`opencode-noumena-plugin`, `private: true` remains present,
`engines.opencode` remains absent, release docs still point at the evidence
skeleton and release-candidate fields, the documentation job installs the pinned
mise Node tool before npm-based checks, workflow action references stay pinned to
full commit SHAs in both `uses:` and inline `- uses:` step syntax, CI still
exposes the release-candidate guardrails, release-readiness audit,
evidence-packet alignment rows, and package file-summary evidence rows, the
`@opencode-ai/plugin` peer range remains `>=1.15.13 <2.0.0`, and no workflow
contains publish commands, publish tokens, OIDC publish permissions, tag
triggers, or publish-like workflow filenames.

## Defaults Recheck Provenance

The defaults recheck is a release-blocking provenance check, not a live service
acceptance test. Acceptable sources are public `ncode` behavior, public Noumena
documentation or release notes, or local-only `ncode` observations routed to mock
endpoints. Do not use private opencode internals or unapproved real Noumena
traffic.

The release-prep PR should include one concise provenance sentence covering the
public surface inspected, version or date, whether real Noumena traffic was sent,
and whether private opencode internals were inspected. Compare at least the
implemented provider base URL, OAuth authorize URL, OAuth token URL, OAuth client
ID, OAuth scopes, Kimi model API ID, display name, context/output limits, and
pricing status. If a public source cannot confirm a field without authentication
or real traffic, mark that field unverified instead of inferring it from private
source code.

Prepare the recheck as a source map, not as a live-service test. For each default,
record the public source class and version/date/ref used to confirm it, such as
public `ncode` CLI output, public release notes, public Noumena documentation, or
local-only `ncode` behavior pointed at mock endpoints. Do not run authenticated
`ncode` commands, open real Noumena authorization URLs, exchange or refresh real
tokens, call real models, inspect private opencode internals, or paste raw logs.
If a field is only visible through those blocked paths, leave it unverified and
keep the release decision explicit. Any separately approved real-service check
belongs in its dedicated evidence section, not in defaults provenance.

## OAuth Release-Scope Decision Prep

The current first-release OAuth scope decision is recorded in
[Decisions](decisions.md#first-release-oauth-scope): browser OAuth and lazy
stored OAuth refresh can ship as local/mock-verified surfaces, while hosted
relay/manual OAuth and paste-code login are deferred unless public contracts are
confirmed before publish. Do not treat a green mock smoke run as evidence for a
real Noumena contract.

Before the first release-prep PR, confirm that this decision still matches the
desired release scope. Any changed decision must be either "implemented before
publish" or "deferred and documented in first-release notes".

Hosted relay/manual login and paste-code login feasibility can be prepared
without Noumena traffic by inspecting only public surfaces:

- The public `@opencode-ai/plugin` OAuth method contracts available to external
  plugins.
- User-visible `ncode` behavior or public Noumena documentation, not private
  opencode internals.
- Whether the flow can be tested with local mock endpoints and temporary opencode
  auth storage.
- Whether implementation would require core `Integration` v2 registration,
  private relay endpoints, or any native-runtime allowlist change.

Record the outcome in the release-prep PR as a short decision summary. Include
the inspected public surfaces, the chosen first-release scope, the planned
release-note wording, and whether any follow-up implementation can remain
local-only and mock-only. If feasibility depends on private APIs or unverified
Noumena endpoints, keep that flow deferred instead of implementing it in the
external plugin.

Real Noumena redirect allowlist verification is separate from mock OAuth smoke
coverage. It may contact Noumena, so it must not run in CI and must not happen
without explicit approval for a real-service check. When approved, verify only
the minimum behavior needed for release notes:

- Use an approved disposable account or approved test client.
- Test explicit loopback IP callback URIs of the form
  `http://127.0.0.1:<port>/callback` and, where IPv6 is available,
  `http://[::1]:<port>/callback`.
- Record only pass/fail status, timestamp, client ID class, and the redirect URI
  forms tested.
- Do not record tokens, authorization codes, refresh tokens, API keys, raw
  request headers, or full real-service logs.

If this verification is not complete before publish approval, first-release
notes must describe browser OAuth as local/mock-verified only and identify real
Noumena redirect allowlist behavior as unverified.

The evidence packet has a dedicated redirect allowlist section so the
release-prep PR can record `Not run` explicitly instead of implying that green
mock OAuth smoke proves a real Noumena allowlist contract.

Actual browser opening behavior is delegated to opencode's public OAuth flow.
Before publish, either document that delegation as a known limitation or add a
local/mock-only assertion if opencode exposes a public, non-invasive way to test
the opener behavior.

Accept only public, non-invasive opener evidence: a documented opencode CLI,
config, or environment contract; a local mock OAuth check; or user-visible CLI
authorization URL output. Do not inspect private opencode internals to find the
browser opener implementation, and do not launch real Noumena authorization URLs
without explicit approval.

The current mock smoke suite already asserts that `opencode auth login` prints a
local mock authorization URL for the browser OAuth method. Treat that as
user-visible CLI evidence only; it does not prove that the operating system or a
browser process was opened.

## Tag-Triggered Publish Workflow Draft

Do not add or enable a publishing workflow until explicit publish approval. The
draft first-publish workflow should be reviewed in a PR before any `v*` tag is
pushed.

Expected workflow shape:

- Trigger only on `push` tags matching `v*`; keep pull requests, branch pushes,
  and manual dispatch non-publishing.
- Use least-privilege permissions: `contents: read` and `id-token: write` for npm
  trusted publishing. Do not add broader GitHub permissions unless a specific
  release step requires them.
- Use a protected GitHub Environment for publish approval if trusted publishing is
  configured with an environment.
- Check that the tag version exactly matches `package.json` before publishing.
- Install with `npm ci`, build, typecheck, run unit tests, run local/mock-only
  smoke tests, run engine-field smoke, and run dry-run packaging before the real
  publish step.
- Reuse the same Node major version and pinned opencode compatibility matrix that
  release docs declare for the package being published.
- Prefer `npm publish --provenance`; add an `NPM_TOKEN` fallback only if trusted
  publishing is unavailable, and never print token-bearing environment values.
- Keep the package unpublished if any release-readiness gate is unresolved, even
  when CI is green.

This repository intentionally has no tag-triggered publishing workflow yet.

## opencode Compatibility Strategy

Do not declare a supported opencode range from a single passing CLI version.

The first release-prep PR should include a compatibility decision packet that
answers these questions before publish approval:

- Which pinned released `opencode-ai` versions passed the default CI matrix?
- Which additional pinned released versions, if any, were tested by manual CI or
  local mock-only compatibility smoke?
- Is first-release compatibility documented as an exact tested-version set, a
  docs-only open-ended range, or an intentional `engines.opencode` range?
- If a minimum opencode version is being declared, why is that floor chosen? If
  not, which exact tested versions are documented instead?
- If `engines.opencode` stays absent, what wording tells users compatibility is
  documented rather than package-manager-enforced?
- If `engines.opencode` is added, did the selected released CLIs handle
  compatible and incompatible public tarball plugins in the intended advisory or
  enforced way?
- Does the README and release-notes draft use the same support wording as the
  evidence packet?

Before adding `engines.opencode`, run mock-only compatibility smoke checks
against pinned released `opencode-ai` versions that bracket the candidate
minimum and current release. Local probes can use:

```sh
mise exec -- npm run test:compat:pinned
mise exec -- npm run test:engines
```

The `test:compat:pinned` script currently runs `opencode-ai@1.15.13`, `1.16.2`,
`1.17.8`, and `1.17.9`, matching the default CI matrix. `test:compat` with
additional command arguments or `OPENCODE_COMPAT_VERSIONS` can run the same smoke
suite against other version specs. Mutable dist-tags such as `latest` may be
useful for drift detection, but do not use them as support evidence. Slow
compatibility runs can raise the per-version smoke timeout with
`OPENCODE_NOUMENA_COMPAT_SMOKE_TIMEOUT_MS`. The compatibility smoke runner also
runs the public `engines.opencode` fixture probe under each installed CLI. It
builds the plugin once per invocation, then removes successful per-version CLI,
home, smoke, and engine artifacts while preserving failed-version artifacts for
debugging. The mock smoke suite bounds local opencode route calls so route stalls
fail with phase-specific timeout messages before the outer per-version smoke
timeout is exhausted.

Current local evidence from 2026-06-22: the mock-only compatibility runner passed
as one full pinned batch against `opencode-ai@1.15.13`, `1.16.2`, `1.17.8`, and
`1.17.9` without Noumena traffic. Treat this as useful evidence, not a support
declaration, until the matrix passes in CI and an intentional support policy is
chosen.

Current public engine-field evidence from 2026-06-21 is version-dependent. A
disposable tarball plugin with `engines.opencode: ">=999.0.0"` still loaded under
the workspace development opencode CLI, observed as `0.0.0-dev-202606182233`.
The integrated compatibility runner's engine-field probe under
`opencode-ai@1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9` loaded the compatible
fixture but did not load the incompatible fixture, with `opencode debug config`
still exiting successfully.

Candidate support-policy draft:

- Prefer a docs-only exact tested-version set for the first release: document the
  pinned released `opencode-ai` versions that pass release-prep CI and do not
  infer an open-ended minimum from the oldest passing version.
- Use `1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9` as the current candidate set
  because that default matrix already has a local full-batch mock-only pass.
- Keep `engines.opencode` absent for this draft and say compatibility is
  documented rather than package-manager-enforced.
- Treat `1.15.13` as a candidate tested version, not a declared support floor,
  unless a later release-prep decision intentionally switches to an open-ended
  range.
- If the release-prep decision switches to an `engines.opencode` range, match it
  to the documented support floor and add it only after confirming the selected
  released CLIs handle incompatible public tarball plugins as expected.
- Keep mutable dist-tag checks as drift detection rather than release-blocking
  evidence.

Add `engines.opencode` only after the chosen range passes the tarball
install/import and plugin-loading smoke checks, and only after deciding whether
the field is advisory or enforced for that range. Under the current docs-only
tested-version-set draft, leave the field absent.

## Public Plugin Peer Dependency

The package declares `@opencode-ai/plugin` as a peer dependency because its source
imports public plugin types for the server plugin, config hook, auth hook, and SDK
client access. This is separate from the supported `opencode-ai` CLI compatibility
policy.

The first-release metadata uses `>=1.15.13 <2.0.0`. The lower bound is the oldest
currently proposed release-prep matrix version and is supported by public tarball
type evidence: `@opencode-ai/plugin@1.0.0` does not export the `AuthHook` and
`Config` types imported by this package, while public `1.15.13`, `1.16.2`,
`1.17.8`, and `1.17.9` tarballs expose the `AuthHook`, `Config`,
`PluginInput.client`, OAuth `auto` and `code` result shapes, and optional OAuth
`accountId`/`enterpriseUrl` fields used or documented by this plugin. The
`<2.0.0` upper bound avoids promising compatibility with a future major public
plugin surface before release prep has evidence for it.

Do not broaden the peer range before first publish unless the release-prep packet
records public package-surface evidence for the broader range. Do not use private
opencode internals as peer-range evidence.

## OAuth Token-Refresh Smoke Coverage

Refresh smoke is implemented in the local/mock-only smoke suite. It:

1. Starts opencode through the public CLI and public server routes, as the smoke
   suite already does.
2. Stores expired Noumena OAuth credentials through public auth storage using
   marker access and refresh tokens.
3. Points `NOUMENA_ISSUER_BASE_URL` at a local mock token endpoint and points
   model traffic at a local mock model endpoint.
4. Triggers a Noumena model request and verifies the token endpoint receives a
   refresh-token grant with Noumena's OAuth beta header.
5. Verifies the model request uses the refreshed access token and does not leak
   the old token or refresh tokens to model traffic.
6. Verifies the public SDK auth client receives only public OAuth fields until
   the `accountId` persistence path is confirmed through public plugin APIs.

This smoke does not open a browser, contact Noumena, print marker secrets, or
depend on private opencode internals.

## Documentation Release Notes

Each release should document:

- Supported opencode version range.
- Noumena auth modes supported.
- Known limitations versus first-class opencode provider support.
- Any required Noumena production contract assumptions.
