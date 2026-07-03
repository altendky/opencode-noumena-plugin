import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const passes = [];
const failures = [];

export const pinnedOpencodeCliVersions = Object.freeze([
  "1.15.13",
  "1.16.2",
  "1.17.8",
  "1.17.9",
]);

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

export function hasMarkdownTableRow(text, cells) {
  const expectedCells = cells.map((cell) =>
    typeof cell === "string"
      ? normalizeWhitespace(cell)
      : new RegExp(cell.source, cell.flags.replace(/[gy]/gu, "")),
  );

  return text.split("\n").some((line) => {
    const trimmed = line.trim();

    if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) {
      return false;
    }

    const rowCells = trimmed
      .slice(1, -1)
      .split("|")
      .map((cell) => normalizeWhitespace(cell));

    if (rowCells.every((cell) => /^:?-{3,}:?$/u.test(cell))) {
      return false;
    }

    let rowIndex = 0;
    for (const expectedCell of expectedCells) {
      const matchingIndex = rowCells.findIndex(
        (cell, index) =>
          index >= rowIndex &&
          (typeof expectedCell === "string"
            ? cell === expectedCell
            : expectedCell.test(cell)),
      );

      if (matchingIndex === -1) {
        return false;
      }

      rowIndex = matchingIndex + 1;
    }

    return true;
  });
}

function formatVersionList(versions) {
  return versions.join(", ");
}

function sameVersions(actual, expected) {
  return (
    actual.length === expected.length &&
    actual.every((version, index) => version === expected[index])
  );
}

function recordPinnedMatrix(name, versions, detail) {
  if (sameVersions(versions, pinnedOpencodeCliVersions)) {
    recordPass(name, detail);
    return;
  }

  recordFailure(
    name,
    `Expected pinned opencode CLI versions ${formatVersionList(pinnedOpencodeCliVersions)}; found ${formatVersionList(versions)}`,
  );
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

function assertMarkdownTableRow(text, cells, name, detail) {
  if (hasMarkdownTableRow(text, cells)) {
    recordPass(name, detail);
    return;
  }

  recordFailure(
    name,
    `Missing required Markdown table row: ${cells.map(String).join(" | ")}`,
  );
}

function parseJsonStringArray(value, source) {
  let parsed;

  try {
    parsed = JSON.parse(value);
  } catch (error) {
    throw new Error(`${source} must be a JSON array: ${error.message}`);
  }

  if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "string")) {
    throw new Error(`${source} must be a JSON array of strings`);
  }

  return parsed;
}

export function parsePinnedCompatScript(script) {
  const command = "node scripts/compat-smoke.mjs";
  const trimmed = script.trim();

  if (trimmed === command) {
    return [];
  }

  if (!trimmed.startsWith(`${command} `)) {
    return undefined;
  }

  return trimmed.slice(command.length).trim().split(/\s+/u);
}

export function findCiPinnedOpencodeCliVersionMatrices(workflow) {
  const matrices = [];
  const manualDefault = workflow.match(
    /opencode_cli_versions:[\s\S]*?^\s*default:\s*(?<value>.+)$/mu,
  );

  if (manualDefault) {
    matrices.push({
      source: "workflow_dispatch opencode_cli_versions default",
      versions: parseJsonStringArray(
        unquoteYamlScalar(manualDefault.groups.value),
        "workflow_dispatch opencode_cli_versions default",
      ),
    });
  }

  const matrixFallbacks = workflow.matchAll(
    /fromJSON\(\s*github\.event\.inputs\.opencode_cli_versions\s*\|\|\s*'(?<json>[^']+)'\s*\)/gu,
  );

  for (const fallback of matrixFallbacks) {
    matrices.push({
      source: "matrix opencode_cli_versions fallback",
      versions: parseJsonStringArray(
        fallback.groups.json,
        "matrix opencode_cli_versions fallback",
      ),
    });
  }

  return matrices;
}

export function hasPinnedOpencodeCliVersionSet(text) {
  const normalized = normalizeWhitespace(text);

  return [
    "`1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9`",
    "`1.15.13`, `1.16.2`, `1.17.8`, `1.17.9`",
  ].some((needle) => normalized.includes(needle));
}

async function auditPackageMetadata() {
  const packageJson = JSON.parse(await readRepoText("package.json"));

  if (packageJson.name === "opencode-noumena-plugin") {
    recordPass(
      "package name guard",
      "package.json name remains opencode-noumena-plugin",
    );
  } else {
    recordFailure(
      "package name guard",
      "package.json name must remain opencode-noumena-plugin until release approval records a replacement",
    );
  }

  if (packageJson.version === "0.0.0") {
    recordPass("package version guard", "package.json version remains 0.0.0");
  } else {
    recordFailure(
      "package version guard",
      "package.json version must remain 0.0.0 until explicit release approval chooses the first publish version",
    );
  }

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

  const pinnedCompatVersions = parsePinnedCompatScript(
    packageJson.scripts?.["test:compat:pinned"] ?? "",
  );
  if (pinnedCompatVersions) {
    recordPinnedMatrix(
      "pinned compatibility script matrix",
      pinnedCompatVersions,
      "package.json test:compat:pinned matches the release-readiness matrix",
    );
  } else {
    recordFailure(
      "pinned compatibility script matrix",
      "package.json must expose node scripts/compat-smoke.mjs with explicit pinned versions as test:compat:pinned",
    );
  }

  const pluginPeerRange = packageJson.peerDependencies?.["@opencode-ai/plugin"];
  if (pluginPeerRange === ">=1.15.13 <2.0.0") {
    recordPass(
      "plugin peer dependency",
      "@opencode-ai/plugin peer range is narrowed to >=1.15.13 <2.0.0",
    );
  } else {
    recordFailure(
      "plugin peer dependency",
      "@opencode-ai/plugin peer range must stay >=1.15.13 <2.0.0 until release prep records a different public-surface decision",
    );
  }
}

async function auditDocs() {
  const [readme, release, evidence, openQuestions, contributing] =
    await Promise.all([
      readRepoText("README.md"),
      readRepoText("docs/src/project/release.md"),
      readRepoText("docs/src/project/release-prep-evidence.md"),
      readRepoText("docs/src/project/open-questions.md"),
      readRepoText("CONTRIBUTING.md"),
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
    "| Package version | `0.0.0` or `N/A` until bumped |",
    "release candidate package version field",
    "release-prep evidence preserves the unresolved package-version field",
  );
  assertTextIncludes(
    evidence,
    "| Proposed tag | `vX.Y.Z` or `N/A` |",
    "release candidate tag field",
    "release-prep evidence preserves the unresolved tag field",
  );
  assertTextIncludes(
    evidence,
    "| npm package name | `opencode-noumena-plugin` |",
    "release candidate package name field",
    "release-prep evidence preserves the current npm package name field",
  );
  assertTextIncludes(
    evidence,
    "| `private: true` guard | `Present` until explicit publish approval and release-prep removal |",
    "release candidate private guard field",
    "release-prep evidence preserves the private guard field",
  );
  assertTextIncludes(
    evidence,
    "| Publish route | `N/A` until explicit publish approval; preferred route is GitHub Actions OIDC trusted publishing |",
    "release candidate publish route field",
    "release-prep evidence keeps the publish route unresolved",
  );
  assertTextIncludes(
    evidence,
    "| Publish approval reference | `N/A` |",
    "release candidate publish approval field",
    "release-prep evidence keeps publish approval unresolved",
  );
  assertTextIncludes(
    evidence,
    "Release-candidate readiness checklist",
    "release candidate checklist",
    "release-prep evidence includes release-candidate guardrails",
  );
  for (const [cells, name, detail] of [
    [
      [
        "Do implemented defaults still match public `ncode` or Noumena behavior?",
        /Open\. Recheck public surfaces only; do not inspect private opencode internals or send real Noumena traffic/u,
        /Defaults recheck provenance/u,
      ],
      "open questions defaults recheck row",
      "open questions keep defaults recheck open, public-surface-only, and local-only",
    ],
    [
      [
        "What compatibility support shape and exact `opencode-ai` versions should the first release claim?",
        /Open\. Current draft is a docs-only exact tested-version set/u,
        /Compatibility decision/u,
      ],
      "open questions compatibility support row",
      "open questions keep compatibility support shape open with the draft tested-version set",
    ],
    [
      [
        "Should `engines.opencode` be added?",
        "Open. Keep it absent until the release-prep decision intentionally chooses a range and advisory/enforced semantics.",
        /Release gates/u,
      ],
      "open questions engines.opencode row",
      "open questions keep engines.opencode open and absent until an intentional decision",
    ],
    [
      [
        "Are the package version, tag, and publish route approved?",
        /Open\. `package\.json` remains `0\.0\.0`, no tag is selected, no publishing workflow is enabled, and `private: true` remains present/u,
        /Release candidate evidence/u,
      ],
      "open questions publish approval row",
      "open questions keep package version, tag, publish route, and private guard unresolved",
    ],
    [
      [
        "Does Noumena accept explicit loopback IP redirect URIs such as `http://127.0.0.1:<port>/callback` and `http://[::1]:<port>/callback`?",
        /Not run\. Requires explicit real-service approval/u,
        /Redirect allowlist evidence/u,
      ],
      "open questions redirect allowlist row",
      "open questions keep real redirect allowlist checks approval-only and not run",
    ],
    [
      [
        "Has the real Noumena token endpoint been verified for stored OAuth refresh?",
        "Not run. Requires explicit real-service approval. Current coverage is local/mock-only.",
        /OAuth release-scope decision prep/u,
      ],
      "open questions real token endpoint row",
      "open questions keep real token endpoint verification approval-only and not run",
    ],
    [
      [
        "Has actual browser opening been verified outside mock OAuth completion?",
        /Partially resolved for local\/mock evidence only.*delegated to opencode.*Do not inspect private internals\./u,
        /Browser opening evidence/u,
      ],
      "open questions browser opening row",
      "open questions keep actual browser opening local/mock partial and delegated",
    ],
    [
      [
        "Is the hosted relay/manual OAuth API usable from an external opencode plugin?",
        "Deferred unless public contracts are confirmed before publish. Do not infer private relay behavior.",
        /First-release OAuth scope/u,
      ],
      "open questions hosted relay row",
      "open questions keep hosted relay/manual OAuth deferred",
    ],
    [
      [
        "Can paste-code login ship through a public opencode auth UI contract?",
        "Deferred unless a public contract is confirmed before publish.",
        /First-release OAuth scope/u,
      ],
      "open questions paste-code login row",
      "open questions keep paste-code login deferred",
    ],
    [
      [
        "Is the broad `@opencode-ai/plugin >=1.0.0` peer dependency intentional?",
        /Resolved for current metadata by narrowing the range to `>=1\.15\.13 <2\.0\.0`/u,
        /Peer dependency decision/u,
      ],
      "open questions plugin peer dependency row",
      "open questions keep the plugin peer dependency resolved to >=1.15.13 <2.0.0",
    ],
  ]) {
    assertMarkdownTableRow(openQuestions, cells, name, detail);
  }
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
  for (const [cells, name, detail] of [
    [
      ["`mise exec -- npm run release:audit`", "`Pass`", /^Local-only audit preserved/u],
      "local audit snapshot row",
      "release-prep evidence records the passing local-only release audit snapshot",
    ],
    [
      ["`mise exec -- npm run test:smoke`", "`Pass`", /Local mocks\/current PATH/u],
      "local smoke snapshot row",
      "release-prep evidence records the passing local mock smoke snapshot",
    ],
    [
      [
        "`mise exec -- npm run test:compat:pinned`",
        "`Deferred / not run`",
        /may install or download pinned/u,
      ],
      "pinned compatibility snapshot row",
      "release-prep evidence records the intentionally deferred pinned compatibility run",
    ],
  ]) {
    assertMarkdownTableRow(evidence, cells, name, detail);
  }
  assertTextIncludes(
    evidence,
    "Pack summary review checklist",
    "pack summary checklist",
    "release-prep evidence includes a package dry-run review checklist",
  );
  assertTextIncludes(
    evidence,
    [
      "no `src/`, `test/`, `docs/`, `.github/`, `scripts/`,",
      "`node_modules`, or local artifact files appear",
    ].join(" "),
    "pack exclusions checklist",
    "release-prep evidence requires review for excluded package-file categories",
  );
  assertTextIncludes(
    evidence,
    "Package file summary row reviewed",
    "package summary evidence field",
    "release-prep evidence records the CI package file-summary row review",
  );
  assertTextIncludes(
    evidence,
    "Documentation package-contents route present",
    "package contents summary evidence field",
    "release-prep evidence records the docs summary package-contents route row review",
  );
  assertTextIncludes(
    evidence,
    "Documentation compatibility decision row present",
    "compatibility summary evidence field",
    "release-prep evidence records the docs summary compatibility decision row review",
  );
  assertTextIncludes(
    evidence,
    "Documentation OAuth scope decision row present",
    "OAuth scope summary evidence field",
    "release-prep evidence records the docs summary OAuth scope row review",
  );
  assertTextIncludes(
    evidence,
    "Documentation release-notes readiness row present",
    "release notes summary evidence field",
    "release-prep evidence records the docs summary release-notes row review",
  );
  assertTextIncludes(
    evidence,
    "Public `@opencode-ai/plugin` tarball types: `1.0.0` lacks exported `AuthHook` and `Config`",
    "plugin peer evidence",
    "release-prep evidence records public plugin peer-range rationale",
  );
  for (const [cells, name, detail] of [
    [
      [
        "Minimum supported opencode version",
        "`N/A` for the current tested-version-set draft; `Undecided` if an open-ended range is chosen",
      ],
      "compatibility minimum version row",
      "release-prep evidence keeps the minimum opencode version unresolved for the tested-version-set draft",
    ],
    [
      [
        "Support shape",
        "Draft: docs-only exact tested-version set; final approval still required",
      ],
      "compatibility support shape row",
      "release-prep evidence keeps the support shape in draft exact-tested-version-set form",
    ],
    [
      [
        "Supported or tested versions",
        "Draft candidate: `opencode-ai` `1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9`; not a minimum supported version",
      ],
      "compatibility tested versions row",
      "release-prep evidence keeps the exact tested opencode-ai version set row-bound",
    ],
    [
      [
        "`engines.opencode`",
        "`Absent`; add only if a later explicit release-prep decision chooses an intentional range",
      ],
      "compatibility engines row",
      "release-prep evidence keeps engines.opencode absent unless an explicit range decision is recorded",
    ],
    [
      [
        "Release-notes compatibility wording",
        "Draft: `This release is tested with opencode-ai 1.15.13, 1.16.2, 1.17.8, and 1.17.9. Compatibility is documented for those versions and is not enforced by package metadata; engines.opencode is absent unless a later explicit release-prep decision adds an intentional range.`",
      ],
      "compatibility release-notes wording row",
      "release-prep evidence keeps the draft compatibility release-notes sentence unchanged",
    ],
    [
      [
        "Exact support wording chosen",
        "Pending release-prep CI evidence and approval; no final support wording chosen yet",
      ],
      "compatibility exact support wording row",
      "release-prep evidence keeps final support wording pending approval",
    ],
    [
      [
        "`@opencode-ai/plugin` peer dependency",
        "Narrowed in package metadata to `>=1.15.13 <2.0.0`",
      ],
      "compatibility plugin peer row",
      "release-prep evidence keeps the narrowed public plugin peer dependency row",
    ],
    [
      [
        "Peer dependency evidence basis",
        "Public `@opencode-ai/plugin` tarball types: `1.0.0` lacks exported `AuthHook` and `Config`; `1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9` expose the public auth/config surface used here",
      ],
      "compatibility plugin peer evidence row",
      "release-prep evidence keeps the public tarball type-surface basis for the peer range",
    ],
  ]) {
    assertMarkdownTableRow(evidence, cells, name, detail);
  }
  if (hasPinnedOpencodeCliVersionSet(readme)) {
    recordPass(
      "README pinned compatibility matrix",
      "README documents the current pinned opencode CLI matrix",
    );
  } else {
    recordFailure(
      "README pinned compatibility matrix",
      `README must document pinned opencode CLI versions ${formatVersionList(pinnedOpencodeCliVersions)}`,
    );
  }
  if (hasPinnedOpencodeCliVersionSet(evidence)) {
    recordPass(
      "evidence pinned compatibility matrix",
      "release-prep evidence documents the current pinned opencode CLI matrix",
    );
  } else {
    recordFailure(
      "evidence pinned compatibility matrix",
      `release-prep evidence must document pinned opencode CLI versions ${formatVersionList(pinnedOpencodeCliVersions)}`,
    );
  }
  assertTextIncludes(
    evidence,
    "Defaults recheck reviewer checklist",
    "defaults recheck checklist",
    "release-prep evidence includes defaults provenance guardrails",
  );
  assertTextIncludes(
    evidence,
    "Any `ncode` command that would authenticate, open a real Noumena authorization URL, exchange a token, refresh a token, or call a model is out of scope unless every Noumena endpoint is replaced by a local mock.",
    "defaults recheck blocked commands",
    "release-prep evidence blocks authenticated or real-service defaults rechecks",
  );
  assertTextIncludes(
    evidence,
    "Approved real-service checks, if any, belong in the dedicated approval sections instead of the defaults recheck.",
    "defaults recheck real-service separation",
    "release-prep evidence separates real-service checks from defaults provenance",
  );
  for (const [cells, name, detail] of [
    [
      [
        "Public surface inspected",
        "`N/A`",
        "Not performed in this chunk.",
        "`Needs public source`",
      ],
      "defaults source-map public surface row",
      "release-prep evidence keeps public defaults source inspection unresolved",
    ],
    [
      [
        "Real Noumena traffic sent",
        "`No`",
        /docs-only.*real-service checks belong in dedicated approval sections/u,
        "`Confirmed from existing local/mock docs`",
      ],
      "defaults source-map real traffic row",
      "release-prep evidence records that defaults provenance sent no real Noumena traffic",
    ],
    [
      [
        "Private opencode internals inspected",
        "`No`",
        /repository docs and local\/mock evidence only/u,
        "`Confirmed from existing local/mock docs`",
      ],
      "defaults source-map private internals row",
      "release-prep evidence records that defaults provenance used no private opencode internals",
    ],
    [
      [
        "`ncode` run",
        "`No`",
        /intentionally did not run `ncode`/u,
        "`Confirmed from existing local/mock docs`",
      ],
      "defaults source-map ncode row",
      "release-prep evidence records that defaults provenance did not run ncode",
    ],
    [
      [
        "Model API ID",
        "`/data/models/hf/moonshotai__Kimi-K2.7-Code`",
        "`Needs public source`",
      ],
      "defaults source-map model API ID row",
      "release-prep evidence keeps the model API ID on public-source status",
    ],
    [
      [
        "Pricing",
        "Omitted / unknown",
        /official public Noumena pricing source/u,
        "`Unverified`",
      ],
      "defaults source-map pricing row",
      "release-prep evidence keeps pricing unverified until an official public source exists",
    ],
    [
      [
        "OAuth authorization URL",
        "`https://code.noumena.com/oauth/authorize`",
        "`Needs public source`",
      ],
      "defaults source-map OAuth authorization URL row",
      "release-prep evidence keeps the OAuth authorization URL on public-source status",
    ],
    [
      [
        "OAuth scopes",
        "`org:create_api_key`, `user:profile`, `user:inference`, `user:sessions:ncode`, `user:mcp_servers`, `user:file_upload`",
        "`Needs public source`",
      ],
      "defaults source-map OAuth scopes row",
      "release-prep evidence keeps OAuth scopes on public-source status",
    ],
    [
      [
        "Redirect URI forms",
        "`http://127.0.0.1:<port>/callback`, `http://[::1]:<port>/callback`",
        "`Unverified`",
      ],
      "defaults source-map redirect URI forms row",
      "release-prep evidence keeps redirect URI forms unverified",
    ],
    [
      [
        "API-key request header behavior",
        "Sends `x-api-key`",
        "`Confirmed from existing local/mock docs`",
      ],
      "defaults source-map API key header row",
      "release-prep evidence records API key header behavior as local/mock confirmed",
    ],
  ]) {
    assertMarkdownTableRow(evidence, cells, name, detail);
  }
  for (const [cells, name, detail] of [
    [
      ["Public surface inspected", "`N/A`"],
      "browser opening public surface row",
      "release-prep evidence keeps browser-opening public surface unresolved",
    ],
    [
      [
        "User-visible authorization URL output",
        "Mock smoke proves local-only user-visible authorization URL behavior against the mock OAuth issuer; no real Noumena authorization endpoint is contacted.",
      ],
      "browser opening auth URL row",
      "release-prep evidence limits authorization URL evidence to local mock smoke",
    ],
    [
      [
        "Local callback behavior",
        "Mock smoke proves local-only OAuth callback completion against the mock OAuth issuer.",
      ],
      "browser opening callback row",
      "release-prep evidence limits callback evidence to local mock smoke",
    ],
    [
      [
        "Mock-only opener assertion",
        "`N/A`: not available, added, or intentionally skipped",
      ],
      "browser opening opener assertion row",
      "release-prep evidence keeps mock-only opener assertion unresolved",
    ],
    [
      [
        "Real OS browser launch",
        "`Not run`; current smoke coverage does not prove that opencode launched an OS browser.",
      ],
      "browser opening real OS row",
      "release-prep evidence does not claim real OS browser launch",
    ],
    [
      [
        "Real Noumena authorization endpoint",
        "`Not run`; do not launch or request a real Noumena authorization URL without explicit real-service approval.",
      ],
      "browser opening real Noumena row",
      "release-prep evidence blocks real Noumena authorization endpoint checks",
    ],
    [
      [
        "Release-note wording",
        "`Actual browser opening is delegated to opencode's public OAuth flow.`",
      ],
      "browser opening release-note row",
      "release-prep evidence preserves browser-opening release-note wording",
    ],
  ]) {
    assertMarkdownTableRow(evidence, cells, name, detail);
  }
  assertTextIncludes(
    release,
    "Prepare the recheck as a source map, not as a live-service test.",
    "defaults recheck source map",
    "release docs describe defaults recheck provenance preparation",
  );
  assertTextIncludes(
    readme,
    "Confirm implemented defaults still match public `ncode` or Noumena surfaces.",
    "README defaults gate",
    "README keeps defaults recheck public-surface-only",
  );
  assertTextIncludes(
    contributing,
    "## Release-Readiness Checks",
    "CONTRIBUTING release checks heading",
    "CONTRIBUTING includes release-readiness guidance",
  );
  assertTextIncludes(
    contributing,
    "local-only, mock-only, and non-publishing",
    "CONTRIBUTING local-only guidance",
    "CONTRIBUTING keeps release-readiness checks local-only and mock-only",
  );
  assertTextIncludes(
    contributing,
    "mise exec -- npm run release:audit",
    "CONTRIBUTING audit command",
    "CONTRIBUTING lists the release-readiness audit command",
  );
  assertTextIncludes(
    contributing,
    "Keep `package.json` `private: true` present and keep `engines.opencode` absent",
    "CONTRIBUTING package guard guidance",
    "CONTRIBUTING preserves private and opencode-engine package guards",
  );
  assertTextIncludes(
    contributing,
    "Keep the `@opencode-ai/plugin` peer range at `>=1.15.13 <2.0.0`",
    "CONTRIBUTING peer guard guidance",
    "CONTRIBUTING preserves the narrowed public-plugin peer range",
  );
  assertTextIncludes(
    contributing,
    "Before publish approval, leave release-candidate evidence unresolved",
    "CONTRIBUTING release candidate guidance",
    "CONTRIBUTING preserves unresolved release-candidate guardrails",
  );
  assertTextIncludes(
    contributing,
    "Defaults rechecks must use only public `ncode` or Noumena surfaces and local-only mock observations.",
    "CONTRIBUTING defaults guidance",
    "CONTRIBUTING keeps defaults rechecks public-surface-only",
  );
}

export function stripYamlComments(text) {
  return text
    .split("\n")
    .map((line) => stripYamlCommentFromLine(line))
    .join("\n");
}

function stripYamlCommentFromLine(line) {
  let quote;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const nextChar = line[index + 1];

    if (quote === "'") {
      if (char === "'" && nextChar === "'") {
        index += 1;
      } else if (char === "'") {
        quote = undefined;
      }

      continue;
    }

    if (quote === '"') {
      if (char === "\\") {
        index += 1;
      } else if (char === '"') {
        quote = undefined;
      }

      continue;
    }

    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }

    if (char === "#" && (index === 0 || /\s/u.test(line[index - 1]))) {
      return line.slice(0, index);
    }
  }

  return line;
}

function unquoteYamlScalar(value) {
  const trimmed = value.trim().replace(/\s+#.*$/u, "");
  const first = trimmed.at(0);
  const last = trimmed.at(-1);

  if ((first === '"' || first === "'") && first === last) {
    return trimmed.slice(1, -1);
  }

  return trimmed;
}

function leadingSpaces(line) {
  return line.match(/^ */u)[0].length;
}

function startsBlockScalar(line) {
  return /^\s*[^#\n]+:\s*[|>][+-]?\s*(?:#.*)?$/u.test(line);
}

function yamlKeyName(line) {
  const match = line.match(
    /^\s*(?:-\s*)?(?:(?<double>"[^"]+")|(?<single>'[^']+')|(?<plain>[A-Za-z0-9_-]+))\s*:/u,
  );

  if (!match) {
    return undefined;
  }

  return (
    match.groups.double?.slice(1, -1) ??
    match.groups.single?.slice(1, -1) ??
    match.groups.plain
  );
}

export function hasTagTrigger(workflow) {
  const strippedWorkflow = stripYamlComments(workflow);
  let blockScalarIndent;
  let onIndent;
  let onEventIndent;
  let pushIndent;

  for (const line of strippedWorkflow.split("\n")) {
    if (blockScalarIndent !== undefined) {
      if (line.trim() === "" || leadingSpaces(line) > blockScalarIndent) {
        continue;
      }

      blockScalarIndent = undefined;
    }

    if (line.trim() === "") {
      continue;
    }

    const indent = leadingSpaces(line);
    const keyName = yamlKeyName(line);

    if (onIndent !== undefined && indent <= onIndent && keyName !== "on") {
      onIndent = undefined;
      onEventIndent = undefined;
      pushIndent = undefined;
    }

    if (pushIndent !== undefined && indent <= pushIndent) {
      pushIndent = undefined;
    }

    if (keyName === "on" && indent === 0) {
      onIndent = indent;
      onEventIndent = undefined;
      pushIndent = undefined;
    } else if (onIndent !== undefined && indent > onIndent) {
      onEventIndent ??= indent;

      if (indent === onEventIndent && keyName === "push") {
        pushIndent = indent;
      }
    }

    if (
      pushIndent !== undefined &&
      indent > pushIndent &&
      keyName === "tags"
    ) {
      return true;
    }

    if (startsBlockScalar(line)) {
      blockScalarIndent = indent;
    }
  }

  return false;
}

export function findWorkflowUses(workflow) {
  const uses = [];
  let blockScalarIndent;

  workflow.split("\n").forEach((line, index) => {
    if (blockScalarIndent !== undefined) {
      if (line.trim() === "" || leadingSpaces(line) > blockScalarIndent) {
        return;
      }

      blockScalarIndent = undefined;
    }

    if (startsBlockScalar(line)) {
      blockScalarIndent = leadingSpaces(line);
      return;
    }

    const match = line.match(/^\s*(?:-\s*)?uses\s*:\s*(?<value>.+)$/u);
    if (match) {
      uses.push({
        line: index + 1,
        value: unquoteYamlScalar(match.groups.value),
      });
    }
  });

  return uses;
}

export function isLocalWorkflowUse(value) {
  return value.startsWith("./") || value.startsWith("../");
}

export function isPinnedActionUse(value) {
  const atIndex = value.lastIndexOf("@");

  if (atIndex === -1) {
    return false;
  }

  return /^[0-9a-f]{40}$/iu.test(value.slice(atIndex + 1));
}

export function isPublishWorkflowFilename(workflowFile) {
  return /publish/iu.test(path.basename(workflowFile));
}

export const forbiddenWorkflowSignals = [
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
    pattern: /^\s*id-token\s*:\s*['"]?write['"]?\s*(?:#.*)?$/imu,
  },
];

const tagTriggerSignal = {
  label: "tag trigger",
};

export function findForbiddenWorkflowSignals(workflow) {
  const strippedWorkflow = stripYamlComments(workflow);

  const signals = forbiddenWorkflowSignals.filter((signal) =>
    signal.pattern.test(strippedWorkflow),
  );

  if (hasTagTrigger(workflow)) {
    signals.push(tagTriggerSignal);
  }

  return signals;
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

  let externalActionUses = 0;

  for (const workflowFile of workflowFiles) {
    if (isPublishWorkflowFilename(workflowFile)) {
      recordFailure(
        "publish workflow filename",
        `${workflowFile} looks like an enabled publish workflow`,
      );
    }

    const workflow = await readRepoText(workflowFile);

    for (const use of findWorkflowUses(workflow)) {
      if (isLocalWorkflowUse(use.value)) {
        continue;
      }

      externalActionUses += 1;

      if (!isPinnedActionUse(use.value)) {
        recordFailure(
          "workflow action pin",
          `${workflowFile}:${use.line} uses ${use.value}; external actions must be pinned to full commit SHAs`,
        );
      }
    }

    for (const signal of findForbiddenWorkflowSignals(workflow)) {
      recordFailure(
        "publish workflow signal",
        `${workflowFile} contains ${signal.label}`,
      );
    }
  }

  const ciWorkflow = stripYamlComments(
    await readRepoText(".github/workflows/ci.yml"),
  );
  const ciPinnedMatrices = findCiPinnedOpencodeCliVersionMatrices(ciWorkflow);
  if (ciPinnedMatrices.length === 0) {
    recordFailure(
      "CI pinned compatibility matrix",
      ".github/workflows/ci.yml must define opencode_cli_versions default and matrix fallback JSON arrays",
    );
  }
  for (const matrix of ciPinnedMatrices) {
    recordPinnedMatrix(
      "CI pinned compatibility matrix",
      matrix.versions,
      `${matrix.source} matches the release-readiness matrix`,
    );
  }
  assertTextIncludes(
    ciWorkflow,
    "install_args: node cargo:mdbook npm:markdownlint-cli2",
    "CI docs Node setup",
    "documentation job installs the pinned mise Node tool before npm-based checks",
  );
  assertTextIncludes(
    ciWorkflow,
    "id: release_audit",
    "CI release audit step",
    "CI has a named release-readiness audit step",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "| Release-readiness audit | ${{ steps.release_audit.outcome }} |"',
    "CI release audit evidence row",
    "docs Step Summary exposes release-readiness audit status",
  );
  assertTextIncludes(
    ciWorkflow,
    'OPENCODE_NOUMENA_PACK_SUMMARY_PATH="${RUNNER_TEMP}/opencode-noumena-pack-summary.txt" npm run pack:dry-run',
    "CI pack summary capture",
    "CI captures the concise package file summary from pack:dry-run",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "| Package file summary | ${pack_summary} |"',
    "CI package summary evidence row",
    "matrix Step Summary exposes the package file summary",
  );
  assertTextIncludes(
    ciWorkflow,
    '$GITHUB_STEP_SUMMARY',
    "CI step summary target",
    "CI writes release evidence into GitHub Step Summary",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "| Package version | ${package_version} |"',
    "CI package version evidence row",
    "docs Step Summary exposes the package version release-candidate row",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "| npm package name | ${package_name} |"',
    "CI package name evidence row",
    "docs Step Summary exposes the package name release-candidate row",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "| Private guard | ${private_guard} |"',
    "CI private guard evidence row",
    "docs Step Summary exposes the private guard release-candidate row",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "| engines.opencode | ${opencode_engine} |"',
    "CI opencode engine evidence row",
    "docs Step Summary exposes the opencode engine release-candidate row",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "| Proposed tag | N/A; no tag selected |"',
    "CI proposed tag evidence row",
    "docs Step Summary keeps the proposed tag unresolved",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "| Publish route | N/A; no publishing workflow enabled |"',
    "CI publish route evidence row",
    "docs Step Summary keeps the publish route unresolved",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "| Publish approval reference | N/A |"',
    "CI publish approval evidence row",
    "docs Step Summary keeps publish approval unresolved",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "## Evidence Packet Alignment"',
    "CI evidence alignment summary heading",
    "docs Step Summary exposes evidence-packet alignment fields",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "| Package contents evidence | Matrix jobs publish the Package file summary row |"',
    "CI package contents alignment row",
    "docs Step Summary points package-contents evidence at matrix pack summaries",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "| Compatibility decision | Draft docs-only tested-version set; final approval required |"',
    "CI compatibility alignment row",
    "docs Step Summary exposes compatibility decision readiness",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "| OAuth scope decision | Browser OAuth and lazy refresh local/mock-only; hosted relay/manual and paste-code deferred |"',
    "CI OAuth scope alignment row",
    "docs Step Summary exposes OAuth scope decision readiness",
  );
  assertTextIncludes(
    ciWorkflow,
    'echo "| Release notes readiness | Draft present; final wording pending release-prep approval |"',
    "CI release notes alignment row",
    "docs Step Summary exposes release-notes readiness",
  );

  recordPass(
    "workflow action pins",
    `checked ${externalActionUses} external action use(s) for full-SHA pins`,
  );

  recordPass(
    "workflow audit",
    `checked ${workflowFiles.length} workflow file(s) for publish-enabling signals`,
  );
}

async function main() {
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
}

const entrypoint = process.argv[1];

if (entrypoint && import.meta.url === pathToFileURL(entrypoint).href) {
  await main();
}
