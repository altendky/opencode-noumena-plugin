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
range verification remains a Phase 8 pre-publish task.

Publishing should happen only on `v*` tag pushes.

## Documentation Release Notes

Each release should document:

- Supported opencode version range.
- Noumena auth modes supported.
- Known limitations versus first-class opencode provider support.
- Any required Noumena production contract assumptions.
