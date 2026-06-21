# Authentication

The plugin should support both OAuth and API-key authentication.

## OAuth Browser Login

Browser login should start a temporary callback server bound to an explicit
loopback address, open or display a Noumena authorization URL, exchange the
returned authorization code, and store opencode OAuth credentials for provider ID
`noumena`.

The planned flow is:

1. Generate PKCE verifier and challenge.
2. Generate an OAuth state value.
3. Start a callback server on an available explicit loopback address and port.
4. Build a Noumena authorization URL.
5. Wait for the callback code.
6. Exchange the code for access and refresh tokens.
7. Store the OAuth credential through opencode's auth client.

The current implementation includes pure helpers for steps 1 through 4, callback
parsing, token-exchange request construction and timeout-bounded execution, and a
local loopback callback server helper that validates state, renders minimal
success/failure pages, and cleans up after success, failure, timeout, or
cancellation. The browser `auto` opencode auth method is wired and returns OAuth
credentials for opencode to persist after a successful mocked token exchange.
Stored OAuth token refresh is implemented lazily in the auth loader. Hosted
relay/manual login, paste-code login, and real Noumena redirect allowlist
verification are not implemented yet.

The public `@opencode-ai/plugin` types expose OAuth auth methods with `auto` and
`code` callbacks. Current smoke coverage uses an instrumented local plugin and
only mock URLs to prove external-plugin OAuth methods under provider ID `noumena`
appear in `opencode auth login --provider noumena`, selected `auto` login invokes
`authorize` before `callback`, returned OAuth credentials persist under
`noumena`, failed `auto` callbacks resolve without hanging, and public
authorize/callback routes invoke a `code` callback and persist returned OAuth
credentials. A local-only smoke also drives the real browser OAuth method through
the public CLI with mock authorize/token endpoints, verifies token exchange
headers and body, and verifies returned OAuth credentials persist under
`noumena`. The same local-only mock smoke suite verifies expired stored OAuth
token refresh, refreshed bearer model traffic, and refreshed public OAuth
`auth.set` fields without Noumena traffic.

The public callback contract does not provide a cancellation signal to OAuth
methods. Browser callback timeout and cancellation handling must therefore be
implemented inside the plugin-owned callback flow and resolve as a failed auth
result rather than expecting opencode to interrupt the callback.

The callback server must not bind to or generate redirect URLs containing
`localhost`.
It should prefer `127.0.0.1`, use `::1` only when IPv4 is unavailable, and format
IPv6 redirect URIs as `http://[::1]:<port>/callback`.

## OAuth Manual-Code Login

Manual login should support Noumena's hosted relay/manual flow where that public
API is usable from the plugin.
A paste-code flow should remain available as a fallback where opencode's auth UI
permits it.

This is useful for environments where local browser callbacks are blocked or
awkward.

## API-Key Login

The plugin should expose a stored API-key method so `opencode auth login` can save
a Noumena API key under provider ID `noumena`.

Stored API keys should be sent to Noumena as `x-api-key`, not as bearer tokens.

Non-interactive smoke tests should use opencode's public `PUT /auth/noumena`
server endpoint with an isolated temporary auth store. The current
`opencode auth login` CLI exposes `--provider` and `--method`, but not a flag or
stdin contract for supplying the API key. Plugin API-key methods also
intentionally keep opencode's built-in password prompt because the optional
API-method `authorize` callback receives custom prompt inputs, not the password
value entered at that prompt.

Stored-auth model-request smoke tests should use a local mock model endpoint, not
Noumena production traffic. Current opencode builds that already include core
Noumena header handling apply that core fetch override after external plugin
auth loaders. In those builds, smoke can prove that stored auth invokes this
plugin's loader and that the final request uses `x-api-key` without bearer auth,
while unit tests remain the direct proof of this plugin's returned fetch helper.

Stored OAuth credentials currently load into provider options with a dummy SDK
API key and a fetch override that sends the stored access token as bearer auth
with Noumena's OAuth beta header. Expired stored OAuth credentials refresh
lazily through the refresh-token grant before provider options are returned, and
the refreshed credentials are persisted through the public SDK auth client under
provider ID `noumena`.
The public SDK client available to plugins currently types `auth.set` with an
OAuth body containing `access`, `refresh`, `expires`, and `enterpriseUrl`, but
not `accountId`; refresh persistence therefore writes only those public fields.

## Environment Variables

The planned environment variables are:

| Variable | Purpose |
| -------- | ------- |
| `NOUMENA_API_KEY` | Direct API-key authentication. |
| `NOUMENA_BASE_URL` | Override Noumena API base URL. |
| `NOUMENA_ISSUER_BASE_URL` | Override OAuth token issuer for testing. |
| `NOUMENA_OAUTH_WEB_BASE_URL` | Override OAuth web authorization host for testing. |
| `NOUMENA_OAUTH_CLIENT_ID` | Override OAuth client ID for testing. |

Env-only `NOUMENA_API_KEY` model requests are handled by a config-time provider
fetch override, not by `auth.loader`, because opencode does not call
`auth.loader` when no stored Noumena auth exists. The override strips SDK bearer
and `x-api-key` headers and sends the environment key as `x-api-key`, while
`NOUMENA_BASE_URL` continues to control the inference base URL. The environment
key is not written into provider `options.apiKey` by the plugin.

Production defaults should match the launched `ncode` behavior unless Noumena's
production contract changes.

## Token Refresh

OAuth token refresh should happen lazily when a request sees an expired access
token.

Refresh behavior should:

- Use the refresh-token grant.
- Preserve the old refresh token if the response omits a new one.
- Persist refreshed credentials through opencode's auth client.
- Coalesce concurrent refresh attempts inside a single plugin process.

Cross-process refresh races are possible if multiple opencode processes use the
same stored credential at once.
The first implementation documents this rather than adding a lock unless a real
issue appears.
The public plugin OAuth result supports `accountId`, but the public SDK
`auth.set` type available through `PluginInput.client` does not. Refresh
persistence currently follows the SDK type and does not write `accountId` back
until a public compatible persistence path is confirmed.

## OAuth Defaults

The plugin should default to the values used by the launched `ncode` product:

- Authorization URL: `https://code.noumena.com/oauth/authorize`
- Token URL: `https://code.noumena.com/oauth/token`
- Client ID: `noumena-code`
- Beta header: `oauth-2025-04-20`
- Scopes: `org:create_api_key user:profile user:inference user:sessions:ncode user:mcp_servers user:file_upload`

`NOUMENA_ISSUER_BASE_URL`, `NOUMENA_OAUTH_WEB_BASE_URL`, and
`NOUMENA_OAUTH_CLIENT_ID` should override these defaults for tests, staging, and
local smoke checks.
