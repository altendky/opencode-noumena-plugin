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
- CI release checks pass and evidence links or command summaries are attached to
  the release-prep PR.
- Hosted relay/manual OAuth and paste-code login are implemented, or they are
  explicitly out of scope for the first release notes.
- OAuth token-refresh smoke coverage is added, or it is explicitly deferred in
  the first release notes with the existing unit-test evidence called out.
- Real Noumena redirect allowlist behavior for explicit loopback IP callback URIs
  is verified, or browser OAuth is documented as mock-verified only.
- `package.json` version, package contents, README compatibility notes, and
  `CHANGELOG.md` are reviewed.

Evidence should summarize commands and results only. Do not include tokens, API
keys, or real Noumena request details in logs, PR bodies, or release notes.

## CI Release Checks

CI should validate release packaging on pull requests and main branch pushes.

Expected npm release checks:

- Install dependencies from lockfile.
- Build compiled JavaScript.
- Run TypeScript typecheck.
- Run tests.
- Run `npm pack --dry-run` or equivalent tarball packaging.
- Install the generated tarball into a temporary project.
- Verify opencode can import the compiled plugin entry.
- Probe public plugin loading behavior for `engines.opencode`.

The repository now includes a GitHub Actions CI workflow for pull requests,
`main` branch pushes, and manual dispatch. It runs these checks without
publishing, using the existing local/mock-only smoke suite for tarball
install/import and opencode plugin loading coverage. PR, push, and manual CI
runs default to the current proposed pinned pre-publish matrix: `1.15.13`,
`1.16.2`, `1.17.8`, and `1.17.9`. Manual workflow dispatch accepts an
`opencode_cli_versions` JSON array for exploratory compatibility smoke runs
against additional released CLI versions.

For the first release-prep PR, include the CI run URL for the default matrix and
summarize any local compatibility commands that were run. A local-only pass is
useful evidence, but it should not replace CI evidence for declaring support.

Publishing should happen only on `v*` tag pushes.

## opencode Compatibility Strategy

Do not declare a supported opencode range from a single passing CLI version.

Before adding `engines.opencode`, run mock-only compatibility smoke checks
against pinned released `opencode-ai` versions that bracket the candidate
minimum and current release. Local probes can use:

```sh
mise exec -- npm run test:compat -- 1.15.13 1.16.2 1.17.8 1.17.9
mise exec -- npm run test:engines
```

`OPENCODE_COMPAT_VERSIONS` or additional command arguments can run the same
smoke suite against multiple version specs. Mutable dist-tags such as `latest`
may be useful for drift detection, but do not use them as support evidence.
Slow compatibility runs can raise the per-version smoke timeout with
`OPENCODE_NOUMENA_COMPAT_SMOKE_TIMEOUT_MS`. The compatibility smoke runner also
runs the public `engines.opencode` fixture probe under each installed CLI. It
builds the plugin once per invocation, then removes successful per-version CLI,
home, smoke, and engine artifacts while preserving failed-version artifacts for
debugging.

Current local evidence from 2026-06-21: the mock-only compatibility runner passed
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

- Treat `opencode-ai@1.15.13` as the current candidate minimum only because it is
  the oldest pinned released CLI with a local full-batch mock-only pass.
- Treat `1.16.2`, `1.17.8`, and `1.17.9` as bracket/current evidence, not a
  support declaration by themselves.
- Declare support only after the chosen pinned matrix passes in CI. If support is
  documented as an open-ended range, keep mutable dist-tag checks as drift
  detection rather than release-blocking evidence.
- If `engines.opencode` is added, match it to the documented support floor and
  only add it after confirming the selected released CLIs enforce incompatible
  public tarball plugins as expected.
- If engine semantics remain version-dependent, prefer a docs-only compatibility
  statement for the first release instead of declaring `engines.opencode`.

Add `engines.opencode` only after the chosen range passes the tarball
install/import and plugin-loading smoke checks, and only after deciding whether
the field is advisory or enforced for that range.

## OAuth Token-Refresh Smoke Plan

Keep refresh smoke local-only and mock-only:

1. Start opencode through the public CLI and public server routes, as the current
   smoke suite does.
2. Store expired Noumena OAuth credentials through public auth storage using
   marker access and refresh tokens.
3. Point `NOUMENA_ISSUER_BASE_URL` at a local mock token endpoint and point model
   traffic at a local mock model endpoint.
4. Trigger a Noumena model request and verify the token endpoint receives a
   refresh-token grant with Noumena's OAuth beta header.
5. Verify the model request uses the refreshed access token and does not leak the
   old token or refresh token in output.
6. Verify persisted auth updates only the public SDK OAuth fields until the
   `accountId` persistence path is confirmed through public plugin APIs.

This plan should not open a browser, contact Noumena, print marker secrets, or
depend on private opencode internals.

## Documentation Release Notes

Each release should document:

- Supported opencode version range.
- Noumena auth modes supported.
- Known limitations versus first-class opencode provider support.
- Any required Noumena production contract assumptions.
