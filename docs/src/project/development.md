# Development

This repository currently contains documentation only.
The package scaffold is planned separately in
[the scaffold plan](plans/scaffold.md).

## Tooling Direction

Use `mise` for reproducible local tools.

The expected tool baseline is:

- Node.js 24.
- Python and `pre-commit` for repository hooks.
- `mdbook` for documentation.
- `lychee` and `markdownlint-cli2` for Markdown checks.
- TypeScript and Vitest after the npm package scaffold is added.

## Local Documentation Checks

After the scaffold adds `mise.toml`, expected documentation commands are:

```sh
mise install --locked
mise exec -- mdbook build docs
mise exec -- mdbook test docs
```

Until then, review Markdown manually.

## Package Checks

After the TypeScript scaffold is added, expected local package checks are:

```sh
npm install
npm run build
npm run typecheck
npm test
npm pack --dry-run
```

The first implementation should keep unit tests focused on pure helpers and
plugin hook outputs.
opencode smoke tests should prove local-path loading, packed-tarball loading, and
header behavior against mocked endpoints before publish.

## Manual opencode Smoke Checks

Once the plugin exists, test it from a local opencode config with a file or
directory plugin entry.

Suggested checks:

```sh
opencode auth login --provider noumena
NOUMENA_API_KEY=test opencode models
NOUMENA_BASE_URL=https://api.noumena.test opencode models
```

The exact `opencode models` behavior depends on the currently installed opencode
version and whether the provider list shows configured plugin providers.

## Reference Repositories

Repository conventions should follow the author's existing projects where they
fit a small TypeScript package:

- `onshape-mcp` for README, docs, npm metadata, release style, and mdBook layout.
- `onshape-export` for concise project docs and stronger CI/security notes.
- `onshape-mcp/npm/opencode-auth` for the closest existing opencode plugin
  package shape.
