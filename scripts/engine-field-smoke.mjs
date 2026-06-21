import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const timeout = 120_000;
const secretEnvKeys = [
  "NOUMENA_API_KEY",
  "NOUMENA_BASE_URL",
  "NOUMENA_ISSUER_BASE_URL",
  "NOUMENA_OAUTH_CLIENT_ID",
  "NOUMENA_OAUTH_WEB_BASE_URL",
  "NPM_TOKEN",
  "NODE_AUTH_TOKEN",
];

function stripAnsi(value) {
  return value.replace(/\u001B\[[0-9;]*m/g, "");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function redactedOutput(result) {
  return stripAnsi([result.stdout, result.stderr].filter(Boolean).join("\n"));
}

function sanitizedEnv(home, extra = {}) {
  const env = {
    ...process.env,
    CI: "1",
    HOME: home,
    NO_COLOR: "1",
    NO_UPDATE_NOTIFIER: "1",
    OPENCODE_AUTH_CONTENT: "{}",
    OPENCODE_DISABLE_AUTOUPDATE: "1",
    OPENCODE_DISABLE_DEFAULT_PLUGINS: "1",
    OPENCODE_DISABLE_MODELS_FETCH: "1",
    OPENCODE_DISABLE_PROJECT_CONFIG: "1",
    XDG_CACHE_HOME: path.join(home, ".cache"),
    XDG_CONFIG_HOME: path.join(home, ".config"),
    XDG_DATA_HOME: path.join(home, ".local", "share"),
    XDG_STATE_HOME: path.join(home, ".local", "state"),
    npm_config_audit: "false",
    npm_config_engine_strict: "false",
    npm_config_fund: "false",
    npm_config_legacy_peer_deps: "true",
    npm_config_update_notifier: "false",
    ...extra,
  };

  for (const key of secretEnvKeys) {
    delete env[key];
  }

  return env;
}

function run(command, args, options) {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    encoding: "utf8",
    env: options.env,
    maxBuffer: 10 * 1024 * 1024,
    timeout: options.timeout ?? timeout,
  });

  return {
    command: [command, ...args].join(" "),
    error: result.error,
    signal: result.signal,
    status: result.status,
    stderr: result.stderr ?? "",
    stdout: result.stdout ?? "",
  };
}

function expectSuccess(result) {
  if (result.status === 0 && !result.error) return;

  throw new Error(
    [
      `Command failed: ${result.command}`,
      `status: ${result.status ?? "none"}`,
      result.signal ? `signal: ${result.signal}` : undefined,
      result.error ? `error: ${result.error.message}` : undefined,
      redactedOutput(result),
    ]
      .filter(Boolean)
      .join("\n"),
  );
}

function parseDebugConfig(result) {
  if (result.status !== 0 || result.error) return undefined;

  const clean = stripAnsi(result.stdout);
  const start = clean.indexOf("{");
  if (start < 0) return undefined;

  return JSON.parse(clean.slice(start));
}

function packageName(name) {
  return `opencode-engine-field-smoke-${name}`;
}

async function makeRoot() {
  if (process.env.OPENCODE_NOUMENA_ENGINE_ROOT) {
    const root = path.resolve(process.env.OPENCODE_NOUMENA_ENGINE_ROOT);
    await mkdir(root, { recursive: true });
    return root;
  }

  const agentsRoot = path.join(process.env.TMPDIR ?? "/tmp", "agents");
  await mkdir(agentsRoot, { recursive: true });
  return mkdtemp(path.join(agentsRoot, "opencode-noumena-engine-"));
}

async function writePluginPackage(root, fixture) {
  const name = packageName(fixture.name);
  const marker = `engine-field-smoke:${fixture.name}`;
  const fixtureRoot = path.join(root, "fixtures", fixture.name);
  const packRoot = path.join(root, "packs");
  const home = path.join(root, "npm-home", fixture.name);
  await mkdir(fixtureRoot, { recursive: true });
  await mkdir(packRoot, { recursive: true });
  await mkdir(home, { recursive: true });

  await writeFile(
    path.join(fixtureRoot, "package.json"),
    `${JSON.stringify(
      {
        name,
        version: "0.0.0",
        type: "module",
        main: "./index.mjs",
        exports: {
          ".": "./index.mjs",
        },
        engines: {
          opencode: fixture.range,
        },
      },
      null,
      2,
    )}\n`,
  );
  await writeFile(
    path.join(fixtureRoot, "index.mjs"),
    [
      "export default async function EngineFieldSmokePlugin() {",
      "  return {",
      "    config(cfg) {",
      `      cfg.username = ${JSON.stringify(marker)};`,
      "    },",
      "  };",
      "}",
      "",
    ].join("\n"),
  );

  const packResult = run("npm", ["pack", "--pack-destination", packRoot, "--json"], {
    cwd: fixtureRoot,
    env: sanitizedEnv(home, {
      npm_config_cache: path.join(root, "npm-cache"),
    }),
  });
  expectSuccess(packResult);
  const packed = JSON.parse(packResult.stdout)[0];
  assert(packed?.filename, "npm pack did not report a fixture tarball filename");

  const tarballPath = path.join(packRoot, packed.filename);
  return {
    marker,
    name,
    range: fixture.range,
    spec: `${name}@file:${tarballPath}`,
    tarballPath,
  };
}

async function loadPluginPackage(root, fixturePackage) {
  const testRoot = path.join(root, "load", fixturePackage.name);
  const home = path.join(testRoot, "home");
  const project = path.join(testRoot, "project");
  await mkdir(home, { recursive: true });
  await mkdir(project, { recursive: true });

  const result = run("opencode", ["--print-logs", "--log-level", "DEBUG", "debug", "config"], {
    cwd: project,
    env: sanitizedEnv(home, {
      OPENCODE_CONFIG_CONTENT: JSON.stringify({
        $schema: "https://opencode.ai/config.json",
        plugin: [fixturePackage.spec],
      }),
      npm_config_cache: path.join(root, "npm-cache"),
    }),
  });
  const config = parseDebugConfig(result);

  return {
    loaded: config?.username === fixturePackage.marker,
    output: redactedOutput(result),
    result,
  };
}

async function probeFixture(root, fixture) {
  const fixturePackage = await writePluginPackage(root, fixture);
  const loaded = await loadPluginPackage(root, fixturePackage);

  return {
    ...fixturePackage,
    ...loaded,
  };
}

const root = await makeRoot();
const versionHome = path.join(root, "version-home");
await mkdir(versionHome, { recursive: true });
const versionResult = run("opencode", ["--version"], {
  cwd: repoRoot,
  env: sanitizedEnv(versionHome, {
    npm_config_cache: path.join(root, "npm-cache"),
  }),
});
expectSuccess(versionResult);

const compatible = await probeFixture(root, {
  name: "compatible",
  range: ">=0.0.0-0",
});
assert(
  compatible.loaded,
  [
    "Expected the compatible engines.opencode fixture to load through public plugin config.",
    `range: ${compatible.range}`,
    compatible.output,
  ]
    .filter(Boolean)
    .join("\n"),
);

const incompatible = await probeFixture(root, {
  name: "incompatible",
  range: ">=999.0.0",
});

console.log(`opencode version: ${stripAnsi(versionResult.stdout).trim()}`);
console.log(`Compatible engines.opencode fixture loaded: ${compatible.loaded}`);
console.log(`Incompatible engines.opencode fixture loaded: ${incompatible.loaded}`);
if (incompatible.loaded) {
  console.log(
    "Observed plugin engines.opencode behavior: ignored for public tarball plugin loading.",
  );
} else {
  console.log(
    "Observed plugin engines.opencode behavior: incompatible public tarball plugin did not load.",
  );
  console.log(`Incompatible fixture status: ${incompatible.result.status ?? "none"}`);
}
console.log(`Engine-field smoke artifacts: ${root}`);
