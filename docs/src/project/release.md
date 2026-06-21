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

The repository now includes a GitHub Actions CI workflow for pull requests,
`main` branch pushes, and manual dispatch. It runs these checks without
publishing, using the existing local/mock-only smoke suite for tarball
install/import and opencode plugin loading coverage. The current CI smoke job
installs the released `opencode-ai@1.17.8` CLI package; broader opencode version
range verification remains a Phase 8 pre-publish task. Manual workflow dispatch
accepts an `opencode_cli_versions` JSON array for exploratory compatibility
smoke runs against additional released CLI versions. Manual dispatch defaults to
the current proposed pinned pre-publish matrix: `1.15.13`, `1.16.2`, `1.17.8`,
and `1.17.9`.

Publishing should happen only on `v*` tag pushes.

## opencode Compatibility Strategy

Do not declare a supported opencode range from a single passing CLI version.

Before adding `engines.opencode`, run mock-only compatibility smoke checks
against pinned released `opencode-ai` versions that bracket the candidate
minimum and current release. Local probes can use:

```sh
mise exec -- npm run test:compat -- 1.15.13 1.16.2 1.17.8 1.17.9
```

`OPENCODE_COMPAT_VERSIONS` or additional command arguments can run the same
smoke suite against multiple version specs. Mutable dist-tags such as `latest`
may be useful for drift detection, but do not use them as support evidence.
Slow compatibility runs can raise the per-version smoke timeout with
`OPENCODE_NOUMENA_COMPAT_SMOKE_TIMEOUT_MS`.

Current local evidence from 2026-06-21: the mock-only compatibility runner passed
against `opencode-ai@1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9` without Noumena
traffic. One all-version batch run hit the previous 240s per-version timeout on
`1.17.9`; an isolated rerun of `1.17.9` passed with the warmed cache. Treat this
as useful evidence, not a support declaration, until the matrix is repeated in CI
and opencode plugin engine-field behavior is confirmed.

Add `engines.opencode` only after the chosen range passes the tarball
install/import and plugin-loading smoke checks, and after confirming opencode
honors that engine field for plugin packages.

## Documentation Release Notes

Each release should document:

- Supported opencode version range.
- Noumena auth modes supported.
- Known limitations versus first-class opencode provider support.
- Any required Noumena production contract assumptions.
