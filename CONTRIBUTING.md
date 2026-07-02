# Contributing

This repository contains the `opencode-noumena-plugin` npm package.

Before runtime or release-readiness work, read the project docs under
`docs/src/project/`, especially the architecture, open questions,
implementation plan, and release-prep evidence packet.

## Local Checks

Install tools and package dependencies:

```sh
mise install --locked
npm install
```

Package checks:

```sh
mise exec -- npm run build
mise exec -- npm run typecheck
mise exec -- npm test
mise exec -- npm run pack:dry-run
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

## Release-Readiness Checks

Release-readiness checks are local-only, mock-only, and non-publishing. Do not
publish from contributor checks, do not send real Noumena traffic, and do not
print or paste tokens, API keys, refresh tokens, authorization codes, bearer
headers, raw real-service request details, or full real-service logs.

Keep `package.json` `private: true` present and keep `engines.opencode` absent
unless an approved release-prep change intentionally changes those fields.
Keep the `@opencode-ai/plugin` peer range at `>=1.15.13 <2.0.0` unless an
approved release-prep change records different public plugin-surface evidence. Do
not let the pinned compatibility matrix drift across `test:compat:pinned`, CI
defaults, the manual-dispatch fallback, README wording, or the evidence packet.
Do not add a publishing workflow, tag-triggered publish step, `NPM_TOKEN`,
`NODE_AUTH_TOKEN`, or `id-token: write` permission without explicit publish
approval.

Before publish approval, leave release-candidate evidence unresolved: keep
`package.json` at version `0.0.0`, keep the npm package name
`opencode-noumena-plugin` unless approval chooses a replacement, leave the publish
route and approval reference as `N/A`, and do not select a `v*` tag.

Use these checks for release-prep evidence before opening or updating a
release-prep PR:

```sh
mise exec -- npm run release:audit
mise exec -- npm run test:smoke
mise exec -- npm run test:compat:pinned
mise exec -- npm run test:engines
mise exec -- npm run pack:dry-run
```

The release audit is a guardrail, not publish approval. The smoke and
compatibility suites must use temporary opencode config/auth roots and local mock
OAuth/model endpoints only. Summarize pass/fail status and concise package-file
summaries in the release-prep evidence packet; keep raw logs and npm JSON out of
PR bodies and release notes.

Defaults rechecks must use only public `ncode` or Noumena surfaces and local-only
mock observations. Do not run authenticated `ncode` commands, contact Noumena, or
inspect private opencode internals for release-prep provenance.

## Licensing

The license is `MIT OR Apache-2.0`.
Contributions are accepted under that dual-license model.
