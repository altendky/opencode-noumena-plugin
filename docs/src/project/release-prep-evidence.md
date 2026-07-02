# Release-Prep Evidence Packet

Use this template in the first release-prep PR body or in a linked PR comment.
Keep the packet concise: include command summaries, pass/fail status, and links.
Do not paste raw logs.

Do not include tokens, API keys, refresh tokens, authorization codes, bearer
headers, raw real-service request details, or full real-service logs.

## Release-Prep PR Body Skeleton

Copy this skeleton into the first release-prep PR body, then replace every
placeholder with concise no-secrets evidence or `N/A`. Keep raw logs in CI and
local artifacts only; link summarized CI runs or Step Summaries instead.

```markdown
## Summary

- Release-prep scope: <version/readiness/docs-only summary>.
- Runtime plugin behavior changed: <No, or concise summary>.
- Publishing enabled: No.
- `private: true`: Present unless this PR has explicit publish approval.
- `engines.opencode`: Absent unless this PR records an intentional range decision.
- Real Noumena traffic: Not run unless explicitly approved below.
- Private opencode internals inspected: No.

## Release Candidate

| Field | Value |
| ----- | ----- |
| Package version | `<version>` or `N/A` until bumped |
| Release-prep PR | `<link>` or `N/A` until opened |
| Release commit | `<commit>` or `N/A` until selected |
| Proposed tag | `vX.Y.Z` or `N/A` |
| npm package name | `opencode-noumena-plugin` or approved replacement |
| `private: true` guard | `Present` unless explicit publish approval removes it in this PR |
| Publish route | `N/A` unless explicit publish approval exists |
| Publish approval reference | `N/A` |

## CI Evidence

| Evidence | Result |
| -------- | ------ |
| Default pinned matrix CI run URL | `<link>` or `N/A` |
| Default pinned matrix versions | `1.15.13`, `1.16.2`, `1.17.8`, `1.17.9` or exact approved list |
| Workflow action refs pinned to full SHAs | `Yes` / `No` |
| Documentation job summary reviewed | `Yes` / `No` |
| Documentation release-audit row present | `Yes` / `No` |
| Compatibility matrix summaries reviewed | `Yes` / `No` |
| Package file summary row reviewed | `Yes` / `No` |
| Documentation package-contents route present | `Yes` / `No` |
| Documentation compatibility decision row present | `Yes` / `No` |
| Documentation OAuth scope decision row present | `Yes` / `No` |
| Documentation release-notes readiness row present | `Yes` / `No` |
| Manual-dispatch matrix run URL | `<link>` or `N/A` |
| Manual-dispatch matrix versions | `<exact versions>` or `N/A` |

| `opencode-ai` version | CI job result | Mock smoke | Tarball install/import | Engine-field probe |
| --------------------- | ------------- | ---------- | ---------------------- | ------------------ |
| `1.15.13` | `<pass/fail/N/A>` | `<pass/fail/N/A>` | `<pass/fail/N/A>` | `<pass/fail/N/A>` |
| `1.16.2` | `<pass/fail/N/A>` | `<pass/fail/N/A>` | `<pass/fail/N/A>` | `<pass/fail/N/A>` |
| `1.17.8` | `<pass/fail/N/A>` | `<pass/fail/N/A>` | `<pass/fail/N/A>` | `<pass/fail/N/A>` |
| `1.17.9` | `<pass/fail/N/A>` | `<pass/fail/N/A>` | `<pass/fail/N/A>` | `<pass/fail/N/A>` |

## Local Evidence

| Command | Result | Notes |
| ------- | ------ | ----- |
| `mise exec -- markdownlint-cli2 "**/*.md"` | `<pass/fail/N/A>` | Documentation style only. |
| `mise exec -- npm run build` | `<pass/fail/N/A>` | |
| `mise exec -- npm run typecheck` | `<pass/fail/N/A>` | |
| `mise exec -- npm test` | `<pass/fail/N/A>` | |
| `mise exec -- npm run test:smoke` | `<pass/fail/N/A>` | Use only local mock endpoints; includes tarball install/import. |
| `mise exec -- npm run test:compat:pinned` | `<pass/fail/N/A>` | Exact pinned versions only. |
| `mise exec -- npm run test:engines` | `<pass/fail/N/A>` | Public engine-field probe only. |
| `mise exec -- npm run pack:dry-run` | `<pass/fail/N/A>` | Run after build; do not run in parallel with build. |
| `mise exec -- npm run release:audit` | `<pass/fail/N/A>` | Local-only audit for the unresolved package version/name, `private: true`, absent `engines.opencode`, narrowed `@opencode-ai/plugin` peer range, release-candidate evidence docs, pinned compatibility matrix alignment, docs-job Node setup, full-SHA workflow action pins, the CI release-candidate, release-audit, and package file-summary evidence rows, and disabled publishing. |
| `mise exec -- mdbook build docs && mise exec -- mdbook test docs` | `<pass/fail/N/A>` | Documentation only. |

## Package Contents

| Expected package content | Result |
| ------------------------ | ------ |
| `dist/` compiled JavaScript and declarations | `<present/missing/N/A>` |
| `README.md` | `<present/missing/N/A>` |
| `CHANGELOG.md` | `<present/missing/N/A>` |
| `LICENSE-MIT` | `<present/missing/N/A>` |
| `LICENSE-APACHE` | `<present/missing/N/A>` |
| `package.json` | `<present/missing/N/A>` |
| No extra top-level files | `<yes/no/N/A>` |

Pack summary review checklist:

- Confirm the `pack:dry-run` summary says
  `Package dry run verified <count> files for opencode-noumena-plugin@<version>`.
- Compare the listed files with the expected package content rows above.
- Confirm no `src/`, `test/`, `docs/`, `.github/`, `scripts/`, `node_modules`,
  or local artifact files appear.
- Record only the concise file-summary result and pass/fail status, not raw npm
  JSON output or full logs.

## Compatibility Decision

| Question | Release answer |
| -------- | -------------- |
| Decision owner/date | `<owner/date>` or `N/A` |
| Minimum supported opencode version | `<version>`, `N/A` for a tested-version set, or `Undecided` |
| Support shape | `<docs-only exact tested-version set, docs-only open-ended range, or intentional engines.opencode range>` |
| Supported or tested versions | `<exact versions>` or `N/A` |
| `engines.opencode` | `<absent or exact intentional range>` |
| Engine behavior evidence | `<summary/link>` or `N/A` |
| Evidence basis | `<CI matrix/public tarball probe summary>` or `N/A` |
| Mutable dist-tags used | `No` unless drift-only evidence is included |
| README compatibility wording updated | `Yes` / `No` |
| Release-notes compatibility wording | `<exact sentence/link>` or `N/A` |
| Exact support wording chosen | `<exact sentence/link>` or `N/A` |
| `@opencode-ai/plugin` peer dependency | `<narrowed range, intentionally broadened with rationale, or N/A>` |
| Peer dependency evidence basis | `<public plugin package-surface evidence, matrix evidence, or N/A>` |

## OAuth Scope Decision

| Question | Release answer |
| -------- | -------------- |
| Browser OAuth | Local/mock-verified only unless real allowlist verification is approved. |
| Lazy stored OAuth refresh | Local/mock-verified only unless real token-endpoint verification is approved. |
| Hosted relay/manual OAuth | Deferred unless public contracts are confirmed before publish. |
| Paste-code login | Deferred unless public contracts are confirmed before publish. |
| Real redirect allowlist verification | `Not run` unless explicitly approved. |
| Real token endpoint verification | `Not run` unless explicitly approved. |
| Real model request | `Not run`. |
| Actual browser opening assertion | Delegated to opencode unless a public mock-only assertion is added. |

## Browser Opening Evidence

| Question | Release answer |
| -------- | -------------- |
| Public surface inspected | `N/A` |
| User-visible authorization URL output | Mock smoke proves local-only user-visible authorization URL behavior against the mock OAuth issuer; no real Noumena authorization endpoint is contacted. |
| Local callback behavior | Mock smoke proves local-only OAuth callback completion against the mock OAuth issuer. |
| Mock-only opener assertion | `N/A`: not available, added, or intentionally skipped |
| Manual local mock check | `N/A`: optional and local-only |
| Real OS browser launch | `Not run`; current smoke coverage does not prove that opencode launched an OS browser. |
| Real Noumena authorization endpoint | `Not run`; do not launch or request a real Noumena authorization URL without explicit real-service approval. |
| Release-note wording | `Actual browser opening is delegated to opencode's public OAuth flow.` |

## Redirect Allowlist Evidence

| Field | Value |
| ----- | ----- |
| Approval reference | `N/A` |
| Verification date/time | `N/A` |
| Client ID class | `N/A`: production, staging, disposable, or other approved class |
| Explicit IPv4 loopback URI | `Not run`: `http://127.0.0.1:<port>/callback` |
| Explicit IPv6 loopback URI | `Not run`: `http://[::1]:<port>/callback` or `N/A` if IPv6 unavailable |
| Result summary | `Not run` |
| Release-note wording | `Browser OAuth is local/mock-verified only; real Noumena redirect allowlist behavior is unverified.` |

## Defaults Recheck Provenance

Defaults recheck provenance: Not performed in this chunk. On YYYY-MM-DD,
defaults must be rechecked against <public `ncode` or Noumena surface>
<version/ref>. No private opencode internals may be inspected and no real Noumena
traffic may be sent without explicit approval. Observed defaults should be mapped
against the source-map rows below. Differences: <none or concise documented
difference>. Pricing remains <unknown or official source>.

## Release Notes Draft

- Supported surfaces: <provider/model/API-key/OAuth/refresh summary>.
- Compatibility: <exact wording from the compatibility decision>.
- Known limitations: <hosted relay/manual login, paste-code login, real redirect allowlist, browser opening, token refresh verification, pricing, cross-process refresh races>.

## No-Secrets Review

- No tokens, API keys, refresh tokens, authorization codes, bearer headers, raw real-service request details, or full real-service logs are included in this PR body.
- Any approved real-service evidence is summarized only as pass/fail status, timestamp, client ID class, and redirect URI forms tested.
```

## Release Candidate

| Field | Value |
| ----- | ----- |
| Package version | `0.0.0` or `N/A` until bumped |
| Release-prep PR | `N/A` until opened |
| Release commit | `N/A` until selected |
| Proposed tag | `vX.Y.Z` or `N/A` |
| npm package name | `opencode-noumena-plugin` |
| `private: true` guard | `Present` until explicit publish approval and release-prep removal |
| Publish route | `N/A` until explicit publish approval; preferred route is GitHub Actions OIDC trusted publishing |
| Publish approval reference | `N/A` |

Release-candidate readiness checklist:

- Keep `Package version` at `0.0.0` or `N/A` until the release-prep PR
  intentionally bumps it and chooses the matching tag.
- Keep `npm package name` as `opencode-noumena-plugin` unless release approval
  records a scoped or renamed replacement before publish.
- Keep `Publish route` and `Publish approval reference` as `N/A` until explicit
  publish approval; no publishing workflow is enabled yet.
- Keep `private: true` present unless the same approved release-prep change
  removes it for publish.

## CI Evidence

| Evidence | Result |
| -------- | ------ |
| Default pinned matrix CI run URL | `N/A` |
| Default pinned matrix versions | `1.15.13`, `1.16.2`, `1.17.8`, `1.17.9` |
| Workflow action refs pinned to full SHAs | `N/A` |
| Documentation job summary reviewed | `N/A` |
| Documentation release-audit row present | `N/A` |
| Compatibility matrix summaries reviewed | `N/A` |
| Package file summary row reviewed | `N/A` |
| Documentation package-contents route present | `N/A` |
| Documentation compatibility decision row present | `N/A` |
| Documentation OAuth scope decision row present | `N/A` |
| Documentation release-notes readiness row present | `N/A` |
| Manual-dispatch matrix run URL | `N/A` |
| Manual-dispatch matrix versions | `N/A` |

Default pinned matrix results:

| `opencode-ai` version | CI job result | Mock smoke | Tarball install/import | Engine-field probe |
| --------------------- | ------------- | ---------- | ---------------------- | ------------------ |
| `1.15.13` | `N/A` | `N/A` | `N/A` | `N/A` |
| `1.16.2` | `N/A` | `N/A` | `N/A` | `N/A` |
| `1.17.8` | `N/A` | `N/A` | `N/A` | `N/A` |
| `1.17.9` | `N/A` | `N/A` | `N/A` | `N/A` |

CI evidence should link the GitHub Actions run for the release-prep PR and use
the workflow's GitHub Step Summaries for docs and per-version matrix results. The
docs summary should include Markdown lint, mdBook build/test status, and the
release-candidate guardrail rows for package version, package name, `private:
true`, `engines.opencode`, proposed tag, publish route, and publish approval. It
should also include evidence-packet alignment rows for package contents,
compatibility decision readiness, OAuth scope decision readiness, and release
notes readiness. Each matrix summary should include the concise package
file-summary row emitted by the dry-run pack verifier. Manual dispatch evidence
is optional and should list exact pinned released `opencode-ai` versions if it
differs from the default matrix. Fill each default matrix row from CI job
summaries before using the matrix as support evidence. Record whether CI actions
are pinned to immutable commit SHAs, not mutable major version tags, whether the
documentation Step Summary still exposes the release-candidate guardrails,
release-readiness audit row, and evidence-packet alignment rows, and whether the
matrix Step Summaries still expose the package file-summary row. Do not paste raw
logs into the evidence packet. Since `ce2e457`, the local release-readiness audit
also checks that the pinned compatibility matrix stays aligned across
`package.json` `test:compat:pinned`, CI defaults, the manual-dispatch fallback,
README wording, and this evidence packet.

As of 2026-07-02, CI evidence remains `N/A` because this snapshot was collected
locally only. No CI run, GitHub Step Summary, manual-dispatch matrix, or
publish-path evidence was collected locally.

## Local Evidence

Local-only evidence snapshot collected on 2026-07-02 from clean commit `3cf3bb5`.
Commands used dependency-satisfied local tooling through `mise exec`; no
network/authenticated commands were intentionally run, no publishing was enabled
or attempted, no private opencode internals were used, and no real Noumena
traffic, OAuth/token exchange, or model requests were sent. Mock smoke evidence
uses local mocks and the current PATH `opencode` only.

| Command | Result | Notes |
| ------- | ------ | ----- |
| `mise exec -- npm run release:audit` | `Pass` | Local-only audit preserved the unresolved package version/name, `private: true`, absent `engines.opencode`, narrowed `@opencode-ai/plugin` peer range, release-candidate evidence docs, pinned compatibility matrix alignment, docs-job Node setup, full-SHA workflow action pins, CI evidence rows, package file-summary evidence row, and disabled publishing. |
| `mise exec -- npm run build` | `Pass` | Built compiled output under `dist/`. |
| `mise exec -- npm run typecheck` | `Pass` | TypeScript typecheck passed. |
| `mise exec -- npm test` | `Pass` | Vitest suite passed: 5 files, 60 tests. |
| `mise exec -- npm run test:smoke` | `Pass` | Local mocks/current PATH `opencode` only; includes local and packed external plugin loading, tarball import, API-key/OAuth mock flows, and mock token refresh. |
| `mise exec -- npm run test:engines` | `Pass` | Public engine-field probe only; observed current PATH `opencode` loading the compatible fixture and not loading the incompatible fixture. |
| `mise exec -- npm run pack:dry-run` | `Pass` | Verified the intended package file set after build; summary recorded below without raw npm JSON/logs. |
| `mise exec -- markdownlint-cli2 "**/*.md"` | `Pass` | Documentation style passed for 15 Markdown files. |
| `mise exec -- mdbook build docs` | `Pass` | Documentation build passed locally. |
| `mise exec -- mdbook test docs` | `Pass` | Documentation tests passed locally. |
| `mise exec -- npm run test:compat:pinned` | `Deferred / not run` | Intentionally skipped because it may install or download pinned `opencode-ai` packages. |

Use isolated temporary roots for smoke and compatibility runs, for example under
`${TMPDIR:-/tmp}/agents/`. Summarize the result and artifact policy only. The
mock smoke suite bounds local opencode HTTP route calls; if compatibility smoke
fails, record the phase-specific timeout summary and preserve failed-version
artifacts for diagnosis without pasting raw logs.

## Package Contents

| Expected package content | Result |
| ------------------------ | ------ |
| `dist/` compiled JavaScript and declarations | `Present`: 12 compiled JavaScript/declaration files. |
| `README.md` | `Present` |
| `CHANGELOG.md` | `Present` |
| `LICENSE-MIT` | `Present` |
| `LICENSE-APACHE` | `Present` |
| `package.json` | `Present` |
| No extra top-level files | `Yes`: package summary lists only README, changelog, licenses, package metadata, and `dist/` files. |

2026-07-02 local `pack:dry-run` summary: package
`opencode-noumena-plugin@0.0.0` verified 17 files. The package includes
`README.md`, `CHANGELOG.md`, `LICENSE-MIT`, `LICENSE-APACHE`, `package.json`,
and compiled `dist/` JavaScript/declaration files for config, headers, index,
OAuth, plugin, and provider modules. The concise summary did not include `src/`,
`test/`, `docs/`, `.github/`, `scripts/`, `node_modules`, or local artifact
files.

Record the CI `Package file summary` row or local `npm pack --dry-run`
package-file summary, not the full npm output. Tarball install/import evidence
should come from the mock smoke suite or CI step and should confirm the installed
package resolves and imports `dist/index.js` from the tarball.

Pack summary review checklist:

- Confirm the `pack:dry-run` summary says
  `Package dry run verified <count> files for opencode-noumena-plugin@<version>`.
- Compare the listed files with the expected package content rows above.
- Confirm no `src/`, `test/`, `docs/`, `.github/`, `scripts/`, `node_modules`,
  or local artifact files appear.
- Record only the concise file-summary result and pass/fail status, not raw npm
  JSON output or full logs.

## Compatibility Decision

| Question | Release answer |
| -------- | -------------- |
| Decision owner/date | `N/A` |
| Minimum supported opencode version | `N/A` for the current tested-version-set draft; `Undecided` if an open-ended range is chosen |
| Support shape | Draft: docs-only exact tested-version set; final approval still required |
| Supported or tested versions | Draft candidate: `opencode-ai` `1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9`; not a minimum supported version |
| `engines.opencode` | `Absent`; add only if a later explicit release-prep decision chooses an intentional range |
| Engine behavior evidence | `N/A` |
| Evidence basis | `N/A` |
| Mutable dist-tags used | `No`; if yes, drift-only evidence |
| README compatibility wording updated | Draft wording aligned to the exact tested-version set; final support declaration pending release-prep CI evidence and approval |
| Release-notes compatibility wording | Draft: `This release is tested with opencode-ai 1.15.13, 1.16.2, 1.17.8, and 1.17.9. Compatibility is documented for those versions and is not enforced by package metadata; engines.opencode is absent unless a later explicit release-prep decision adds an intentional range.` |
| Exact support wording chosen | Pending release-prep CI evidence and approval; no final support wording chosen yet |
| `@opencode-ai/plugin` peer dependency | Narrowed in package metadata to `>=1.15.13 <2.0.0` |
| Peer dependency evidence basis | Public `@opencode-ai/plugin` tarball types: `1.0.0` lacks exported `AuthHook` and `Config`; `1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9` expose the public auth/config surface used here |

Do not declare a support range from a single passing version. The current
first-release support-policy draft is a docs-only exact tested-version set for
`opencode-ai` `1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9`. This keeps
`engines.opencode` absent and states that compatibility is documented for those
versions rather than enforced by package metadata. Treat this as draft wording
until release-prep CI evidence and approval exist.

Choose exactly one first-release support shape before publish approval:

- Docs-only tested-version set: list exact released `opencode-ai` versions that
  passed the release-prep CI matrix and keep `engines.opencode` absent.
- Docs-only open-ended range: declare a minimum released `opencode-ai` version
  only after CI evidence brackets the chosen floor and current release; keep
  mutable dist-tags as drift checks only.
- `engines.opencode` range: add the package field only if the selected released
  CLIs consistently handle compatible and incompatible public tarball plugins in
  the intended advisory or enforced way.

If none of these support shapes is chosen, the release remains blocked even when
the mock smoke suite and CI matrix are green.

Treat the `@opencode-ai/plugin` peer dependency as a separate package contract
from the `opencode-ai` CLI compatibility matrix. The package metadata currently
declares `>=1.15.13 <2.0.0` because public `@opencode-ai/plugin@1.0.0` tarball
types do not export `AuthHook` or `Config`, while public `1.15.13`, `1.16.2`,
`1.17.8`, and `1.17.9` tarball types expose the public auth/config surface used
here. Do not broaden the peer range before first publish unless release prep
records public package-surface evidence for the broader range. Do not use private
opencode internals as peer-range evidence.

Support wording must match the selected shape in README, changelog/release notes,
and the release-prep PR. Start from one of these drafts, then fill in the exact
versions and evidence links:

- Tested-version set, current draft: `This release is tested with opencode-ai 1.15.13, 1.16.2, 1.17.8, and 1.17.9. Compatibility is documented for those versions and is not enforced by package metadata; engines.opencode is absent unless a later explicit release-prep decision adds an intentional range.`
- Docs-only open-ended range: `This release supports opencode-ai >=<minimum> based on the pinned release-prep matrix. Compatibility is documented and is not enforced by package metadata; engines.opencode is absent.`
- `engines.opencode` range: `This release declares engines.opencode "<range>" after public tarball plugin probes showed the selected released CLIs handle compatible and incompatible ranges as intended.`

## OAuth Scope Decision

| Question | Release answer |
| -------- | -------------- |
| Browser OAuth | Local/mock-verified only unless real allowlist verification is approved. |
| Lazy stored OAuth refresh | Local/mock-verified only unless real token-endpoint verification is approved. |
| Hosted relay/manual OAuth | Deferred unless public contracts are confirmed before publish. |
| Paste-code login | Deferred unless public contracts are confirmed before publish. |
| Real redirect allowlist verification | `Not run` unless explicitly approved. |
| Real token endpoint verification | `Not run` unless explicitly approved. |
| Real model request | `Not run`. |
| Actual browser opening assertion | Delegated to opencode unless a public mock-only assertion is added. |

If any approved real Noumena verification is performed, record only pass/fail
status, timestamp, client ID class, and, for redirect checks, the redirect URI
forms tested.

## Browser Opening Evidence

Use this section to avoid treating mock OAuth completion as proof that opencode
opened the user's browser. The current smoke suite verifies the authorization URL
and callback behavior, not the opener implementation.

| Question | Release answer |
| -------- | -------------- |
| Public surface inspected | `N/A` |
| User-visible authorization URL output | Mock smoke proves local-only user-visible authorization URL behavior against the mock OAuth issuer; no real Noumena authorization endpoint is contacted. |
| Local callback behavior | Mock smoke proves local-only OAuth callback completion against the mock OAuth issuer. |
| Mock-only opener assertion | `N/A`: not available, added, or intentionally skipped |
| Manual local mock check | `N/A`: optional and local-only |
| Real OS browser launch | `Not run`; current smoke coverage does not prove that opencode launched an OS browser. |
| Real Noumena authorization endpoint | `Not run`; do not launch or request a real Noumena authorization URL without explicit real-service approval. |
| Release-note wording | `Actual browser opening is delegated to opencode's public OAuth flow.` |

Acceptable evidence is limited to public and non-invasive surfaces:

- A documented opencode CLI, config, or environment contract for redirecting or
  observing browser-opening behavior without private internals.
- A local-only manual check against the mock OAuth issuer, using a disposable
  browser profile if a real browser is opened.
- User-visible CLI output showing the local mock authorization URL, which is
  already covered by the mock smoke suite.

Do not inspect private opencode internals to find the opener implementation. Do
not launch a real Noumena authorization URL or contact the real Noumena
authorization endpoint without explicit real-service approval. Current local mock
smoke evidence proves the user-visible authorization URL and callback behavior;
it does not prove real OS browser launch. If no public opener assertion is added
before publish, keep the release-note limitation above.

## Redirect Allowlist Evidence

Real Noumena redirect allowlist verification is separate from mock smoke
coverage. This section should stay `Not run` unless a real-service check is
explicitly approved before publish.

| Field | Value |
| ----- | ----- |
| Approval reference | `N/A` |
| Verification date/time | `N/A` |
| Client ID class | `N/A`: production, staging, disposable, or other approved class |
| Explicit IPv4 loopback URI | `Not run`: `http://127.0.0.1:<port>/callback` |
| Explicit IPv6 loopback URI | `Not run`: `http://[::1]:<port>/callback` or `N/A` if IPv6 unavailable |
| Result summary | `Not run` |
| Release-note wording | `Browser OAuth is local/mock-verified only; real Noumena redirect allowlist behavior is unverified.` |

Record only pass/fail status, timestamp, client ID class, and redirect URI forms
tested. Do not record tokens, authorization codes, refresh tokens, API keys,
request headers, raw real-service responses, or full logs.

## Defaults Recheck

No public defaults recheck was performed for this chunk. The source map below is
docs-only preparation for a future public/defaults recheck; it records the
implemented defaults, the current local/mock documentation basis, and the
remaining public provenance gap. This chunk did not run `ncode`, authenticated
commands, Noumena traffic, real OAuth/token/model requests, or private opencode
internals.

| Default | Implemented value | Current local/mock source-map basis | Status |
| ------- | ----------------- | ------------------------------- | ------ |
| Public surface inspected | `N/A` | Not performed in this chunk. | `Needs public source` |
| Surface version/date | `N/A` | Not performed in this chunk. | `Needs public source` |
| Real Noumena traffic sent | `No` | This chunk is docs-only; approved real-service checks belong in dedicated approval sections, not defaults provenance. | `Confirmed from existing local/mock docs` |
| Private opencode internals inspected | `No` | This chunk uses repository docs and local/mock evidence only. | `Confirmed from existing local/mock docs` |
| `ncode` run | `No` | This chunk intentionally did not run `ncode`. | `Confirmed from existing local/mock docs` |
| Authenticated commands run | `No` | This chunk intentionally did not run authenticated commands. | `Confirmed from existing local/mock docs` |
| Real OAuth/token/model requests sent | `No` | This chunk intentionally did not send real OAuth, token, refresh, or model requests. | `Confirmed from existing local/mock docs` |
| Provider ID | `noumena` | Documented in architecture/configuration/release-note draft and covered by local/mock smoke evidence. | `Confirmed from existing local/mock docs` |
| Provider name | `Noumena` | Documented in architecture defaults. | `Confirmed from existing local/mock docs` |
| Provider env var | `NOUMENA_API_KEY` | Documented in architecture, authentication, configuration, README, and local/mock env-only smoke evidence. | `Confirmed from existing local/mock docs` |
| Provider npm adapter | `@ai-sdk/openai-compatible` | Documented in architecture defaults. | `Confirmed from existing local/mock docs` |
| Default inference base URL / `api` / `options.baseURL` | `https://api.noumena.com/v1` | Documented in architecture defaults and covered by local/mock provider tests. | `Confirmed from existing local/mock docs` |
| Base URL override env var | `NOUMENA_BASE_URL` | Documented in authentication and README and covered by local/mock provider tests. | `Confirmed from existing local/mock docs` |
| User-facing model ID | `kimi-2.7-coder` | Documented in architecture, configuration, README, and release-note draft. | `Confirmed from existing local/mock docs` |
| Model API ID | `/data/models/hf/moonshotai__Kimi-K2.7-Code` | Documented in architecture, README, and release-note draft. | `Needs public source` |
| Model display name | `Kimi 2.7 Coder` | Documented in architecture and README. | `Needs public source` |
| Model context limit | `200000` | Documented in architecture, configuration, and README. | `Needs public source` |
| Model output limit | `256000` | Documented in architecture, configuration, and README. | `Needs public source` |
| Pricing | Omitted / unknown | Open question and release notes keep pricing unknown until an official public Noumena pricing source exists. | `Unverified` |
| OAuth authorization URL | `https://code.noumena.com/oauth/authorize` | Documented in authentication defaults for future public confirmation. | `Needs public source` |
| OAuth token URL | `https://code.noumena.com/oauth/token` | Documented in authentication defaults for future public confirmation. | `Needs public source` |
| OAuth client ID | `noumena-code` | Documented in authentication defaults and covered by local/mock OAuth tests. | `Needs public source` |
| OAuth beta header | `oauth-2025-04-20` | Documented in authentication defaults and covered by local/mock OAuth/header tests. | `Needs public source` |
| OAuth scopes | `org:create_api_key`, `user:profile`, `user:inference`, `user:sessions:ncode`, `user:mcp_servers`, `user:file_upload` | Documented in authentication defaults and covered by local/mock OAuth tests. | `Needs public source` |
| OAuth override env vars | `NOUMENA_ISSUER_BASE_URL`, `NOUMENA_OAUTH_WEB_BASE_URL`, `NOUMENA_OAUTH_CLIENT_ID` | Documented in authentication and README for tests, staging, and local smoke checks. | `Confirmed from existing local/mock docs` |
| PKCE method | `S256` | Covered by local/mock OAuth behavior and release-note auth surface. | `Confirmed from existing local/mock docs` |
| Loopback callback path | `/callback` | Covered by local/mock OAuth callback behavior and redirect allowlist evidence rows. | `Confirmed from existing local/mock docs` |
| Loopback address behavior | Prefer `127.0.0.1`, fallback to `::1` | Covered by local/mock OAuth behavior and redirect allowlist evidence rows. | `Confirmed from existing local/mock docs` |
| Redirect URI forms | `http://127.0.0.1:<port>/callback`, `http://[::1]:<port>/callback` | Covered by redirect allowlist evidence rows; real allowlist acceptance is not verified. | `Unverified` |
| API-key request header behavior | Sends `x-api-key` | Documented in architecture, authentication, README, and covered by local/mock header/model tests. | `Confirmed from existing local/mock docs` |
| OAuth request header behavior | Sends bearer auth plus `anthropic-beta` | Documented in architecture, README, and covered by local/mock header/OAuth tests. | `Confirmed from existing local/mock docs` |

Use public `ncode` behavior or public Noumena documentation for this recheck.
Do not inspect private opencode internals.

Defaults recheck reviewer checklist:

- Each confirmed default names a public source plus a version, date, tag, release,
  or documentation URL.
- `ncode` observations are limited to unauthenticated user-visible output or
  local-only mock endpoints under temporary config and auth roots.
- Any `ncode` command that would authenticate, open a real Noumena authorization
  URL, exchange a token, refresh a token, or call a model is out of scope unless
  every Noumena endpoint is replaced by a local mock.
- Fields that cannot be confirmed from public sources stay `N/A` or
  `Unverified`; do not infer them from private source code, raw network traces,
  or successful mock behavior.
- Pricing stays `Unknown pricing` unless an official public Noumena pricing
  source is linked.
- Evidence records command class and summarized result only, not raw logs,
  tokens, authorization codes, request headers, local paths, or secrets.

Use this section to record where each default came from, not to prove live
service acceptance. Acceptable provenance is limited to public and low-risk
surfaces:

- User-visible `ncode` CLI behavior, help text, release notes, or documentation
  captured without authenticating or sending Noumena requests.
- Public Noumena documentation or release notes.
- Local-only `ncode` observations pointed at mock endpoints, if they do not
  require credentials and can be summarized without secrets.

Do not use private opencode internals, unpublished source paths, raw network
traces, real OAuth redirects, real token exchanges, or real model requests as
defaults provenance. Approved real-service checks, if any, belong in the
dedicated approval sections instead of the defaults recheck. If the only
available public surface requires authentication or Noumena traffic, leave the
affected row `N/A` and keep the release blocked or document that specific field
as unverified.

Defaults-recheck PR wording skeleton:

```markdown
Defaults recheck provenance: On YYYY-MM-DD, defaults were rechecked against <public surface> <version/ref>. No private opencode internals were inspected and no real Noumena traffic was sent. Observed defaults were compared against the source-map table. Differences: <none or concise documented difference>. Pricing remains <unknown or official source>.
```

When recording `ncode`, include version/build/date and command class, not tokens,
raw auth output, raw request details, or local machine-specific paths. When
recording documentation, link only public pages or public release artifacts.

## Release Notes Draft

Use this draft as the starting point for first-release notes:

```markdown
## opencode-noumena-plugin X.Y.Z

Initial external opencode plugin release for Noumena provider support.

Supported surfaces:

- Registers the `noumena` provider and `noumena/kimi-2.7-coder` model.
- Supports stored Noumena API-key login with `x-api-key` request headers.
- Supports env-only `NOUMENA_API_KEY` authentication without stored credentials.
- Supports browser OAuth with PKCE and explicit loopback IP callbacks.
- Supports lazy stored OAuth token refresh before model requests.

Compatibility:

- Tested with `opencode-ai` `1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9` under the current docs-only tested-version-set draft.
- Compatibility is documented for those versions and is not enforced by package metadata.
- `engines.opencode`: absent unless a later explicit release-prep decision adds an intentional range.
- Final support wording remains pending release-prep CI evidence and approval.
- `@opencode-ai/plugin` peer dependency: `>=1.15.13 <2.0.0` based on public package type-surface evidence; this is not a supported opencode CLI range.

Known limitations:

- Hosted relay/manual OAuth and paste-code login are deferred.
- Browser OAuth is local/mock-verified only unless real Noumena redirect
  allowlist verification is approved and completed.
- OAuth token refresh is local/mock-verified only unless real Noumena token
  endpoint verification is approved and completed.
- Actual browser opening is delegated to opencode's public OAuth flow.
- Cross-process OAuth refresh races are documented but not locked.
- Kimi pricing is omitted until Noumena provides official pricing.
- Core-only opencode provider behavior is not implemented through private APIs.
```
