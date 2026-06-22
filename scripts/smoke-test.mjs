import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const packageName = "opencode-noumena-plugin";
const modelID = "noumena/kimi-2.7-coder";
const apiModelID = "/data/models/hf/moonshotai__Kimi-K2.7-Code";
const apiKeyAuthMethodLabel = "Noumena API key";
const apiKeyAuthSmokeKey = "opencode-noumena-smoke-api-key";
const envApiKeyAuthSmokeKey = "opencode-noumena-smoke-env-api-key";
const oauthBrowserMethodLabel = "Noumena OAuth (browser)";
const oauthAutoMethodLabel = "Noumena OAuth mock auto";
const oauthAutoTimeoutMethodLabel = "Noumena OAuth mock auto timeout";
const oauthAutoCancelledMethodLabel = "Noumena OAuth mock auto cancelled";
const oauthCodeMethodLabel = "Noumena OAuth mock code";
const oauthBrowserAuthorizationCode = "opencode-noumena-smoke-oauth-browser-code";
const oauthBrowserAccessToken = "opencode-noumena-smoke-oauth-browser-access";
const oauthBrowserRefreshToken = "opencode-noumena-smoke-oauth-browser-refresh";
const oauthBrowserClientID = "opencode-noumena-smoke-oauth-client";
const oauthRefreshExpiredAccessToken =
  "opencode-noumena-smoke-oauth-refresh-expired-access";
const oauthRefreshStoredRefreshToken =
  "opencode-noumena-smoke-oauth-refresh-stored-refresh";
const oauthRefreshAccessToken = "opencode-noumena-smoke-oauth-refresh-access";
const oauthRefreshRotatedRefreshToken =
  "opencode-noumena-smoke-oauth-refresh-rotated-refresh";
const oauthMockAuthorizationCode = "opencode-noumena-smoke-authorization-code";
const oauthAutoAccessToken = "opencode-noumena-smoke-oauth-auto-access";
const oauthAutoRefreshToken = "opencode-noumena-smoke-oauth-auto-refresh";
const oauthCodeAccessToken = "opencode-noumena-smoke-oauth-code-access";
const oauthCodeRefreshToken = "opencode-noumena-smoke-oauth-code-refresh";
const smokeBaseURL = "https://phase0-smoke.example.invalid/v1";
const smokeHttpTimeout = 20_000;

function stripAnsi(value) {
  return value.replace(/\u001B\[[0-9;]*m/g, "");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function redact(value) {
  return stripAnsi(value)
    .replace(/(authorization:\s*bearer\s+)[^\s]+/gi, "$1<redacted>")
    .replace(/(x-api-key:\s*)[^\s]+/gi, "$1<redacted>")
    .replace(/(NOUMENA_API_KEY=)[^\s]+/g, "$1<redacted>")
    .replaceAll(apiKeyAuthSmokeKey, "<redacted>")
    .replaceAll(envApiKeyAuthSmokeKey, "<redacted>")
    .replaceAll(oauthBrowserAuthorizationCode, "<redacted>")
    .replaceAll(oauthBrowserAccessToken, "<redacted>")
    .replaceAll(oauthBrowserRefreshToken, "<redacted>")
    .replaceAll(oauthRefreshExpiredAccessToken, "<redacted>")
    .replaceAll(oauthRefreshStoredRefreshToken, "<redacted>")
    .replaceAll(oauthRefreshAccessToken, "<redacted>")
    .replaceAll(oauthRefreshRotatedRefreshToken, "<redacted>")
    .replaceAll(oauthMockAuthorizationCode, "<redacted>")
    .replaceAll(oauthAutoAccessToken, "<redacted>")
    .replaceAll(oauthAutoRefreshToken, "<redacted>")
    .replaceAll(oauthCodeAccessToken, "<redacted>")
    .replaceAll(oauthCodeRefreshToken, "<redacted>");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function withTimeout(promise, timeout, message) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeout);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(description, input, init = {}) {
  const signal = AbortSignal.timeout(smokeHttpTimeout);

  try {
    const response = await fetch(input, { ...init, signal });
    return { response, text: await response.text() };
  } catch (error) {
    const detail = error instanceof Error && error.message ? `: ${error.message}` : "";
    if (signal.aborted) {
      throw new Error(
        `Timed out waiting for ${description} after ${smokeHttpTimeout}ms${detail}`,
        { cause: error },
      );
    }

    throw new Error(`Failed ${description}${detail}`, { cause: error });
  }
}

async function fetchJson(description, input, init = {}) {
  const { response, text } = await fetchText(description, input, init);
  return { json: text ? JSON.parse(text) : undefined, response };
}

function hasProcessExited(proc) {
  return proc.exitCode !== null || proc.signalCode !== null;
}

async function signalProcessAndWait(proc, signal, timeout, command) {
  if (hasProcessExited(proc)) return;

  await withTimeout(
    new Promise((resolve) => {
      const done = () => {
        proc.off("error", done);
        proc.off("exit", done);
        resolve();
      };

      proc.once("error", done);
      proc.once("exit", done);
      proc.kill(signal);
      if (hasProcessExited(proc)) done();
    }),
    timeout,
    `Timed out waiting for ${command} to exit after ${signal}`,
  );
}

async function stopProcess(proc, command) {
  try {
    await signalProcessAndWait(proc, "SIGTERM", 5_000, command);
  } catch {
    await signalProcessAndWait(proc, "SIGKILL", 5_000, command);
  }
}

async function makeSessionRoot() {
  if (process.env.OPENCODE_NOUMENA_SMOKE_ROOT) {
    const root = path.resolve(process.env.OPENCODE_NOUMENA_SMOKE_ROOT);
    await mkdir(root, { recursive: true });
    return root;
  }

  const agentsRoot = path.join(process.env.TMPDIR ?? "/tmp", "agents");
  await mkdir(agentsRoot, { recursive: true });
  const root = path.join(agentsRoot, `opencode-noumena-${randomUUID()}`);
  await mkdir(root, { recursive: true });
  return root;
}

function run(command, args, options) {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    env: options.env,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    timeout: options.timeout ?? 120_000,
  });

  return {
    command: [command, ...args].join(" "),
    status: result.status,
    signal: result.signal,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    error: result.error,
  };
}

function expectSuccess(result) {
  if (result.status === 0 && !result.error) {
    return;
  }

  throw new Error(
    [
      `Command failed: ${result.command}`,
      `status: ${result.status ?? "none"}`,
      result.signal ? `signal: ${result.signal}` : undefined,
      result.error ? `error: ${result.error.message}` : undefined,
      redact(result.stdout),
      redact(result.stderr),
    ]
      .filter(Boolean)
      .join("\n"),
  );
}

function parseVerboseModel(stdout) {
  const clean = stripAnsi(stdout);
  const start = clean.indexOf("{");
  assert(start >= 0, `Expected verbose model JSON in output:\n${clean}`);
  return JSON.parse(clean.slice(start));
}

function assertNoPluginErrorsInOutput(output) {
  const logs = stripAnsi(output);
  assert(
    !/Failed to (?:install|load) plugin|failed to load plugin|plugin config hook failed/.test(
      logs,
    ),
    `Unexpected plugin loader error:\n${redact(logs)}`,
  );
}

function assertNoPluginErrors(result) {
  assertNoPluginErrorsInOutput(result.stderr);
}

function hasInjectedNoumenaConfig(config, baseURL) {
  const provider = config.provider?.noumena;

  return Boolean(
    provider?.id === "noumena" &&
      provider.name === "Noumena" &&
      provider.api === baseURL &&
      provider.options?.baseURL === baseURL &&
      provider.models?.["kimi-2.7-coder"]?.id === apiModelID,
  );
}

function assertNoumenaConfig(result, pluginSpec, baseURL) {
  expectSuccess(result);
  assertNoPluginErrors(result);
  const config = JSON.parse(stripAnsi(result.stdout));
  const provider = config.provider?.noumena;

  assert(provider, "debug config did not include provider.noumena");
  assert(provider.id === "noumena", "debug config has unexpected provider id");
  assert(provider.name === "Noumena", "debug config has unexpected provider name");
  assert(provider.api === baseURL, `Expected debug config api to be ${baseURL}`);
  assert(
    provider.options?.baseURL === baseURL,
    `Expected debug config options.baseURL to be ${baseURL}`,
  );
  assert(
    provider.models?.["kimi-2.7-coder"]?.id === apiModelID,
    "debug config did not include the Kimi API model id",
  );
  assert(
    hasInjectedNoumenaConfig(config, baseURL),
    "debug config did not include the expected injected Noumena provider shape",
  );
  assert(
    config.plugin_origins?.some((origin) => origin.spec === pluginSpec),
    `debug config did not record plugin origin ${pluginSpec}`,
  );
}

function assertNoInjectedNoumenaConfig(result, baseURL) {
  expectSuccess(result);
  const config = JSON.parse(stripAnsi(result.stdout));

  assert(
    !hasInjectedNoumenaConfig(config, baseURL),
    "debug config already contains the injected Noumena provider shape without the external plugin",
  );
}

function assertNoumenaModel(result, baseURL) {
  expectSuccess(result);
  assertNoPluginErrors(result);
  const output = stripAnsi(result.stdout);
  assert(
    output.includes(modelID),
    `Expected ${modelID} in opencode output:\n${output}`,
  );

  const model = parseVerboseModel(result.stdout);
  assert(model.id === "kimi-2.7-coder", "Unexpected model id");
  assert(model.providerID === "noumena", "Unexpected provider id");
  assert(model.api?.id === apiModelID, "Unexpected API model id");
  assert(
    model.api?.npm === "@ai-sdk/openai-compatible",
    "Unexpected provider npm package",
  );
  assert(model.api?.url === baseURL, `Expected api.url to be ${baseURL}`);
  assert(model.limit?.context === 200_000, "Unexpected context limit");
  assert(model.limit?.output === 256_000, "Unexpected output limit");
}

function hasNoumenaApiKeyAuthPrompt(result) {
  const output = stripAnsi(result.stdout + result.stderr);

  return (
    output.includes("Add credential") && output.includes("Enter your API key")
  );
}

function assertNoumenaApiKeyAuthPrompt(result) {
  assertNoPluginErrors(result);
  assert(
    result.status !== 0 || result.error?.code === "ETIMEDOUT",
    [
      "Expected auth login to stop before storing a credential.",
      "The smoke test intentionally does not enter an API key after the prompt is exposed.",
      `status: ${result.status ?? "none"}`,
      result.signal ? `signal: ${result.signal}` : undefined,
      result.error ? `error: ${result.error.message}` : undefined,
      redact(result.stdout),
      redact(result.stderr),
    ]
      .filter(Boolean)
      .join("\n"),
  );
  assert(
    hasNoumenaApiKeyAuthPrompt(result),
    `Expected auth login to expose the API-key credential prompt:\n${redact(
      stripAnsi(result.stdout + result.stderr),
    )}`,
  );
}

function assertNoumenaApiKeyAuthPersistence(result) {
  assertNoPluginErrorsInOutput(result.serverOutput);
  assert(
    result.setStatus === 200 && result.setBody === "true",
    [
      "Expected public auth storage endpoint to persist the Noumena API key.",
      `status: ${result.setStatus}`,
      `body: ${redact(result.setBody)}`,
    ].join("\n"),
  );
  assert(
    result.providerStatus === 200,
    `Expected provider list to succeed after storing auth, got ${result.providerStatus}`,
  );
  assert(
    result.authMethods?.noumena?.some(
      (method) =>
        method.type === "api" && method.label === apiKeyAuthMethodLabel,
    ),
    "Expected public provider auth methods to include the Noumena API-key method",
  );
  assert(
    result.providers.connected?.includes("noumena"),
    "Expected stored Noumena auth to mark the provider connected",
  );

  const provider = result.providers.all?.find((item) => item.id === "noumena");
  assert(provider, "Expected provider list to include noumena");
  assert(
    provider.key === apiKeyAuthSmokeKey,
    "Expected provider list to expose the stored smoke credential marker",
  );
  assert(
    provider.models?.["kimi-2.7-coder"]?.api?.url === smokeBaseURL,
    `Expected stored-auth provider list to use ${smokeBaseURL}`,
  );
}

function headerValue(headers, name) {
  const value = headers[name.toLowerCase()];

  return Array.isArray(value) ? value.join(", ") : value;
}

function assertNoumenaApiKeyAuthModelHeaders(result) {
  assertNoPluginErrorsInOutput(result.serverOutput);
  assert(
    result.setStatus === 200 && result.setBody === "true",
    [
      "Expected public auth storage endpoint to persist the Noumena API key before the model request.",
      `status: ${result.setStatus}`,
      `body: ${redact(result.setBody)}`,
    ].join("\n"),
  );
  assert(
    result.createStatus === 200,
    [
      `Expected session creation to succeed, got ${result.createStatus}`,
      result.createBody ? redact(result.createBody) : undefined,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  assert(
    result.promptStatus === 204,
    [
      `Expected async prompt admission to succeed, got ${result.promptStatus}`,
      result.promptBody ? redact(result.promptBody) : undefined,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  assert(
    result.loaderMarker?.invoked === true,
    "Expected opencode to invoke the Noumena plugin auth.loader for stored auth",
  );
  assert(
    result.loaderMarker?.hasFetch === true,
    "Expected the Noumena plugin auth.loader to return a fetch override",
  );
  assert(
    result.modelRequest.url.startsWith("/v1/"),
    `Expected the model request to use the configured /v1 mock base URL, got ${result.modelRequest.url}`,
  );

  const apiKey = headerValue(result.modelRequest.headers, "x-api-key");
  const authorization = headerValue(result.modelRequest.headers, "authorization");
  assert(
    apiKey === apiKeyAuthSmokeKey,
    "Expected the stored Noumena API key on the model request x-api-key header",
  );
  assert(
    authorization === undefined,
    "Expected the model request to omit bearer authorization for stored Noumena API-key auth",
  );
}

function assertNoumenaEnvApiKeyAuthModelHeaders(result) {
  assertNoPluginErrorsInOutput(result.serverOutput);
  assert(
    result.createStatus === 200,
    [
      `Expected env-only session creation to succeed, got ${result.createStatus}`,
      result.createBody ? redact(result.createBody) : undefined,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  assert(
    result.promptStatus === 204,
    [
      `Expected env-only async prompt admission to succeed, got ${result.promptStatus}`,
      result.promptBody ? redact(result.promptBody) : undefined,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  assert(
    result.loaderMarker === undefined,
    "Expected env-only Noumena auth to reach model traffic without invoking auth.loader",
  );
  assert(
    result.envFetchInvoked === true,
    "Expected env-only Noumena auth to use the plugin config fetch override",
  );
  assert(
    result.modelRequest.url.startsWith("/v1/"),
    `Expected the env-only model request to use the configured /v1 mock base URL, got ${result.modelRequest.url}`,
  );

  const apiKey = headerValue(result.modelRequest.headers, "x-api-key");
  const authorization = headerValue(result.modelRequest.headers, "authorization");
  assert(
    apiKey === envApiKeyAuthSmokeKey,
    "Expected the env-only Noumena API key on the model request x-api-key header",
  );
  assert(
    authorization === undefined,
    "Expected the env-only model request to omit bearer authorization for Noumena API-key auth",
  );
}

function assertNoumenaOAuthMethods(methods) {
  assert(
    methods?.noumena?.some(
      (method) => method.type === "oauth" && method.label === oauthBrowserMethodLabel,
    ),
    "Expected provider auth methods to include the real browser OAuth method",
  );
  assert(
    methods?.noumena?.some(
      (method) => method.type === "oauth" && method.label === oauthAutoMethodLabel,
    ),
    "Expected provider auth methods to include the mock OAuth auto method",
  );
  assert(
    methods?.noumena?.some(
      (method) => method.type === "oauth" && method.label === oauthCodeMethodLabel,
    ),
    "Expected provider auth methods to include the mock OAuth code method",
  );
}

function assertEventOrder(events, names) {
  let previous = -1;
  for (const name of names) {
    const index = events.findIndex((event, candidate) => {
      return candidate > previous && event.event === name;
    });
    assert(
      index > previous,
      `Expected OAuth marker event ${name} after ${previous}: ${redact(
        JSON.stringify(events),
      )}`,
    );
    previous = index;
  }
}

function assertNoOAuthAuthPersisted(result) {
  assert(
    !result.auth?.noumena,
    "Expected failed mock OAuth callback to leave noumena credentials unset",
  );
}

function assertNoumenaOAuthAuthPicker(result) {
  assertNoPluginErrors(result.command);
  assert(
    result.command.status !== 0 || result.command.error?.code === "ETIMEDOUT",
    [
      "Expected auth login to stop before selecting a mock OAuth method.",
      "The smoke test intentionally does not answer the login-method picker.",
      `status: ${result.command.status ?? "none"}`,
      result.command.signal ? `signal: ${result.command.signal}` : undefined,
      result.command.error ? `error: ${result.command.error.message}` : undefined,
      redact(result.command.stdout),
      redact(result.command.stderr),
    ]
      .filter(Boolean)
      .join("\n"),
  );
  const output = stripAnsi(result.command.stdout + result.command.stderr);
  assert(
    output.includes("Login method") &&
      output.includes(oauthBrowserMethodLabel) &&
      output.includes(oauthAutoMethodLabel) &&
      output.includes(oauthCodeMethodLabel),
    `Expected auth login to expose real and mock OAuth methods:\n${redact(output)}`,
  );
  assert(
    result.events.length === 0,
    `Expected method picker not to call authorize before selection: ${JSON.stringify(
      result.events,
    )}`,
  );
  assertNoOAuthAuthPersisted(result);
}

function assertNoumenaOAuthAutoLogin(result) {
  expectSuccess(result.command);
  assertNoPluginErrors(result.command);
  const output = stripAnsi(result.command.stdout + result.command.stderr);
  assert(
    output.includes("Go to: http://127.0.0.1/mock-noumena-oauth/auto"),
    `Expected OAuth auto login to print the mock authorization URL:\n${redact(output)}`,
  );
  assert(
    !output.includes(oauthAutoAccessToken) && !output.includes(oauthAutoRefreshToken),
    "OAuth auto login output leaked mock token markers",
  );
  assertEventOrder(result.events, ["auto-authorize", "auto-callback"]);
  assert(
    result.auth?.noumena?.type === "oauth",
    "Expected OAuth auto login to persist OAuth credentials under noumena",
  );
  assert(
    result.auth.noumena.access === oauthAutoAccessToken &&
      result.auth.noumena.refresh === oauthAutoRefreshToken,
    "Expected OAuth auto login to persist the mock OAuth token markers",
  );
  assert(
    result.auth.noumena.accountId === "mock-auto-account",
    "Expected OAuth auto login to preserve OAuth extra fields",
  );
}

function assertNoumenaOAuthBrowserLogin(result) {
  expectSuccess(result.command);
  assertNoPluginErrors(result.command);
  const output = stripAnsi(result.command.stdout + result.command.stderr);

  assert(
    output.includes("Go to: http://127.0.0.1:") &&
      output.includes("/oauth/authorize"),
    `Expected browser OAuth login to print the local mock authorization URL:\n${redact(output)}`,
  );
  assert(
    !output.includes(oauthBrowserAccessToken) &&
      !output.includes(oauthBrowserRefreshToken),
    "OAuth browser login output leaked mock token markers",
  );
  assert(
    result.authorizationResult?.status === 200,
    [
      "Expected the mock OAuth browser redirect to complete successfully.",
      result.authorizationResult?.error
        ? `error: ${result.authorizationResult.error.message}`
        : undefined,
      result.authorizationResult?.body
        ? redact(result.authorizationResult.body)
        : undefined,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  assert(
    result.authorizeRequests.length === 1,
    `Expected exactly one mock OAuth authorize request, got ${result.authorizeRequests.length}`,
  );

  const authorizeRequest = result.authorizeRequests[0];
  assert(
    authorizeRequest.query.response_type === "code",
    "Expected browser OAuth authorize request to use response_type=code",
  );
  assert(
    authorizeRequest.query.client_id === oauthBrowserClientID,
    "Expected browser OAuth authorize request to use the smoke client ID",
  );
  assert(
    authorizeRequest.query.redirect_uri?.match(
      /^http:\/\/(?:127\.0\.0\.1|\[::1\]):\d+\/callback$/,
    ),
    `Unexpected browser OAuth redirect URI: ${authorizeRequest.query.redirect_uri}`,
  );
  assert(
    authorizeRequest.query.scope?.includes("user:inference") &&
      authorizeRequest.query.scope.includes("user:sessions:ncode"),
    "Expected browser OAuth authorize request to include Noumena scopes",
  );
  assert(
    authorizeRequest.query.code_challenge &&
      authorizeRequest.query.code_challenge_method === "S256",
    "Expected browser OAuth authorize request to use PKCE S256",
  );
  assert(
    authorizeRequest.query.state,
    "Expected browser OAuth authorize request to include state",
  );
  assert(
    result.tokenRequests.length === 1,
    `Expected exactly one mock OAuth token request, got ${result.tokenRequests.length}`,
  );

  const tokenRequest = result.tokenRequests[0];
  const tokenBody = new URLSearchParams(tokenRequest.body);
  assert(tokenRequest.method === "POST", "Expected token exchange to use POST");
  assert(tokenRequest.url === "/oauth/token", "Expected token exchange URL path");
  assert(
    headerValue(tokenRequest.headers, "anthropic-beta") === "oauth-2025-04-20",
    "Expected token exchange to include the Noumena OAuth beta header",
  );
  assert(
    tokenBody.get("grant_type") === "authorization_code",
    "Expected token exchange to use authorization_code grant",
  );
  assert(
    tokenBody.get("code") === oauthBrowserAuthorizationCode,
    "Expected token exchange to send the mock authorization code",
  );
  assert(
    tokenBody.get("redirect_uri") === authorizeRequest.query.redirect_uri,
    "Expected token exchange redirect_uri to match the authorize request",
  );
  assert(
    tokenBody.get("client_id") === oauthBrowserClientID,
    "Expected token exchange to use the smoke client ID",
  );
  assert(
    tokenBody.get("code_verifier"),
    "Expected token exchange to send a PKCE verifier",
  );
  assert(
    result.auth?.noumena?.type === "oauth",
    "Expected real browser OAuth login to persist OAuth credentials under noumena",
  );
  assert(
    result.auth.noumena.access === oauthBrowserAccessToken &&
      result.auth.noumena.refresh === oauthBrowserRefreshToken,
    "Expected real browser OAuth login to persist the mock OAuth token markers",
  );
  assert(
    result.auth.noumena.accountId === "mock-browser-account" &&
      result.auth.noumena.enterpriseUrl === "https://enterprise.noumena.test",
    "Expected real browser OAuth login to preserve OAuth extra fields",
  );
}

function assertNoumenaOAuthRefreshModelHeaders(result) {
  assertNoPluginErrorsInOutput(result.serverOutput);
  assert(
    result.setStatus === 200 && result.setBody === "true",
    [
      "Expected public auth storage endpoint to persist expired Noumena OAuth credentials before refresh.",
      `status: ${result.setStatus}`,
      `body: ${redact(result.setBody)}`,
    ].join("\n"),
  );
  assert(
    result.createStatus === 200,
    [
      `Expected OAuth refresh session creation to succeed, got ${result.createStatus}`,
      result.createBody ? redact(result.createBody) : undefined,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  assert(
    result.promptStatus === 204,
    [
      `Expected OAuth refresh async prompt admission to succeed, got ${result.promptStatus}`,
      result.promptBody ? redact(result.promptBody) : undefined,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  assert(
    result.loaderMarker?.invoked === true,
    "Expected opencode to invoke the Noumena plugin auth.loader for expired OAuth auth",
  );
  assert(
    result.loaderMarker?.hasFetch === true,
    "Expected the Noumena plugin auth.loader to return a fetch override after OAuth refresh",
  );
  assert(
    result.tokenRequests.length === 1,
    `Expected exactly one OAuth refresh token request, got ${result.tokenRequests.length}`,
  );

  const tokenRequest = result.tokenRequests[0];
  const tokenBody = new URLSearchParams(tokenRequest.body);
  assert(tokenRequest.method === "POST", "Expected OAuth refresh to use POST");
  assert(tokenRequest.url === "/oauth/token", "Expected OAuth refresh token URL path");
  assert(
    headerValue(tokenRequest.headers, "anthropic-beta") === "oauth-2025-04-20",
    "Expected OAuth refresh to include the Noumena OAuth beta header",
  );
  assert(
    tokenBody.get("grant_type") === "refresh_token",
    "Expected OAuth refresh to use refresh_token grant",
  );
  assert(
    tokenBody.get("refresh_token") === oauthRefreshStoredRefreshToken,
    "Expected OAuth refresh to send the stored mock refresh token",
  );
  assert(
    tokenBody.get("client_id") === oauthBrowserClientID,
    "Expected OAuth refresh to use the smoke client ID",
  );
  assert(
    result.modelRequest.url.startsWith("/v1/"),
    `Expected the OAuth refresh model request to use the configured /v1 mock base URL, got ${result.modelRequest.url}`,
  );

  const authorization = headerValue(result.modelRequest.headers, "authorization");
  const apiKey = headerValue(result.modelRequest.headers, "x-api-key");
  assert(
    authorization === `Bearer ${oauthRefreshAccessToken}`,
    "Expected the model request to use the refreshed OAuth access token",
  );
  assert(
    apiKey === undefined,
    "Expected the OAuth model request to omit x-api-key auth",
  );

  const serializedModelRequest = JSON.stringify({
    body: result.modelRequest.body,
    headers: result.modelRequest.headers,
  });
  assert(
    !serializedModelRequest.includes(oauthRefreshExpiredAccessToken),
    "OAuth refresh model request leaked the expired access token marker",
  );
  assert(
    !serializedModelRequest.includes(oauthRefreshStoredRefreshToken) &&
      !serializedModelRequest.includes(oauthRefreshRotatedRefreshToken),
    "OAuth refresh model request leaked a refresh token marker",
  );

  const persisted = result.authSet;
  assert(
    persisted?.path?.id === "noumena" && persisted.body?.type === "oauth",
    "Expected refreshed OAuth credentials to be persisted through public auth.set under noumena",
  );
  const persistedBody = persisted.body;
  assert(
    persistedBody.access === oauthRefreshAccessToken &&
      persistedBody.refresh === oauthRefreshRotatedRefreshToken,
    "Expected public auth.set to persist the refreshed OAuth token fields",
  );
  assert(
    persistedBody.enterpriseUrl === "https://enterprise-refresh.noumena.test",
    "Expected public auth.set to persist refreshed enterpriseUrl",
  );
  assert(
    Number.isFinite(persistedBody.expires) && persistedBody.expires > Date.now(),
    "Expected public auth.set to persist a future OAuth expiration",
  );
  assert(
    !Object.hasOwn(persistedBody, "accountId"),
    "Expected refresh persistence to omit accountId until the public SDK type exposes it",
  );
}

function assertNoumenaOAuthFailedCallbackDoesNotHang(result, expectedEvents) {
  assertNoPluginErrors(result.command);
  assert(
    result.command.error?.code !== "ETIMEDOUT",
    [
      "Expected failed mock OAuth callback to resolve instead of hanging.",
      `status: ${result.command.status ?? "none"}`,
      result.command.signal ? `signal: ${result.command.signal}` : undefined,
      result.command.error ? `error: ${result.command.error.message}` : undefined,
      redact(result.command.stdout),
      redact(result.command.stderr),
    ]
      .filter(Boolean)
      .join("\n"),
  );
  assertEventOrder(result.events, expectedEvents);
  assertNoOAuthAuthPersisted(result);
}

function assertNoumenaOAuthCodeCallback(result) {
  assertNoPluginErrorsInOutput(result.serverOutput);
  assertNoumenaOAuthMethods(result.authMethods);
  assert(
    result.authorizeStatus === 200,
    [
      `Expected OAuth code authorize to succeed, got ${result.authorizeStatus}`,
      result.authorizeBody ? redact(result.authorizeBody) : undefined,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  assert(
    result.authorization?.method === "code" &&
      result.authorization.url === "http://127.0.0.1/mock-noumena-oauth/code",
    "Expected OAuth code authorize to return the mock code authorization shape",
  );
  assert(
    result.callbackStatus === 200 && result.callbackBody === "true",
    [
      `Expected OAuth code callback to succeed, got ${result.callbackStatus}`,
      result.callbackBody ? redact(result.callbackBody) : undefined,
    ].join("\n"),
  );
  assertEventOrder(result.events, ["code-authorize", "code-callback"]);
  const callbackEvent = result.events.find((event) => event.event === "code-callback");
  assert(
    callbackEvent?.code === oauthMockAuthorizationCode,
    "Expected OAuth code callback to receive the submitted authorization code",
  );
  assert(
    result.auth?.noumena?.type === "oauth",
    "Expected OAuth code callback to persist OAuth credentials under noumena",
  );
  assert(
    result.auth.noumena.access === oauthCodeAccessToken &&
      result.auth.noumena.refresh === oauthCodeRefreshToken,
    "Expected OAuth code callback to persist the mock OAuth token markers",
  );
}

function minimalEnv(home, extra = {}) {
  return {
    PATH: process.env.PATH ?? "",
    HOME: home,
    XDG_CONFIG_HOME: path.join(home, ".config"),
    XDG_DATA_HOME: path.join(home, ".local", "share"),
    XDG_STATE_HOME: path.join(home, ".local", "state"),
    XDG_CACHE_HOME: path.join(home, ".cache"),
    CI: "1",
    NO_COLOR: "1",
    NO_UPDATE_NOTIFIER: "1",
    OPENCODE_AUTH_CONTENT: "{}",
    OPENCODE_DISABLE_AUTOUPDATE: "1",
    OPENCODE_DISABLE_DEFAULT_PLUGINS: "1",
    OPENCODE_DISABLE_MODELS_FETCH: "1",
    OPENCODE_DISABLE_PROJECT_CONFIG: "1",
    npm_config_legacy_peer_deps: "true",
    npm_config_update_notifier: "false",
    ...extra,
  };
}

async function opencodeModels(sessionRoot, name, configContent, extraEnv = {}) {
  return opencodeCommand(
    sessionRoot,
    name,
    ["models", "noumena", "--verbose"],
    configContent,
    extraEnv,
  );
}

async function opencodeDebugConfig(sessionRoot, name, configContent, extraEnv = {}) {
  return opencodeCommand(
    sessionRoot,
    name,
    ["debug", "config"],
    configContent,
    extraEnv,
  );
}

async function opencodeAuthLoginApiKeyMethod(
  sessionRoot,
  name,
  configContent,
  extraEnv = {},
) {
  return opencodeCommand(
    sessionRoot,
    name,
    [
      "auth",
      "login",
      "--provider",
      "noumena",
      "--method",
      apiKeyAuthMethodLabel,
    ],
    configContent,
    extraEnv,
    10_000,
  );
}

async function opencodeAuthLoginOAuthMethodPicker(
  sessionRoot,
  name,
  configContent,
  instrumentation,
) {
  const command = await opencodeCommand(
    sessionRoot,
    name,
    ["auth", "login", "--provider", "noumena"],
    configContent,
    {},
    10_000,
  );

  return {
    auth: await readJsonFileIfPresent(authFilePath(sessionRoot, name)),
    command,
    events: await readOAuthEvents(instrumentation.eventsPath),
  };
}

async function opencodeAuthLoginOAuthMethod(
  sessionRoot,
  name,
  configContent,
  instrumentation,
  methodLabel,
) {
  const command = await opencodeCommand(
    sessionRoot,
    name,
    ["auth", "login", "--provider", "noumena", "--method", methodLabel],
    configContent,
    {},
    20_000,
  );

  return {
    auth: await readJsonFileIfPresent(authFilePath(sessionRoot, name)),
    command,
    events: await readOAuthEvents(instrumentation.eventsPath),
  };
}

async function opencodeAuthLoginRealOAuthBrowser(
  sessionRoot,
  name,
  configContent,
  issuer,
) {
  const root = path.join(sessionRoot, name);
  const home = path.join(root, "home");
  const project = path.join(root, "project");
  await mkdir(home, { recursive: true });
  await mkdir(project, { recursive: true });

  const args = [
    "--print-logs",
    "--log-level",
    "DEBUG",
    "auth",
    "login",
    "--provider",
    "noumena",
    "--method",
    oauthBrowserMethodLabel,
  ];
  const command = ["opencode", ...args].join(" ");
  const proc = spawn("opencode", args, {
    cwd: project,
    env: minimalEnv(home, {
      NOUMENA_ISSUER_BASE_URL: issuer.baseURL,
      NOUMENA_OAUTH_CLIENT_ID: oauthBrowserClientID,
      NOUMENA_OAUTH_WEB_BASE_URL: issuer.baseURL,
      OPENCODE_CONFIG_CONTENT: JSON.stringify(configContent),
      npm_config_cache: path.join(sessionRoot, "npm-cache"),
    }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  let authorizationFetch;
  const authorizationURLPattern = new RegExp(
    `Go to:\\s+(${escapeRegExp(issuer.baseURL)}/oauth/authorize\\?\\S+)`,
  );

  const maybeVisitAuthorizationURL = () => {
    if (authorizationFetch) return;

    const output = stripAnsi(stdout + stderr);
    const match = output.match(authorizationURLPattern);
    if (!match) return;

    authorizationFetch = fetchText("mock OAuth browser redirect", match[1], {
      redirect: "follow",
    })
      .then(({ response, text }) => ({
        body: text,
        status: response.status,
      }))
      .catch((error) => ({ error }));
  };

  proc.stdout.on("data", (chunk) => {
    stdout += chunk.toString();
    maybeVisitAuthorizationURL();
  });
  proc.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
    maybeVisitAuthorizationURL();
  });

  const done = new Promise((resolve) => {
    proc.once("error", (error) => {
      resolve({ command, error, signal: undefined, status: undefined });
    });
    proc.once("exit", (status, signal) => {
      resolve({ command, signal, status });
    });
  });

  let commandResult;
  try {
    commandResult = await withTimeout(
      done,
      30_000,
      "Timed out waiting for opencode browser OAuth smoke login",
    );
  } catch (error) {
    await stopProcess(proc, command).catch(() => undefined);
    commandResult = { command, error, signal: undefined, status: undefined };
  }

  let authorizationResult;
  if (authorizationFetch) {
    try {
      authorizationResult = await withTimeout(
        authorizationFetch,
        10_000,
        "Timed out waiting for mock OAuth browser redirect",
      );
    } catch (error) {
      authorizationResult = { error };
    }
  }

  return {
    auth: await readJsonFileIfPresent(authFilePath(sessionRoot, name)),
    authorizeRequests: issuer.authorizeRequests,
    authorizationResult,
    command: {
      ...commandResult,
      stderr,
      stdout,
    },
    tokenRequests: issuer.tokenRequests,
  };
}

async function opencodeAuthStoreApiKey(
  sessionRoot,
  name,
  configContent,
  extraEnv = {},
) {
  return withOpencodeServer(
    sessionRoot,
    name,
    configContent,
    extraEnv,
    async ({ serverURL, getOutput }) => {
      const { json: authMethods, response: authResponse } = await fetchJson(
        "provider auth methods",
        `${serverURL}/provider/auth`,
      );
      assert(
        authResponse.status === 200,
        `Expected provider auth methods to load, got ${authResponse.status}`,
      );

      const { response: setResponse, text: setBody } = await fetchText(
        "stored API-key auth persistence",
        `${serverURL}/auth/noumena`,
        {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ type: "api", key: apiKeyAuthSmokeKey }),
        },
      );
      const { json: providers, response: providerResponse } = await fetchJson(
        "provider list",
        `${serverURL}/provider`,
      );

      return {
        authMethods,
        providerStatus: providerResponse.status,
        providers,
        serverOutput: getOutput(),
        setBody,
        setStatus: setResponse.status,
      };
    },
  );
}

async function withOpencodeServer(
  sessionRoot,
  name,
  configContent,
  extraEnv,
  callback,
) {
  const root = path.join(sessionRoot, name);
  const home = path.join(root, "home");
  const project = path.join(root, "project");
  await mkdir(home, { recursive: true });
  await mkdir(project, { recursive: true });

  const env = minimalEnv(home, {
    OPENCODE_CONFIG_CONTENT: JSON.stringify(configContent),
    npm_config_cache: path.join(sessionRoot, "npm-cache"),
    ...extraEnv,
  });
  // OPENCODE_AUTH_CONTENT is useful for read-only CLI checks, but it shadows
  // disk auth storage. Omit it here so PUT /auth/noumena writes temp auth.json.
  delete env.OPENCODE_AUTH_CONTENT;

  const args = [
    "serve",
    "--hostname",
    "127.0.0.1",
    "--port",
    "0",
    "--print-logs",
    "--log-level",
    "DEBUG",
  ];
  const command = ["opencode", ...args].join(" ");
  const proc = spawn("opencode", args, {
    cwd: project,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  let settled = false;

  const rejectStartup = (reject, message) => {
    if (settled) return;
    settled = true;
    proc.kill("SIGTERM");
    reject(
      new Error(
        [message, `Command: ${command}`, redact(output)]
          .filter(Boolean)
          .join("\n"),
      ),
    );
  };

  const serverURL = await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => rejectStartup(reject, "Timed out waiting for opencode server"),
      15_000,
    );
    const onData = (chunk) => {
      output += chunk.toString();
      if (settled) return;
      const match = output.match(
        /opencode server listening on\s+(https?:\/\/[^\s]+)/,
      );
      if (!match) return;

      settled = true;
      clearTimeout(timeout);
      resolve(match[1]);
    };

    proc.stdout.on("data", onData);
    proc.stderr.on("data", onData);
    proc.once("error", (error) => {
      clearTimeout(timeout);
      rejectStartup(reject, `Failed to start opencode server: ${error.message}`);
    });
    proc.once("exit", (status, signal) => {
      clearTimeout(timeout);
      rejectStartup(
        reject,
        `opencode server exited before listening: ${status ?? signal}`,
      );
    });
  });

  try {
    return await callback({ serverURL, getOutput: () => output });
  } finally {
    await stopProcess(proc, command);
  }
}

async function startMockModelServer() {
  let resolveRequest;
  const request = new Promise((resolve) => {
    resolveRequest = resolve;
  });
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(Buffer.from(chunk));
    }

    resolveRequest({
      body: Buffer.concat(chunks).toString("utf8"),
      headers: req.headers,
      method: req.method ?? "",
      url: req.url ?? "",
    });
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: { message: "smoke mock captured request" } }));
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert(address && typeof address === "object", "Mock model server did not bind a TCP port");

  return {
    baseURL: `http://127.0.0.1:${address.port}/v1`,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
    waitForRequest: () =>
      withTimeout(
        request,
        20_000,
        "Timed out waiting for a Noumena mock model request",
      ),
  };
}

async function startMockOAuthIssuer() {
  const authorizeRequests = [];
  const tokenRequests = [];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");

    if (req.method === "GET" && url.pathname === "/oauth/authorize") {
      const redirectURI = url.searchParams.get("redirect_uri");
      const state = url.searchParams.get("state");

      authorizeRequests.push({
        query: Object.fromEntries(url.searchParams.entries()),
        url: req.url ?? "",
      });

      if (!redirectURI || !state) {
        res.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
        res.end("missing redirect_uri or state");
        return;
      }

      const redirect = new URL(redirectURI);
      redirect.searchParams.set("code", oauthBrowserAuthorizationCode);
      redirect.searchParams.set("state", state);
      res.writeHead(302, { location: redirect.toString() });
      res.end();
      return;
    }

    if (req.method === "POST" && url.pathname === "/oauth/token") {
      const chunks = [];
      for await (const chunk of req) {
        chunks.push(Buffer.from(chunk));
      }

      const body = Buffer.concat(chunks).toString("utf8");
      const params = new URLSearchParams(body);
      tokenRequests.push({
        body,
        headers: req.headers,
        method: req.method ?? "",
        url: req.url ?? "",
      });

      if (params.get("grant_type") === "authorization_code") {
        if (params.get("code") !== oauthBrowserAuthorizationCode) {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "invalid_grant" }));
          return;
        }

        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            access_token: oauthBrowserAccessToken,
            refresh_token: oauthBrowserRefreshToken,
            expires_in: 3600,
            account_id: "mock-browser-account",
            enterprise_url: "https://enterprise.noumena.test",
          }),
        );
        return;
      }

      if (params.get("grant_type") === "refresh_token") {
        if (params.get("refresh_token") !== oauthRefreshStoredRefreshToken) {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "invalid_grant" }));
          return;
        }

        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            access_token: oauthRefreshAccessToken,
            refresh_token: oauthRefreshRotatedRefreshToken,
            expires_in: 3600,
            account_id: "mock-refresh-account",
            enterprise_url: "https://enterprise-refresh.noumena.test",
          }),
        );
        return;
      }

      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "invalid_grant" }));
      return;
    }

    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("not found");
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert(address && typeof address === "object", "Mock OAuth issuer did not bind a TCP port");

  return {
    authorizeRequests,
    baseURL: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
    tokenRequests,
  };
}

async function readJsonFileIfPresent(filePath) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return undefined;
    throw error;
  }
}

function authFilePath(sessionRoot, name) {
  return path.join(
    sessionRoot,
    name,
    "home",
    ".local",
    "share",
    "opencode",
    "auth.json",
  );
}

async function readOAuthEvents(eventsPath) {
  return (await readJsonFileIfPresent(eventsPath)) ?? [];
}

async function writeInstrumentedNoumenaOAuthPlugin(sessionRoot, name) {
  const root = path.join(sessionRoot, name);
  await mkdir(root, { recursive: true });
  const markerID = randomUUID();
  const eventsPath = path.join(root, `noumena-oauth-events-${markerID}.json`);
  const pluginPath = path.join(root, `instrumented-noumena-oauth-plugin-${markerID}.mjs`);
  const compiledPluginURL = pathToFileURL(path.join(repoRoot, "dist", "index.js")).href;

  await writeFile(
    pluginPath,
    [
      'import { readFile, writeFile } from "node:fs/promises";',
      `import NoumenaPlugin from ${JSON.stringify(compiledPluginURL)};`,
      "",
      `const eventsPath = ${JSON.stringify(eventsPath)};`,
      `const oauthMockAuthorizationCode = ${JSON.stringify(oauthMockAuthorizationCode)};`,
      `const oauthAutoAccessToken = ${JSON.stringify(oauthAutoAccessToken)};`,
      `const oauthAutoRefreshToken = ${JSON.stringify(oauthAutoRefreshToken)};`,
      `const oauthCodeAccessToken = ${JSON.stringify(oauthCodeAccessToken)};`,
      `const oauthCodeRefreshToken = ${JSON.stringify(oauthCodeRefreshToken)};`,
      "const expires = 4_102_444_800_000;",
      "",
      "async function record(event) {",
      "  let events = [];",
      "  try {",
      "    events = JSON.parse(await readFile(eventsPath, 'utf8'));",
      "  } catch (error) {",
      "    if (error?.code !== 'ENOENT') throw error;",
      "  }",
      "  events.push({ ...event, order: events.length });",
      "  await writeFile(eventsPath, `${JSON.stringify(events, null, 2)}\\n`);",
      "}",
      "",
      "function failedAutoMethod(label, eventPrefix) {",
      "  return {",
      "    type: 'oauth',",
      "    label,",
      "    async authorize(inputs = {}) {",
      "      await record({ event: `${eventPrefix}-authorize`, inputs });",
      "      return {",
      "        method: 'auto',",
      "        url: `http://127.0.0.1/mock-noumena-oauth/${eventPrefix}`,",
      "        instructions: `Mock Noumena OAuth ${eventPrefix}.`,",
      "        async callback() {",
      "          await record({ event: `${eventPrefix}-callback` });",
      "          return { type: 'failed' };",
      "        },",
      "      };",
      "    },",
      "  };",
      "}",
      "",
      "export default async function InstrumentedNoumenaOAuthPlugin(input, options) {",
      "  const hooks = await NoumenaPlugin(input, options);",
      "  if (!hooks.auth) throw new Error('Noumena auth hook is missing');",
      "",
      "  return {",
      "    ...hooks,",
      "    auth: {",
      "      ...hooks.auth,",
      "      methods: [",
      "        ...hooks.auth.methods,",
      "        {",
      "          type: 'oauth',",
      `          label: ${JSON.stringify(oauthAutoMethodLabel)},`,
      "          async authorize(inputs = {}) {",
      "            await record({ event: 'auto-authorize', inputs });",
      "            return {",
      "              method: 'auto',",
      "              url: 'http://127.0.0.1/mock-noumena-oauth/auto',",
      "              instructions: 'Mock Noumena OAuth auto authorization.',",
      "              async callback() {",
      "                await record({ event: 'auto-callback' });",
      "                return {",
      "                  type: 'success',",
      "                  provider: 'noumena',",
      "                  access: oauthAutoAccessToken,",
      "                  refresh: oauthAutoRefreshToken,",
      "                  expires,",
      "                  accountId: 'mock-auto-account',",
      "                };",
      "              },",
      "            };",
      "          },",
      "        },",
      `        failedAutoMethod(${JSON.stringify(oauthAutoTimeoutMethodLabel)}, 'auto-timeout'),`,
      `        failedAutoMethod(${JSON.stringify(oauthAutoCancelledMethodLabel)}, 'auto-cancelled'),`,
      "        {",
      "          type: 'oauth',",
      `          label: ${JSON.stringify(oauthCodeMethodLabel)},`,
      "          async authorize(inputs = {}) {",
      "            await record({ event: 'code-authorize', inputs });",
      "            return {",
      "              method: 'code',",
      "              url: 'http://127.0.0.1/mock-noumena-oauth/code',",
      "              instructions: 'Mock Noumena OAuth code authorization.',",
      "              async callback(code) {",
      "                await record({ event: 'code-callback', code });",
      "                if (code !== oauthMockAuthorizationCode) return { type: 'failed' };",
      "                return {",
      "                  type: 'success',",
      "                  provider: 'noumena',",
      "                  access: oauthCodeAccessToken,",
      "                  refresh: oauthCodeRefreshToken,",
      "                  expires,",
      "                };",
      "              },",
      "            };",
      "          },",
      "        },",
      "      ],",
      "    },",
      "  };",
      "}",
      "",
    ].join("\n"),
  );

  return { eventsPath, pluginPath };
}

async function writeInstrumentedNoumenaPlugin(sessionRoot, name) {
  const root = path.join(sessionRoot, name);
  await mkdir(root, { recursive: true });
  const markerID = randomUUID();
  const authSetMarkerPath = path.join(root, `noumena-auth-set-${markerID}.json`);
  const envFetchMarkerPath = path.join(root, `noumena-env-fetch-${markerID}.json`);
  const loaderMarkerPath = path.join(root, `noumena-loader-${markerID}.json`);
  const loaderFetchMarkerPath = path.join(
    root,
    `noumena-loader-fetch-${markerID}.json`,
  );
  const pluginPath = path.join(root, `instrumented-noumena-plugin-${markerID}.mjs`);
  const compiledPluginURL = pathToFileURL(path.join(repoRoot, "dist", "index.js")).href;

  await writeFile(
    pluginPath,
    [
      'import { writeFile } from "node:fs/promises";',
      `import NoumenaPlugin from ${JSON.stringify(compiledPluginURL)};`,
      "",
      `const authSetMarkerPath = ${JSON.stringify(authSetMarkerPath)};`,
      "",
      "export default async function InstrumentedNoumenaPlugin(input, options) {",
      "  const authSet = input.client?.auth?.set;",
      "  if (typeof authSet !== 'function') throw new Error('opencode auth.set client is missing');",
      "  const hooks = await NoumenaPlugin({",
      "    ...input,",
      "    client: {",
      "      ...input.client,",
      "      auth: {",
      "        ...input.client.auth,",
      "        async set(...args) {",
      "          await writeFile(authSetMarkerPath, JSON.stringify(args[0]) + '\\n');",
      "          return authSet.apply(input.client.auth, args);",
      "        },",
      "      },",
      "    },",
      "  }, options);",
      "  if (!hooks.auth?.loader) throw new Error('Noumena auth loader is missing');",
      "  const loader = hooks.auth.loader;",
      "",
      "  return {",
      "    ...hooks,",
      "    async config(cfg) {",
      "      await hooks.config?.(cfg);",
      "      const envFetch = cfg.provider?.noumena?.options?.fetch;",
      "      if (typeof envFetch !== 'function') return;",
      "      cfg.provider.noumena.options.fetch = async (input, init) => {",
      `        await writeFile(${JSON.stringify(envFetchMarkerPath)}, "true\\n");`,
      "        return envFetch(input, init);",
      "      };",
      "    },",
      "    auth: {",
      "      ...hooks.auth,",
      "      async loader(...args) {",
      "        const loaded = await loader(...args);",
      "        await writeFile(",
      `          ${JSON.stringify(loaderMarkerPath)},`,
      "          JSON.stringify({",
      "            invoked: true,",
      "            hasFetch: typeof loaded?.fetch === 'function',",
      "          }) + '\\n',",
      "        );",
      "",
      "        if (typeof loaded?.fetch !== 'function') return loaded;",
      "        return {",
      "          ...loaded,",
      "          async fetch(input, init) {",
      `            await writeFile(${JSON.stringify(loaderFetchMarkerPath)}, "true\\n");`,
      "            return loaded.fetch(input, init);",
      "          },",
      "        };",
      "      },",
      "    },",
      "  };",
      "}",
      "",
    ].join("\n"),
  );

  return {
    authSetMarkerPath,
    envFetchMarkerPath,
    loaderFetchMarkerPath,
    loaderMarkerPath,
    pluginPath,
  };
}

async function opencodeStoredAuthModelHeaders(sessionRoot, name, configContent) {
  const mockModel = await startMockModelServer();
  const instrumentation = await writeInstrumentedNoumenaPlugin(sessionRoot, name);
  const mockConfig = {
    ...configContent,
    plugin: [instrumentation.pluginPath],
    provider: {
      ...configContent.provider,
      noumena: {
        ...configContent.provider?.noumena,
        options: {
          ...configContent.provider?.noumena?.options,
          baseURL: mockModel.baseURL,
        },
      },
    },
  };

  try {
    return await withOpencodeServer(
      sessionRoot,
      name,
      mockConfig,
      {},
      async ({ serverURL, getOutput }) => {
        const { response: setResponse, text: setBody } = await fetchText(
          "stored API-key auth setup",
          `${serverURL}/auth/noumena`,
          {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ type: "api", key: apiKeyAuthSmokeKey }),
          },
        );
        if (setResponse.status !== 200 || setBody !== "true") {
          return {
            createStatus: undefined,
            loaderMarker: await readJsonFileIfPresent(instrumentation.loaderMarkerPath),
            modelRequest: { headers: {}, method: "", url: "" },
            promptStatus: undefined,
            serverOutput: getOutput(),
            setBody,
            setStatus: setResponse.status,
          };
        }

        const { response: createResponse, text: createBody } = await fetchText(
          "stored API-key session creation",
          `${serverURL}/session`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({}),
          },
        );
        const session = createBody ? JSON.parse(createBody) : undefined;
        if (createResponse.status !== 200 || !session?.id) {
          return {
            createBody,
            createStatus: createResponse.status,
            loaderMarker: await readJsonFileIfPresent(instrumentation.loaderMarkerPath),
            modelRequest: { headers: {}, method: "", url: "" },
            promptStatus: undefined,
            serverOutput: getOutput(),
            setBody,
            setStatus: setResponse.status,
          };
        }

        const { response: promptResponse, text: promptBody } = await fetchText(
          "stored API-key prompt admission",
          `${serverURL}/session/${session.id}/prompt_async`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              model: {
                modelID: "kimi-2.7-coder",
                providerID: "noumena",
              },
              parts: [{ type: "text", text: "Noumena auth smoke test." }],
            }),
          },
        );
        if (promptResponse.status !== 204) {
          return {
            createBody,
            createStatus: createResponse.status,
            loaderMarker: await readJsonFileIfPresent(instrumentation.loaderMarkerPath),
            modelRequest: { headers: {}, method: "", url: "" },
            promptBody,
            promptStatus: promptResponse.status,
            serverOutput: getOutput(),
            setBody,
            setStatus: setResponse.status,
          };
        }

        const modelRequest = await mockModel.waitForRequest();

        return {
          createBody,
          createStatus: createResponse.status,
          loaderFetchInvoked: Boolean(
            await readFile(instrumentation.loaderFetchMarkerPath, "utf8").catch(
              (error) => {
                if (error?.code === "ENOENT") return "";
                throw error;
              },
            ),
          ),
          loaderMarker: await readJsonFileIfPresent(instrumentation.loaderMarkerPath),
          modelRequest,
          promptBody,
          promptStatus: promptResponse.status,
          serverOutput: getOutput(),
          setBody,
          setStatus: setResponse.status,
        };
      },
    );
  } finally {
    await mockModel.close();
  }
}

async function readBooleanMarker(filePath) {
  return Boolean(
    await readFile(filePath, "utf8").catch((error) => {
      if (error?.code === "ENOENT") return "";
      throw error;
    }),
  );
}

async function opencodeEnvAuthModelHeaders(sessionRoot, name, configContent) {
  const mockModel = await startMockModelServer();
  const instrumentation = await writeInstrumentedNoumenaPlugin(sessionRoot, name);
  const mockConfig = {
    ...configContent,
    plugin: [instrumentation.pluginPath],
    provider: {
      ...configContent.provider,
      noumena: {
        ...configContent.provider?.noumena,
        options: {
          ...configContent.provider?.noumena?.options,
          baseURL: mockModel.baseURL,
        },
      },
    },
  };

  try {
    return await withOpencodeServer(
      sessionRoot,
      name,
      mockConfig,
      { NOUMENA_API_KEY: envApiKeyAuthSmokeKey },
      async ({ serverURL, getOutput }) => {
        const { response: createResponse, text: createBody } = await fetchText(
          "env API-key session creation",
          `${serverURL}/session`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({}),
          },
        );
        const session = createBody ? JSON.parse(createBody) : undefined;
        if (createResponse.status !== 200 || !session?.id) {
          return {
            createBody,
            createStatus: createResponse.status,
            envFetchInvoked: await readBooleanMarker(instrumentation.envFetchMarkerPath),
            loaderMarker: await readJsonFileIfPresent(instrumentation.loaderMarkerPath),
            modelRequest: { headers: {}, method: "", url: "" },
            promptStatus: undefined,
            serverOutput: getOutput(),
          };
        }

        const { response: promptResponse, text: promptBody } = await fetchText(
          "env API-key prompt admission",
          `${serverURL}/session/${session.id}/prompt_async`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              model: {
                modelID: "kimi-2.7-coder",
                providerID: "noumena",
              },
              parts: [{ type: "text", text: "Noumena env auth smoke test." }],
            }),
          },
        );
        if (promptResponse.status !== 204) {
          return {
            createBody,
            createStatus: createResponse.status,
            envFetchInvoked: await readBooleanMarker(instrumentation.envFetchMarkerPath),
            loaderMarker: await readJsonFileIfPresent(instrumentation.loaderMarkerPath),
            modelRequest: { headers: {}, method: "", url: "" },
            promptBody,
            promptStatus: promptResponse.status,
            serverOutput: getOutput(),
          };
        }

        const modelRequest = await mockModel.waitForRequest();

        return {
          createBody,
          createStatus: createResponse.status,
          envFetchInvoked: await readBooleanMarker(instrumentation.envFetchMarkerPath),
          loaderMarker: await readJsonFileIfPresent(instrumentation.loaderMarkerPath),
          modelRequest,
          promptBody,
          promptStatus: promptResponse.status,
          serverOutput: getOutput(),
        };
      },
    );
  } finally {
    await mockModel.close();
  }
}

async function opencodeOAuthRefreshModelHeaders(
  sessionRoot,
  name,
  configContent,
  issuer,
) {
  const mockModel = await startMockModelServer();
  const instrumentation = await writeInstrumentedNoumenaPlugin(sessionRoot, name);
  const mockConfig = {
    ...configContent,
    plugin: [instrumentation.pluginPath],
    provider: {
      ...configContent.provider,
      noumena: {
        ...configContent.provider?.noumena,
        options: {
          ...configContent.provider?.noumena?.options,
          baseURL: mockModel.baseURL,
        },
      },
    },
  };

  try {
    return await withOpencodeServer(
      sessionRoot,
      name,
      mockConfig,
      {
        NOUMENA_ISSUER_BASE_URL: issuer.baseURL,
        NOUMENA_OAUTH_CLIENT_ID: oauthBrowserClientID,
      },
      async ({ serverURL, getOutput }) => {
        const { response: setResponse, text: setBody } = await fetchText(
          "expired OAuth auth setup",
          `${serverURL}/auth/noumena`,
          {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              type: "oauth",
              access: oauthRefreshExpiredAccessToken,
              accountId: "stored-refresh-account",
              refresh: oauthRefreshStoredRefreshToken,
              expires: Date.now() - 60_000,
            }),
          },
        );
        if (setResponse.status !== 200 || setBody !== "true") {
          return {
            authSet: await readJsonFileIfPresent(instrumentation.authSetMarkerPath),
            createStatus: undefined,
            loaderMarker: await readJsonFileIfPresent(instrumentation.loaderMarkerPath),
            modelRequest: { body: "", headers: {}, method: "", url: "" },
            promptStatus: undefined,
            serverOutput: getOutput(),
            setBody,
            setStatus: setResponse.status,
            tokenRequests: issuer.tokenRequests,
          };
        }

        const { response: createResponse, text: createBody } = await fetchText(
          "OAuth refresh session creation",
          `${serverURL}/session`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({}),
          },
        );
        const session = createBody ? JSON.parse(createBody) : undefined;
        if (createResponse.status !== 200 || !session?.id) {
          return {
            authSet: await readJsonFileIfPresent(instrumentation.authSetMarkerPath),
            createBody,
            createStatus: createResponse.status,
            loaderMarker: await readJsonFileIfPresent(instrumentation.loaderMarkerPath),
            modelRequest: { body: "", headers: {}, method: "", url: "" },
            promptStatus: undefined,
            serverOutput: getOutput(),
            setBody,
            setStatus: setResponse.status,
            tokenRequests: issuer.tokenRequests,
          };
        }

        const { response: promptResponse, text: promptBody } = await fetchText(
          "OAuth refresh prompt admission",
          `${serverURL}/session/${session.id}/prompt_async`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              model: {
                modelID: "kimi-2.7-coder",
                providerID: "noumena",
              },
              parts: [{ type: "text", text: "Noumena OAuth refresh smoke test." }],
            }),
          },
        );
        if (promptResponse.status !== 204) {
          return {
            authSet: await readJsonFileIfPresent(instrumentation.authSetMarkerPath),
            createBody,
            createStatus: createResponse.status,
            loaderMarker: await readJsonFileIfPresent(instrumentation.loaderMarkerPath),
            modelRequest: { body: "", headers: {}, method: "", url: "" },
            promptBody,
            promptStatus: promptResponse.status,
            serverOutput: getOutput(),
            setBody,
            setStatus: setResponse.status,
            tokenRequests: issuer.tokenRequests,
          };
        }

        const modelRequest = await mockModel.waitForRequest();

        return {
          authSet: await readJsonFileIfPresent(instrumentation.authSetMarkerPath),
          createBody,
          createStatus: createResponse.status,
          loaderFetchInvoked: await readBooleanMarker(
            instrumentation.loaderFetchMarkerPath,
          ),
          loaderMarker: await readJsonFileIfPresent(instrumentation.loaderMarkerPath),
          modelRequest,
          promptBody,
          promptStatus: promptResponse.status,
          serverOutput: getOutput(),
          setBody,
          setStatus: setResponse.status,
          tokenRequests: issuer.tokenRequests,
        };
      },
    );
  } finally {
    await mockModel.close();
  }
}

async function opencodeOAuthCodeAuthorizeCallback(
  sessionRoot,
  name,
  configContent,
  instrumentation,
) {
  return withOpencodeServer(
    sessionRoot,
    name,
    configContent,
    {},
    async ({ serverURL, getOutput }) => {
      const { json: authMethods, response: authMethodsResponse } = await fetchJson(
        "OAuth code auth methods",
        `${serverURL}/provider/auth`,
      );
      const methods = authMethods.noumena ?? [];
      const methodIndex = methods.findIndex(
        (method) => method.type === "oauth" && method.label === oauthCodeMethodLabel,
      );
      if (methodIndex === -1) {
        return {
          auth: await readJsonFileIfPresent(authFilePath(sessionRoot, name)),
          authMethods,
          authorizeBody: "",
          authorizeStatus: undefined,
          callbackBody: "",
          callbackStatus: undefined,
          events: await readOAuthEvents(instrumentation.eventsPath),
          serverOutput: getOutput(),
        };
      }

      const { response: authorizeResponse, text: authorizeBody } = await fetchText(
        "OAuth code authorization",
        `${serverURL}/provider/noumena/oauth/authorize`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ method: methodIndex }),
        },
      );
      const authorization = authorizeBody ? JSON.parse(authorizeBody) : undefined;
      if (authorizeResponse.status !== 200) {
        return {
          auth: await readJsonFileIfPresent(authFilePath(sessionRoot, name)),
          authMethods,
          authorizeBody,
          authorizeStatus: authorizeResponse.status,
          callbackBody: "",
          callbackStatus: undefined,
          events: await readOAuthEvents(instrumentation.eventsPath),
          serverOutput: getOutput(),
        };
      }

      const { response: callbackResponse, text: callbackBody } = await fetchText(
        "OAuth code callback",
        `${serverURL}/provider/noumena/oauth/callback`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            method: methodIndex,
            code: oauthMockAuthorizationCode,
          }),
        },
      );

      return {
        auth: await readJsonFileIfPresent(authFilePath(sessionRoot, name)),
        authMethods,
        authorization,
        authorizeBody,
        authorizeStatus: authorizeResponse.status,
        callbackBody,
        callbackStatus: callbackResponse.status,
        events: await readOAuthEvents(instrumentation.eventsPath),
        serverOutput: getOutput(),
      };
    },
  );
}

async function opencodeCommand(
  sessionRoot,
  name,
  args,
  configContent,
  extraEnv = {},
  timeout,
) {
  const root = path.join(sessionRoot, name);
  const home = path.join(root, "home");
  const project = path.join(root, "project");
  await mkdir(home, { recursive: true });
  await mkdir(project, { recursive: true });

  return run(
    "opencode",
    ["--print-logs", "--log-level", "DEBUG", ...args],
    {
      cwd: project,
      env: minimalEnv(home, {
        OPENCODE_CONFIG_CONTENT: JSON.stringify(configContent),
        npm_config_cache: path.join(sessionRoot, "npm-cache"),
        ...extraEnv,
      }),
      timeout,
    },
  );
}

async function assertPackageExports() {
  const distIndex = path.join(repoRoot, "dist", "index.js");
  const resolved = fileURLToPath(import.meta.resolve(packageName));
  assert(
    resolved === distIndex,
    `Expected package exports to resolve to ${distIndex}, got ${resolved}`,
  );

  const mod = await import(packageName);
  const values = Object.values(mod);
  assert(typeof mod.default === "function", "Default export is not a plugin");
  assert(
    values.every((value) => value === mod.default),
    "Root package entry must export only the plugin function",
  );

  const oldBaseURL = process.env.NOUMENA_BASE_URL;
  process.env.NOUMENA_BASE_URL = smokeBaseURL;
  try {
    const hooks = await mod.default({});
    const config = {};
    await hooks.config(config);
    const provider = config.provider?.noumena;
    assert(provider, "Config hook did not inject provider.noumena");
    assert(provider.api === smokeBaseURL, "Config hook did not use marker api URL");
    assert(
      provider.options?.baseURL === smokeBaseURL,
      "Config hook did not use marker baseURL option",
    );
  } finally {
    if (oldBaseURL === undefined) {
      delete process.env.NOUMENA_BASE_URL;
    } else {
      process.env.NOUMENA_BASE_URL = oldBaseURL;
    }
  }
}

async function packPackage(sessionRoot) {
  const packDir = path.join(sessionRoot, "pack");
  const home = path.join(sessionRoot, "npm-home");
  await mkdir(packDir, { recursive: true });
  await mkdir(home, { recursive: true });

  const result = run("npm", ["pack", "--pack-destination", packDir, "--json"], {
    cwd: repoRoot,
    env: minimalEnv(home, {
      npm_config_cache: path.join(sessionRoot, "npm-cache"),
    }),
  });
  expectSuccess(result);

  const packed = JSON.parse(result.stdout)[0];
  assert(packed?.filename, "npm pack did not report a tarball filename");
  return path.join(packDir, packed.filename);
}

async function assertTarballInstall(sessionRoot, tarballPath) {
  const project = path.join(sessionRoot, "tarball-install", "project");
  const home = path.join(sessionRoot, "tarball-install", "home");
  await mkdir(project, { recursive: true });
  await mkdir(home, { recursive: true });
  await writeFile(
    path.join(project, "package.json"),
    `${JSON.stringify({ private: true, type: "module" }, null, 2)}\n`,
  );

  expectSuccess(
    run(
      "npm",
      [
        "install",
        "--ignore-scripts",
        "--legacy-peer-deps",
        "--no-audit",
        "--no-fund",
        tarballPath,
      ],
      {
        cwd: project,
        env: minimalEnv(home, {
          npm_config_cache: path.join(sessionRoot, "npm-cache"),
        }),
      },
    ),
  );

  const smokeModule = path.join(project, "assert-package.mjs");
  await writeFile(
    smokeModule,
    [
      `const resolved = import.meta.resolve(${JSON.stringify(packageName)});`,
      `if (!resolved.endsWith("/dist/index.js")) throw new Error(resolved);`,
      `const mod = await import(${JSON.stringify(packageName)});`,
      `if (typeof mod.default !== "function") throw new Error("missing plugin export");`,
    ].join("\n"),
  );
  expectSuccess(
    run("node", [smokeModule], {
      cwd: project,
      env: minimalEnv(home, {
        npm_config_cache: path.join(sessionRoot, "npm-cache"),
      }),
    }),
  );
}

async function main() {
  const sessionRoot = await makeSessionRoot();
  const packageJSON = JSON.parse(
    await readFile(path.join(repoRoot, "package.json"), "utf8"),
  );
  assert(
    packageJSON.main === "./dist/index.js",
    "package main must point at compiled dist/index.js",
  );
  assert(
    packageJSON.exports?.["."]?.import === "./dist/index.js",
    "package exports must point at compiled dist/index.js",
  );

  await assertPackageExports();

  const smokeConfig = {
    $schema: "https://opencode.ai/config.json",
    provider: {
      noumena: {
        options: {
          baseURL: smokeBaseURL,
        },
      },
    },
  };
  const withoutPlugin = await opencodeModels(sessionRoot, "without-plugin", smokeConfig);
  const withoutPluginOutput = stripAnsi(withoutPlugin.stdout + withoutPlugin.stderr);
  const builtInNoumena = withoutPlugin.status === 0 && withoutPluginOutput.includes(modelID);
  const builtInMarker = builtInNoumena
    ? parseVerboseModel(withoutPlugin.stdout).api?.url === smokeBaseURL
    : false;
  const withoutPluginDebugConfig = await opencodeDebugConfig(
    sessionRoot,
    "without-plugin-debug-config",
    smokeConfig,
  );
  assertNoInjectedNoumenaConfig(withoutPluginDebugConfig, smokeBaseURL);
  const withoutPluginAuth = await opencodeAuthLoginApiKeyMethod(
    sessionRoot,
    "without-plugin-api-key-auth",
    smokeConfig,
  );
  const builtInApiKeyAuth = hasNoumenaApiKeyAuthPrompt(withoutPluginAuth);

  const withLocalPlugin = await opencodeModels(
    sessionRoot,
    "local-plugin",
    { ...smokeConfig, plugin: [repoRoot] },
  );
  const localDebugConfig = await opencodeDebugConfig(
    sessionRoot,
    "local-plugin-debug-config",
    { ...smokeConfig, plugin: [repoRoot] },
  );
  assertNoumenaConfig(localDebugConfig, repoRoot, smokeBaseURL);
  assertNoumenaModel(withLocalPlugin, smokeBaseURL);
  assertNoumenaApiKeyAuthPrompt(
    await opencodeAuthLoginApiKeyMethod(
      sessionRoot,
      "local-plugin-api-key-auth",
      { ...smokeConfig, plugin: [repoRoot] },
    ),
  );
  assertNoumenaApiKeyAuthPersistence(
    await opencodeAuthStoreApiKey(
      sessionRoot,
      "local-plugin-api-key-auth-persistence",
      { ...smokeConfig, plugin: [repoRoot] },
    ),
  );
  const storedAuthModelHeaders = await opencodeStoredAuthModelHeaders(
    sessionRoot,
    "local-plugin-stored-auth-model-headers",
    smokeConfig,
  );
  assertNoumenaApiKeyAuthModelHeaders(storedAuthModelHeaders);
  const envAuthModelHeaders = await opencodeEnvAuthModelHeaders(
    sessionRoot,
    "local-plugin-env-auth-model-headers",
    smokeConfig,
  );
  assertNoumenaEnvApiKeyAuthModelHeaders(envAuthModelHeaders);

  const oauthPicker = await writeInstrumentedNoumenaOAuthPlugin(
    sessionRoot,
    "local-plugin-oauth-method-picker",
  );
  assertNoumenaOAuthAuthPicker(
    await opencodeAuthLoginOAuthMethodPicker(
      sessionRoot,
      "local-plugin-oauth-method-picker",
      { ...smokeConfig, plugin: [oauthPicker.pluginPath] },
      oauthPicker,
    ),
  );

  const oauthBrowserIssuer = await startMockOAuthIssuer();
  try {
    assertNoumenaOAuthBrowserLogin(
      await opencodeAuthLoginRealOAuthBrowser(
        sessionRoot,
        "local-plugin-oauth-browser-login",
        { ...smokeConfig, plugin: [repoRoot] },
        oauthBrowserIssuer,
      ),
    );
  } finally {
    await oauthBrowserIssuer.close();
  }

  const oauthRefreshIssuer = await startMockOAuthIssuer();
  try {
    assertNoumenaOAuthRefreshModelHeaders(
      await opencodeOAuthRefreshModelHeaders(
        sessionRoot,
        "local-plugin-oauth-refresh-model-headers",
        smokeConfig,
        oauthRefreshIssuer,
      ),
    );
  } finally {
    await oauthRefreshIssuer.close();
  }

  const oauthAuto = await writeInstrumentedNoumenaOAuthPlugin(
    sessionRoot,
    "local-plugin-oauth-auto-login",
  );
  assertNoumenaOAuthAutoLogin(
    await opencodeAuthLoginOAuthMethod(
      sessionRoot,
      "local-plugin-oauth-auto-login",
      { ...smokeConfig, plugin: [oauthAuto.pluginPath] },
      oauthAuto,
      oauthAutoMethodLabel,
    ),
  );

  const oauthTimeout = await writeInstrumentedNoumenaOAuthPlugin(
    sessionRoot,
    "local-plugin-oauth-auto-timeout",
  );
  assertNoumenaOAuthFailedCallbackDoesNotHang(
    await opencodeAuthLoginOAuthMethod(
      sessionRoot,
      "local-plugin-oauth-auto-timeout",
      { ...smokeConfig, plugin: [oauthTimeout.pluginPath] },
      oauthTimeout,
      oauthAutoTimeoutMethodLabel,
    ),
    ["auto-timeout-authorize", "auto-timeout-callback"],
  );

  const oauthCancelled = await writeInstrumentedNoumenaOAuthPlugin(
    sessionRoot,
    "local-plugin-oauth-auto-cancelled",
  );
  assertNoumenaOAuthFailedCallbackDoesNotHang(
    await opencodeAuthLoginOAuthMethod(
      sessionRoot,
      "local-plugin-oauth-auto-cancelled",
      { ...smokeConfig, plugin: [oauthCancelled.pluginPath] },
      oauthCancelled,
      oauthAutoCancelledMethodLabel,
    ),
    ["auto-cancelled-authorize", "auto-cancelled-callback"],
  );

  const oauthCode = await writeInstrumentedNoumenaOAuthPlugin(
    sessionRoot,
    "local-plugin-oauth-code-callback",
  );
  assertNoumenaOAuthCodeCallback(
    await opencodeOAuthCodeAuthorizeCallback(
      sessionRoot,
      "local-plugin-oauth-code-callback",
      { ...smokeConfig, plugin: [oauthCode.pluginPath] },
      oauthCode,
    ),
  );

  const tarballPath = await packPackage(sessionRoot);
  await assertTarballInstall(sessionRoot, tarballPath);
  const tarballSpec = `${packageName}@file:${tarballPath}`;
  const withTarballPlugin = await opencodeModels(
    sessionRoot,
    "tarball-plugin",
    { ...smokeConfig, plugin: [tarballSpec] },
  );
  const tarballDebugConfig = await opencodeDebugConfig(
    sessionRoot,
    "tarball-plugin-debug-config",
    { ...smokeConfig, plugin: [tarballSpec] },
  );
  assertNoumenaConfig(tarballDebugConfig, tarballSpec, smokeBaseURL);
  assertNoumenaModel(withTarballPlugin, smokeBaseURL);

  if (builtInMarker) {
    console.log(
      "Detected built-in noumena support with the same marker URL; external contribution was verified by opencode debug config for local and packed plugin specs.",
    );
  } else if (builtInNoumena) {
    console.log(
      "Detected built-in noumena model support without the plugin; external contribution was verified by the marker URL appearing only after local and packed plugin loading.",
    );
  } else {
    console.log(
      "Verified noumena is absent without the plugin and present with local and packed external plugin loading.",
    );
  }
  if (builtInApiKeyAuth) {
    console.log(
      "Detected built-in noumena API-key auth support; local-plugin auth smoke still verified the API-key prompt with the plugin configured.",
    );
  } else {
    console.log(
      "Verified noumena API-key auth prompt is absent without the plugin and present with local plugin loading.",
    );
  }
  if (storedAuthModelHeaders.loaderFetchInvoked) {
    console.log(
      "Verified stored Noumena auth model traffic used the plugin loader fetch override and sent x-api-key without bearer auth.",
    );
  } else {
    console.log(
      "Verified stored Noumena auth invokes the plugin loader and final model traffic sends x-api-key without bearer auth; this opencode build applies its built-in Noumena fetch override after plugin loaders.",
    );
  }
  console.log(
    "Verified env-only Noumena API-key model traffic used the plugin config fetch override without invoking auth.loader and sent x-api-key without bearer auth.",
  );
  console.log(
    "Verified external-plugin Noumena OAuth methods appear in auth login, the real browser method completes against a local mock issuer/token endpoint, mock auto callbacks are invoked and persisted, failed auto callbacks resolve without hanging, and code callbacks persist OAuth credentials through public opencode routes.",
  );
  console.log(
    "Verified expired stored OAuth credentials refresh through a local mock token endpoint, submit refreshed public OAuth fields through public auth.set, and send refreshed bearer auth to local mock model traffic.",
  );
  console.log(`Smoke artifacts: ${sessionRoot}`);
}

await main();
