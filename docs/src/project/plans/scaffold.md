# Scaffold Plan

This plan covers the next phase after the documentation-only start.

## Repository Metadata

Add:

- `package.json`
- `package-lock.json`
- `tsconfig.json`
- `vitest.config.ts`
- `.gitignore`
- `.markdownlint-cli2.yaml`
- `.lychee.toml`
- `mise.toml`

The `LICENSE-MIT` and `LICENSE-APACHE` files are already present and should be
included in the eventual npm package.

Use package metadata aligned with existing author repos:

- Name: `opencode-noumena-plugin`
- License: `MIT OR Apache-2.0`
- Type: `module`
- Source language: TypeScript
- Published entry: compiled ESM JavaScript under `dist/`
- Keywords: `opencode`, `opencode-plugin`, `noumena`, `oauth`, `provider`
- Peer dependency: `@opencode-ai/plugin`

Target current/latest opencode during implementation.
Decide whether to add `engines.opencode` after the minimum supported opencode
version is tested before publishing.

## opencode Plugin Requirements

The package scaffold needs a server plugin entry that opencode can import
directly from the configured plugin spec.

Required opencode-specific pieces:

- The source plugin entry should export the plugin function as the default export.
- The exported function should satisfy `Plugin` from `@opencode-ai/plugin`.
- Build output should be compiled ESM JavaScript under `dist/`.
- The package should expose the compiled server entry through `main` and the
  exact `exports` shape opencode requires for the tested version.
- Include an early compatibility spike that verifies local-path loading and
  packed-tarball loading with opencode.
- The npm `files` allowlist should include `dist/`, `README.md`, and both license
  files.
- `@opencode-ai/plugin` should be available for types during development and as a
  peer dependency for consumers.

No `.opencode/` config, MCP server, agent, or skill files are required for the
package itself.

## Package Scripts

Expected scripts:

```json
{
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "pack:dry-run": "node scripts/pack-contents-smoke.mjs"
  }
}
```

The package should publish compiled JavaScript rather than TypeScript source.

## Source Layout

Initial layout:

```text
src/index.ts
src/plugin.ts
src/provider.ts
src/oauth.ts
src/headers.ts
src/config.ts
test/provider.test.ts
test/oauth.test.ts
test/headers.test.ts
```

Keep helpers small and testable.
Avoid adding abstractions until there is reuse.

## Documentation Tooling

Add mdBook tooling through `mise` and document these commands:

```sh
mise exec -- mdbook build docs
mise exec -- mdbook test docs
```

Add pre-commit hooks for:

- Whitespace and EOF checks.
- TOML and YAML syntax checks.
- Merge conflict markers.
- `typos`.
- `markdownlint-cli2`.
- `lychee`.
- `actionlint` after workflows exist.
- `mise install --locked --dry-run` when mise files change.
- `mdbook build` and `mdbook test` when docs change.

## CI

Start with a minimal GitHub Actions workflow:

- `mise`: validate locked tools.
- `pre-commit`: run hooks.
- `docs`: build and test mdBook.
- `npm`: install, build, typecheck, test, pack.
- `smoke`: install the packed tarball into a temporary project and verify
  opencode can import the compiled plugin entry.
- `all`: aggregate required status.

Pin GitHub Actions to full commit SHAs, matching the author's existing repos.

## Release Scaffold

Add release automation only after the package can pass a local tarball smoke
test.

Initial release workflow should:

- Run on `v*` tags.
- Build and test from the checked-in package lockfile.
- Pack the tarball.
- Install the tarball into a temporary project.
- Verify opencode can import the installed compiled plugin entry.
- Publish to npm with OIDC trusted publishing.

Do not add auto-tag or post-release PR automation until the manual release path
is stable.
Do not publish until explicitly deciding release version and timing.
