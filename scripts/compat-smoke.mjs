import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const defaultVersion = process.env.OPENCODE_CLI_VERSION ?? "1.17.8";
const smokeTimeout = parsePositiveIntegerEnv(
  "OPENCODE_NOUMENA_COMPAT_SMOKE_TIMEOUT_MS",
  300_000,
);
const secretEnvKeys = [
  "NOUMENA_API_KEY",
  "NOUMENA_BASE_URL",
  "NOUMENA_ISSUER_BASE_URL",
  "NOUMENA_OAUTH_CLIENT_ID",
  "NOUMENA_OAUTH_WEB_BASE_URL",
  "NPM_TOKEN",
  "NODE_AUTH_TOKEN",
];

function parsePositiveIntegerEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;

  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(
      `${name} must be a positive integer, got ${JSON.stringify(raw)}`,
    );
  }

  return value;
}

function parseVersions() {
  const envVersions = process.env.OPENCODE_COMPAT_VERSIONS
    ?.split(/[\s,]+/)
    .filter(Boolean);
  const versions = process.argv.slice(2).filter(Boolean);

  if (versions.length > 0) return versions;
  if (envVersions && envVersions.length > 0) return envVersions;
  return [defaultVersion];
}

function safeName(value) {
  return value.replace(/[^A-Za-z0-9._-]+/g, "_");
}

function sanitizedEnv(extra = {}) {
  const env = {
    ...process.env,
    CI: "1",
    NO_COLOR: "1",
    npm_config_audit: "false",
    npm_config_fund: "false",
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
    maxBuffer: 30 * 1024 * 1024,
    timeout: options.timeout ?? 180_000,
  });

  if (result.status === 0 && !result.error) {
    return result;
  }

  throw new Error(
    [
      `Command failed: ${[command, ...args].join(" ")}`,
      `status: ${result.status ?? "none"}`,
      result.signal ? `signal: ${result.signal}` : undefined,
      result.error ? `error: ${result.error.message}` : undefined,
      result.stdout,
      result.stderr,
    ]
      .filter(Boolean)
      .join("\n"),
  );
}

async function makeRoot() {
  if (process.env.OPENCODE_NOUMENA_COMPAT_ROOT) {
    const root = path.resolve(process.env.OPENCODE_NOUMENA_COMPAT_ROOT);
    await mkdir(root, { recursive: true });
    return root;
  }

  const agentsRoot = path.join(process.env.TMPDIR ?? "/tmp", "agents");
  await mkdir(agentsRoot, { recursive: true });
  return mkdtemp(path.join(agentsRoot, "opencode-noumena-compat-"));
}

async function installOpencode(root, version) {
  const name = safeName(version);
  const prefix = path.join(root, "opencode", name);
  const home = path.join(root, "home", name);
  await mkdir(prefix, { recursive: true });
  await mkdir(home, { recursive: true });

  run(
    "npm",
    [
      "install",
      "--global",
      "--prefix",
      prefix,
      "--no-audit",
      "--no-fund",
      `opencode-ai@${version}`,
    ],
    {
      cwd: repoRoot,
      env: sanitizedEnv({
        HOME: home,
        npm_config_cache: path.join(root, "npm-cache"),
      }),
      timeout: 180_000,
    },
  );

  return { bin: path.join(prefix, "bin"), home, name, prefix };
}

async function cleanSuccessfulVersionArtifacts(root, installed) {
  await Promise.all([
    rm(installed.prefix, { recursive: true, force: true }),
    rm(installed.home, { recursive: true, force: true }),
    rm(path.join(root, "engine", installed.name), {
      recursive: true,
      force: true,
    }),
    rm(path.join(root, "smoke", installed.name), {
      recursive: true,
      force: true,
    }),
  ]);
}

async function runSmoke(root, version) {
  const installed = await installOpencode(root, version);
  const pathValue = [installed.bin, process.env.PATH ?? ""]
    .filter(Boolean)
    .join(path.delimiter);
  const env = sanitizedEnv({
    OPENCODE_NOUMENA_ENGINE_ROOT: path.join(root, "engine", installed.name),
    OPENCODE_NOUMENA_SMOKE_ROOT: path.join(root, "smoke", installed.name),
    PATH: pathValue,
    npm_config_cache: path.join(root, "npm-cache"),
  });
  const versionResult = run("opencode", ["--version"], {
    cwd: repoRoot,
    env,
  });

  console.log(
    `Testing opencode-ai@${version} with opencode ${versionResult.stdout.trim()}`,
  );
  try {
    run("node", ["scripts/smoke-test.mjs"], {
      cwd: repoRoot,
      env,
      timeout: smokeTimeout,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Compatibility smoke failed for opencode-ai@${version}: ${message}`,
    );
  }
  try {
    const engineResult = run("npm", ["run", "test:engines"], {
      cwd: repoRoot,
      env,
      timeout: 120_000,
    });
    if (engineResult.stdout) process.stdout.write(engineResult.stdout);
    if (engineResult.stderr) process.stderr.write(engineResult.stderr);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Engine-field smoke failed for opencode-ai@${version}: ${message}`,
    );
  }
  await cleanSuccessfulVersionArtifacts(root, installed);
}

const root = await makeRoot();
const versions = parseVersions();

run("npm", ["run", "build"], {
  cwd: repoRoot,
  env: sanitizedEnv({
    npm_config_cache: path.join(root, "npm-cache"),
  }),
  timeout: 180_000,
});

for (const version of versions) {
  await runSmoke(root, version);
}

console.log(`Compatibility smoke artifacts: ${root}`);
