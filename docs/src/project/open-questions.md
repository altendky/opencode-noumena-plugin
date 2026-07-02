# Open Questions

This page tracks questions that still matter for release prep. Items marked
resolved or deferred are not approval to publish; they identify what should be
summarized in the first release-prep packet and release notes.

## Release-Blocking Before First Publish

| Question | Current status | Evidence path |
| -------- | -------------- | ------------- |
| Do implemented defaults still match public `ncode` or Noumena behavior? | Open. Recheck public surfaces only; do not inspect private opencode internals or send real Noumena traffic for this provenance check. | [Defaults recheck provenance](release.md#defaults-recheck-provenance) and [evidence packet defaults](release-prep-evidence.md#defaults-recheck). |
| What compatibility support shape and exact `opencode-ai` versions should the first release claim? | Open. Current draft is a docs-only exact tested-version set for pinned released versions that pass release-prep CI. | [Compatibility decision](decisions.md#require-pinned-compatibility-evidence) and [evidence packet compatibility](release-prep-evidence.md#compatibility-decision). |
| Should `engines.opencode` be added? | Open. Keep it absent until the release-prep decision intentionally chooses a range and advisory/enforced semantics. | [Release gates](release.md#pre-publish-gates) and [compatibility wording drafts](release-prep-evidence.md#compatibility-decision). |
| What are the official Kimi pricing fields, if any? | Open. Keep pricing unknown or omitted unless an official public source is found. | [Defaults recheck](release-prep-evidence.md#defaults-recheck) and [release notes draft](release-prep-evidence.md#release-notes-draft). |
| Should the npm package stay unscoped or move under a future scope? | Open. Package metadata is currently unscoped; release approval should confirm the final package name before publish. | [Release candidate evidence](release-prep-evidence.md#release-candidate). |
| Are the package version, tag, and publish route approved? | Open. `package.json` remains `0.0.0`, no tag is selected, no publishing workflow is enabled, and `private: true` remains present until explicit release and publish approval. | [Release candidate evidence](release-prep-evidence.md#release-candidate) and [release flow](release.md#release-flow). |

## Approval-Only Real-Service Questions

| Question | Current status | Evidence path |
| -------- | -------------- | ------------- |
| Does Noumena accept explicit loopback IP redirect URIs such as `http://127.0.0.1:<port>/callback` and `http://[::1]:<port>/callback`? | Not run. Requires explicit real-service approval. If not completed, first-release notes must say browser OAuth is local/mock-verified only and real redirect allowlist behavior is unverified. | [Redirect allowlist evidence](release-prep-evidence.md#redirect-allowlist-evidence). |
| Has the real Noumena token endpoint been verified for stored OAuth refresh? | Not run. Requires explicit real-service approval. Current coverage is local/mock-only. | [OAuth release-scope decision prep](release.md#oauth-release-scope-decision-prep). |
| Has actual browser opening been verified outside mock OAuth completion? | Partially resolved for local/mock evidence only. Mock smoke proves user-visible authorization URL and callback behavior against a local mock issuer, but does not prove real OS browser launch and does not contact the real Noumena authorization endpoint. Keep opener behavior documented as delegated to opencode unless a public mock-only opener assertion is added. Do not inspect private internals. | [Browser opening evidence](release-prep-evidence.md#browser-opening-evidence). |

## Deferred Or Non-Blocking For The First Release

| Question | Current status | Evidence path |
| -------- | -------------- | ------------- |
| Is the hosted relay/manual OAuth API usable from an external opencode plugin? | Deferred unless public contracts are confirmed before publish. Do not infer private relay behavior. | [First-release OAuth scope](decisions.md#first-release-oauth-scope). |
| Can paste-code login ship through a public opencode auth UI contract? | Deferred unless a public contract is confirmed before publish. | [First-release OAuth scope](decisions.md#first-release-oauth-scope). |
| Is there a public way to register core `Integration` v2 methods from an external plugin? | Deferred. Current plugin scope excludes private core integration APIs. | [Keep core-only behavior out of the plugin](decisions.md#keep-core-only-behavior-out-of-the-plugin). |
| Will native runtime support remain core-only, or should opencode expose a provider capability hook? | Deferred. Current first release documents this as a core-only limitation. | [Keep core-only behavior out of the plugin](decisions.md#keep-core-only-behavior-out-of-the-plugin). |

## Resolved For Current Plugin Scope

| Question | Current status | Evidence path |
| -------- | -------------- | ------------- |
| Can a plugin inject a provider fetch override for env-only `NOUMENA_API_KEY` auth? | Resolved for the current public plugin surface through the `config` hook. The key is captured in a fetch closure and is not logged or written to provider options. | [Phase 6 implementation notes](plans/implementation.md#phase-6-env-only-api-key-fetch-override). |
| Does every supported opencode version allow a config hook to add a new provider before provider loading? | Resolved only for probed versions, not as a declared support range. Release-prep CI must still choose the supported/tested set. | [Compatibility decision](decisions.md#require-pinned-compatibility-evidence). |
| Which opencode provider base URL shape produces final requests to `https://api.noumena.com/v1/...`? | Resolved for the implemented default and local mock smoke coverage. Defaults provenance still needs the public-surface recheck above. | [Provider defaults](plans/implementation.md#phase-1-provider-defaults). |
| Can smoke checks prove behavior comes from the external plugin rather than built-in Noumena support? | Partially resolved. Smoke instrumentation proves external plugin hooks are invoked, but the documented opencode core Noumena fetch override ordering limitation remains. | [Architecture auth loader notes](architecture.md#auth-loader). |
| What `main` and `exports` shape is required for compiled server plugin entries? | Resolved for current package shape with local path, packed tarball, and installed tarball import smoke coverage. | [Publish compiled JavaScript](decisions.md#publish-compiled-javascript). |
| Is the broad `@opencode-ai/plugin >=1.0.0` peer dependency intentional? | Resolved for current metadata by narrowing the range to `>=1.15.13 <2.0.0`. Public `@opencode-ai/plugin@1.0.0` tarball types do not export the `AuthHook` and `Config` types this package imports, while public `1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9` tarballs expose the used auth/config surface. Recheck if the range changes before publish. | [Peer dependency decision](decisions.md#narrow-public-plugin-peer-dependency) and [evidence packet compatibility](release-prep-evidence.md#compatibility-decision). |
