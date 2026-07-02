# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project intends to follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html)
once releases begin.

## [Unreleased]

### Added

- Initial project documentation.
- External-plugin extraction plan for Noumena provider support from
  `anomalyco/opencode#33021`.
- TypeScript npm package scaffold with compiled ESM output under `dist/`.
- Initial package scripts for build, typecheck, tests, and dry-run packing.
- Initial Noumena provider, OAuth, and request-header helper modules with Vitest
  coverage.
- Repository tooling configs for `mise`, pre-commit, markdownlint, and lychee.
- Noumena provider registration for `kimi-2.7-coder` with `ncode`-aligned model
  defaults and unknown pricing.
- Stored Noumena API-key auth that sends `x-api-key` instead of bearer auth.
- Env-only `NOUMENA_API_KEY` fetch override coverage for model requests without
  stored auth.
- Browser OAuth method with PKCE, explicit loopback IP callbacks, state
  validation, token exchange, and local mock issuer smoke coverage.
- Stored OAuth auth-loader support with lazy refresh, refresh-token preservation,
  persistence through the public SDK client, and in-process refresh coalescing.
- Mock-only OAuth token-refresh smoke coverage for refresh-token grant shape,
  refreshed bearer model traffic, and refreshed public OAuth `auth.set` fields.
- Local-only opencode smoke coverage for local plugin loading, packed tarball
  loading, installed tarball import, auth method discovery, mock model headers,
  and mocked OAuth callback flows.
- GitHub Actions CI for build, typecheck, unit tests, mock smoke tests, dry-run
  packing, and tarball install/import coverage.
- Mock-only compatibility smoke runner and manual CI version-matrix input for
  probing additional `opencode-ai` CLI versions before declaring support.
- Local full-batch mock-only compatibility evidence for pinned `opencode-ai`
  releases `1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9`.
- Public local `engines.opencode` fixture probe for opencode tarball plugin
  loading behavior.
- Release-readiness documentation for pre-publish gates, candidate compatibility
  support policy, CI evidence expectations, and local-only token-refresh smoke
  coverage.
- First-release evidence-packet checklist and tag-triggered publish workflow
  draft, without enabling publishing.
- Dry-run package-contents smoke for the intended npm file set.
- OAuth release-scope decision checklist for hosted relay/manual login,
  paste-code login, real redirect allowlist verification, and actual browser
  opening evidence.
- Named local compatibility script for the proposed pinned pre-publish
  `opencode-ai` matrix.
- First-release OAuth scope decision record deferring hosted relay/manual OAuth
  and paste-code login unless public contracts are confirmed before publish.
- Release-prep evidence packet template with no-secrets evidence fields and a
  first-release notes draft.
- CI documentation build/test coverage using the pinned mise mdBook tooling.
- Compatibility support-shape options and release-prep evidence fields for
  choosing between a tested-version set, docs-only range, or intentional
  `engines.opencode` range before publish approval.
- Release-prep evidence fields for actual browser-opening status and approval-only
  real Noumena redirect allowlist verification.
- Explicit release-prep evidence row for tarball install/import smoke results.
- Release-prep evidence rows for per-version CI matrix results, defaults recheck
  provenance, browser authorization URL output, and exact support-policy wording.
- No-secrets GitHub Step Summary evidence rows for docs and per-version CI
  release-prep results.
- Temporary `private: true` package guard to prevent accidental npm publish before
  explicit release approval.
- Release-prep evidence field for confirming CI workflow actions are pinned to
  immutable commit SHAs.
- CI Markdown lint release-prep evidence using the existing pinned mise tooling.
- Draft first-release compatibility support wording for a docs-only exact
  tested-version set with `engines.opencode` absent until an explicit range
  decision is made.
- Defaults-recheck provenance wording that limits first-release evidence to
  public `ncode` or Noumena surfaces, local-only mock observations, and
  no-secrets PR summaries.
- Copyable release-prep PR body skeleton using only CI links, local/mock evidence,
  public defaults provenance, explicit real-service approval fields, and
  no-secrets review checks.
- Local release-readiness audit for preserving `private: true`, keeping
  `engines.opencode` absent, requiring evidence-skeleton docs, and detecting
  publish-enabling workflow signals before explicit publish approval.
- Local release-readiness audit checks for full-SHA workflow action pins and the
  CI release-audit Step Summary evidence row.
- Local release-readiness audit parser coverage for workflow action pins, real
  publish signals with trailing comments, comment-only publish-signal false
  positives, and YAML block-scalar false positives.
- Local release-readiness audit fixture coverage for publish-like workflow
  filenames and local action references.
- Release-prep pack-summary review checklist for comparing generated
  `npm pack --dry-run` file summaries without raw npm logs.
- CI release-prep Step Summary package file-summary row populated from the
  local dry-run pack verifier without raw npm JSON.
- Contributor release-readiness guidance for local-only/mock-only checks,
  no-secrets evidence summaries, `private: true`, absent `engines.opencode`, and
  no-publish workflow guardrails.
- Release-prep evidence fields for the `@opencode-ai/plugin` peer dependency
  range rationale before first publish.
- Defaults-recheck reviewer checklist for public-surface-only provenance, local
  mock observations, unverified-field handling, separated real-service evidence,
  and no-secrets summaries.
- Release-candidate evidence guidance for package version, final npm package
  name, publish route, publish approval, and tag selection before first publish.
- Release-readiness documentation for the pinned compatibility matrix drift guard
  covering the package script, CI defaults/manual fallback, README, and evidence
  packet.
- CI documentation Step Summary rows and release-audit guards for evidence-packet
  alignment covering package contents, compatibility decision readiness, OAuth
  scope decision readiness, and release notes readiness.

### Changed

- Aligned README and release-notes draft compatibility wording around the exact
  docs-only tested-version set for `opencode-ai` `1.15.13`, `1.16.2`, `1.17.8`,
  and `1.17.9`, while keeping final support approval pending.
- Updated the README from planned wording to current usage, compatibility status,
  auth modes, smoke coverage, and known release-readiness gaps.
- Made compatibility smoke failures identify the tested `opencode-ai` version and
  made the per-version smoke timeout configurable.
- Made compatibility smoke include the public `engines.opencode` fixture probe.
- Made compatibility smoke build once per invocation and remove successful
  per-version artifacts while preserving failed-version artifacts for debugging.
- Updated CI defaults so PR, push, and manual runs use the proposed pinned
  pre-publish `opencode-ai` matrix.
- Included `CHANGELOG.md` in the eventual npm package file list.
- Updated release-readiness docs now that token-refresh smoke coverage is
  implemented instead of only planned.
- Made `pack:dry-run` assert the expected package contents before publish.
- Clarified the README redirect allowlist gate to allow either explicitly
  approved verification or release notes that document browser OAuth as
  local/mock-verified with real redirect allowlist behavior unverified.
- Updated compatibility decision evidence wording to cover all current pinned
  released CLI engine-field probes.
- Pinned GitHub Actions workflow action references to full commit SHAs while
  retaining source-tag comments for reviewability.
- Bounded local HTTP route calls in the mock smoke suite so compatibility smoke
  stalls report phase-specific timeout diagnostics.
- Refreshed local full-batch mock-only compatibility evidence for the proposed
  pinned `opencode-ai` matrix.
- Made the release-readiness workflow action-pin audit recognize both `uses:` and
  inline `- uses:` step syntax.
- Extended the release-readiness audit to guard the CI package file-summary
  evidence row.
- Made the documentation CI job install the pinned mise Node tool before running
  npm-based release-readiness checks.
- Preserved workflow source line numbers in action-pin audit diagnostics when
  source-tag comments are present.
- Made the release-readiness forbidden-signal audit strip YAML comments before
  matching, avoiding comment-only publish-signal false positives.
- Narrowed the release-readiness tag-trigger audit to `on.push.tags` while
  keeping fixture coverage for multiline publish commands in workflow `run`
  blocks.
- Extended the release-readiness audit to require contributor-facing
  release-prep guardrails before first publish approval.
- Triaged open release-prep questions by release-blocking, approval-only,
  deferred/non-blocking, and resolved status.
- Narrowed the `@opencode-ai/plugin` peer dependency to `>=1.15.13 <2.0.0`
  based on public package type evidence and added a release-audit guard for it.
- Tightened contributor and release guidance so defaults rechecks cannot rely on
  authenticated `ncode` commands, real Noumena traffic, private opencode
  internals, or raw logs.
