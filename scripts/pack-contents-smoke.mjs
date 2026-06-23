import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const expectedFiles = new Set([
  "CHANGELOG.md",
  "LICENSE-APACHE",
  "LICENSE-MIT",
  "README.md",
  "dist/config.d.ts",
  "dist/config.js",
  "dist/headers.d.ts",
  "dist/headers.js",
  "dist/index.d.ts",
  "dist/index.js",
  "dist/oauth.d.ts",
  "dist/oauth.js",
  "dist/plugin.d.ts",
  "dist/plugin.js",
  "dist/provider.d.ts",
  "dist/provider.js",
  "package.json",
]);

const secretEnvKeys = [
  "NOUMENA_API_KEY",
  "NOUMENA_BASE_URL",
  "NOUMENA_ISSUER_BASE_URL",
  "NOUMENA_OAUTH_CLIENT_ID",
  "NOUMENA_OAUTH_WEB_BASE_URL",
  "NPM_TOKEN",
  "NODE_AUTH_TOKEN",
];

function sanitizedEnv() {
  const env = {
    ...process.env,
    CI: "1",
    NO_COLOR: "1",
    npm_config_audit: "false",
    npm_config_fund: "false",
    npm_config_loglevel: "error",
    npm_config_update_notifier: "false",
  };

  for (const key of secretEnvKeys) {
    delete env[key];
  }

  return env;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function runPackDryRun() {
  const result = spawnSync("npm", ["pack", "--dry-run", "--json"], {
    encoding: "utf8",
    env: sanitizedEnv(),
    maxBuffer: 10 * 1024 * 1024,
    timeout: 120_000,
  });

  if (result.status === 0 && !result.error) {
    return result.stdout;
  }

  throw new Error(
    [
      "Command failed: npm pack --dry-run --json",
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

function parsePackResult(stdout) {
  const parsed = JSON.parse(stdout);
  assert(Array.isArray(parsed), "npm pack --json did not return an array");
  assert(parsed.length === 1, `Expected one pack result, got ${parsed.length}`);
  return parsed[0];
}

const pack = parsePackResult(runPackDryRun());
const files = new Set(pack.files?.map((file) => file.path));

assert(files.size > 0, "npm pack did not report package files");

for (const file of expectedFiles) {
  assert(files.has(file), `Expected npm package to include ${file}`);
}

for (const file of files) {
  assert(expectedFiles.has(file), `Unexpected file in npm package: ${file}`);
}

const summary = `Package dry run verified ${files.size} files for ${pack.name}@${pack.version}: ${[
  ...files,
]
  .sort()
  .join(", ")}`;

console.log(summary);

if (process.env.OPENCODE_NOUMENA_PACK_SUMMARY_PATH) {
  writeFileSync(
    process.env.OPENCODE_NOUMENA_PACK_SUMMARY_PATH,
    `${summary}\n`,
    "utf8",
  );
}
