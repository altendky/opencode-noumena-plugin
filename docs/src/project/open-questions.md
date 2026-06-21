# Open Questions

## Noumena Verification

- Does Noumena accept explicit loopback IP redirect URIs such as
  `http://127.0.0.1:<port>/callback` and `http://[::1]:<port>/callback`?
- Is the hosted relay/manual OAuth API usable from an external opencode plugin?
- What are the official Kimi pricing fields, if any?

## opencode Plugin API

- Can a plugin robustly inject a provider fetch override for `NOUMENA_API_KEY`
  env-only auth?
- Does every supported opencode version allow a config hook to add a completely
  new provider before provider loading?
- What minimum opencode version supports the required plugin hooks and compiled
  package entry shape?
- Should the package declare an `engines.opencode` range once the minimum working
  opencode version is known?
- Is there a public way to register core `Integration` v2 methods from an
  external plugin?
- Will native runtime support remain core-only, or should opencode expose a
  provider capability hook?

## opencode Provider Behavior

- Which opencode provider base URL shape produces final requests to
  `https://api.noumena.com/v1/...`?
- Can a smoke check reliably prove behavior comes from the external plugin rather
  than built-in Noumena support in a tested opencode build?

## Packaging

- What exact `main` and `exports` shape does opencode require for compiled server
  plugin entries?
- Which pinned released opencode version matrix should establish the first
  supported range before publish?
- Should the package be unscoped or under a future npm scope?
