import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const passes = [];
const failures = [];

function recordPass(name, detail) {
  passes.push({ name, detail });
}

function recordFailure(name, detail) {
  failures.push({ name, detail });
}

function hasOwn(value, key) {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function normalizeWhitespace(value) {
  return value.replace(/\s+/gu, " ").trim();
}

async function readRepoText(relativePath) {
  return readFile(path.join(repoRoot, relativePath), "utf8");
}

function assertTextIncludes(text, needle, name, detail) {
  if (
    text.includes(needle) ||
    normalizeWhitespace(text).includes(normalizeWhitespace(needle))
  ) {
    recordPass(name, detail);
    return;
  }

  recordFailure(name, `Missing required text: ${needle}`);
}

async function auditPackageMetadata() {
  const packageJson = JSON.parse(await readRepoText("package.json"));

  if (packageJson.private === true) {
    recordPass("private guard", "package.json private is true");
  } else {
    recordFailure("private guard", "package.json private must remain true");
  }

  if (!hasOwn(packageJson.engines ?? {}, "opencode")) {
    recordPass("opencode engine", "package.json has no engines.opencode field");
  } else {
    recordFailure(
      "opencode engine",
      "Remove engines.opencode unless an intentional compatibility policy approves it",
    );
  }

  if (
    packageJson.scripts?.["release:audit"] ===
    "node scripts/release-readiness-audit.mjs"
  ) {
    recordPass("release audit script", "npm run release:audit is local-only");
  } else {
    recordFailure(
      "release audit script",
      "package.json must expose node scripts/release-readiness-audit.mjs as release:audit",
    );
  }
}

async function auditDocs() {
  const [readme, release, evidence] = await Promise.all([
    readRepoText("README.md"),
    readRepoText("docs/src/project/release.md"),
    readRepoText("docs/src/project/release-prep-evidence.md"),
  ]);

  assertTextIncludes(
    readme,
    "release-prep evidence packet",
    "README evidence packet",
    "README points release prep at the evidence packet",
  );
  assertTextIncludes(
    readme,
    "no publishing workflow is enabled yet",
    "README publish guard",
    "README says publishing is not enabled",
  );
  assertTextIncludes(
    release,
    "copyable PR body skeleton",
    "release skeleton docs",
    "release docs mention the PR body skeleton",
  );
  assertTextIncludes(
    release,
    "This repository intentionally has no tag-triggered publishing workflow yet.",
    "release publish guard",
    "release docs keep publish workflow disabled",
  );
  assertTextIncludes(
    evidence,
    "## Release-Prep PR Body Skeleton",
    "evidence skeleton heading",
    "release-prep evidence includes a copyable skeleton",
  );
  assertTextIncludes(
    evidence,
    "No-Secrets Review",
    "no-secrets evidence",
    "release-prep evidence includes no-secrets review wording",
  );
  assertTextIncludes(
    evidence,
    "mise exec -- npm run release:audit",
    "audit evidence row",
    "release-prep evidence records the local audit command",
  );
}

function stripYamlComments(text) {
  return text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n");
}

async function auditWorkflows() {
  const workflowsRoot = path.join(repoRoot, ".github", "workflows");
  const entries = await readdir(workflowsRoot, { withFileTypes: true });
  const workflowFiles = entries
    .filter((entry) => entry.isFile() && /\.ya?ml$/u.test(entry.name))
    .map((entry) => path.join(".github", "workflows", entry.name))
    .sort();

  if (workflowFiles.length === 0) {
    recordFailure("workflow audit", "Expected at least one workflow to audit");
    return;
  }

  const forbiddenWorkflowSignals = [
    {
      label: "npm publish command",
      pattern: /\bnpm\s+publish\b/iu,
    },
    {
      label: "pnpm publish command",
      pattern: /\bpnpm\s+publish\b/iu,
    },
    {
      label: "yarn npm publish command",
      pattern: /\byarn\s+npm\s+publish\b/iu,
    },
    {
      label: "npm token secret",
      pattern: /\bNPM_TOKEN\b/u,
    },
    {
      label: "node auth token secret",
      pattern: /\bNODE_AUTH_TOKEN\b/u,
    },
    {
      label: "OIDC publish permission",
      pattern: /^\s*id-token\s*:\s*write\s*$/imu,
    },
    {
      label: "tag trigger",
      pattern: /^\s*tags\s*:/imu,
    },
  ];

  for (const workflowFile of workflowFiles) {
    if (/publish/iu.test(path.basename(workflowFile))) {
      recordFailure(
        "publish workflow filename",
        `${workflowFile} looks like an enabled publish workflow`,
      );
    }

    const workflow = stripYamlComments(await readRepoText(workflowFile));
    for (const signal of forbiddenWorkflowSignals) {
      if (signal.pattern.test(workflow)) {
        recordFailure(
          "publish workflow signal",
          `${workflowFile} contains ${signal.label}`,
        );
      }
    }
  }

  recordPass(
    "workflow audit",
    `checked ${workflowFiles.length} workflow file(s) for publish-enabling signals`,
  );
}

await auditPackageMetadata();
await auditDocs();
await auditWorkflows();

if (failures.length > 0) {
  console.error("Release-readiness audit failed:");
  for (const failure of failures) {
    console.error(`- ${failure.name}: ${failure.detail}`);
  }
  process.exitCode = 1;
} else {
  console.log("Release-readiness audit passed:");
  for (const pass of passes) {
    console.log(`- ${pass.name}: ${pass.detail}`);
  }
}
