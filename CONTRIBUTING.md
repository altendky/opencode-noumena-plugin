# Contributing

This repository contains the scaffold for the `opencode-noumena-plugin` npm
package.

Before runtime implementation work, read the project docs under
`docs/src/project/`, especially the architecture, open questions, and
implementation plan.

## Local Checks

Install tools and package dependencies:

```sh
mise install --locked
npm install
```

Package checks:

```sh
npm run build
npm run typecheck
npm test
npm run pack:dry-run
```

Documentation checks:

```sh
mise exec -- markdownlint-cli2 "**/*.md"
mise exec -- mdbook build docs
mise exec -- mdbook test docs
```

Repository hook checks:

```sh
mise exec -- pre-commit run --all-files
```

Use Node.js 24 through `mise` for the intended local environment.

## Licensing

The license is `MIT OR Apache-2.0`.
Contributions are accepted under that dual-license model.
