import { describe, expect, it } from "vitest";
import {
  findForbiddenWorkflowSignals,
  findCiPinnedOpencodeCliVersionMatrices,
  findWorkflowUses,
  hasMarkdownTableRow,
  hasPinnedOpencodeCliVersionSet,
  isLocalWorkflowUse,
  isPinnedActionUse,
  isPublishWorkflowFilename,
  parsePinnedCompatScript,
  pinnedOpencodeCliVersions,
} from "../scripts/release-readiness-audit.mjs";

const FULL_SHA = "34e114876b0b11c390a56381ad16ebd13914f8d5";

describe("release-readiness workflow audit helpers", () => {
  it("extracts the pinned compatibility versions from the package script", () => {
    expect(
      parsePinnedCompatScript(
        "node scripts/compat-smoke.mjs 1.15.13 1.16.2 1.17.8 1.17.9",
      ),
    ).toEqual(pinnedOpencodeCliVersions);

    expect(
      parsePinnedCompatScript(
        "node scripts/compat-smoke.mjs 1.15.13 1.16.2 1.17.8 1.17.10",
      ),
    ).not.toEqual(pinnedOpencodeCliVersions);
  });

  it("extracts pinned compatibility versions from CI defaults", () => {
    const workflow = `
name: CI
on:
  workflow_dispatch:
    inputs:
      opencode_cli_versions:
        description: JSON array of opencode-ai versions to smoke-test.
        required: false
        default: '["1.15.13","1.16.2","1.17.8","1.17.9"]'
jobs:
  checks:
    strategy:
      matrix:
        opencode_cli_version: \${{ fromJSON(github.event.inputs.opencode_cli_versions || '["1.15.13","1.16.2","1.17.8","1.17.9"]') }}
`;

    expect(findCiPinnedOpencodeCliVersionMatrices(workflow)).toEqual([
      {
        source: "workflow_dispatch opencode_cli_versions default",
        versions: pinnedOpencodeCliVersions,
      },
      {
        source: "matrix opencode_cli_versions fallback",
        versions: pinnedOpencodeCliVersions,
      },
    ]);
  });

  it("exposes CI matrix drift in either default", () => {
    const workflow = `
name: CI
on:
  workflow_dispatch:
    inputs:
      opencode_cli_versions:
        default: '["1.15.13","1.16.2","1.17.8","1.17.10"]'
jobs:
  checks:
    strategy:
      matrix:
        opencode_cli_version: \${{ fromJSON(github.event.inputs.opencode_cli_versions || '["1.15.13","1.16.2","1.17.8","1.17.9"]') }}
`;

    expect(
      findCiPinnedOpencodeCliVersionMatrices(workflow).map((matrix) =>
        matrix.versions,
      ),
    ).toEqual([
      ["1.15.13", "1.16.2", "1.17.8", "1.17.10"],
      pinnedOpencodeCliVersions,
    ]);
  });

  it("detects the documented pinned compatibility version set", () => {
    expect(
      hasPinnedOpencodeCliVersionSet(
        "The matrix is `1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9`.",
      ),
    ).toBe(true);
    expect(
      hasPinnedOpencodeCliVersionSet(
        "The matrix is `1.15.13`, `1.16.2`, `1.17.8`, and `1.17.10`.",
      ),
    ).toBe(false);
  });

  it("matches Markdown table rows despite extra whitespace", () => {
    const markdown = `
| Check | Status | Notes |
| --- | --- | --- |
| Release audit |   Not run   |   Pending local verification   |
`;

    expect(
      hasMarkdownTableRow(markdown, [
        "Release audit",
        "Not run",
        "Pending local verification",
      ]),
    ).toBe(true);
  });

  it("does not match Markdown table rows with drifted values", () => {
    const markdown = `
| Check | Status | Notes |
| --- | --- | --- |
| Release audit | Pass | Pending local verification |
`;

    expect(
      hasMarkdownTableRow(markdown, [
        "Release audit",
        "Not run",
        "Pending local verification",
      ]),
    ).toBe(false);
  });

  it("matches defaults-style Markdown rows with additional columns", () => {
    const markdown = `
| Setting | Release default | Source | Evidence | Notes |
| --- | --- | --- | --- | --- |
| Publish enabled | No | Needs public source | Unverified | Local-only |
`;

    expect(
      hasMarkdownTableRow(markdown, [
        "No",
        "Needs public source",
        "Unverified",
      ]),
    ).toBe(true);
  });

  it("does not match defaults-style Markdown rows with changed or missing cells", () => {
    const changedMarkdown = `
| Setting | Release default | Source | Evidence | Notes |
| --- | --- | --- | --- | --- |
| Publish enabled | Yes | Confirmed | Unverified | Local-only |
`;
    const missingMarkdown = `
| Setting | Release default | Source | Evidence | Notes |
| --- | --- | --- | --- | --- |
| Publish enabled | No | Needs public source | Local-only |
`;

    expect(
      hasMarkdownTableRow(changedMarkdown, [
        "No",
        "Needs public source",
        "Unverified",
      ]),
    ).toBe(false);
    expect(
      hasMarkdownTableRow(missingMarkdown, [
        "No",
        "Needs public source",
        "Unverified",
      ]),
    ).toBe(false);
  });

  it("matches defaults source-map rows with extra columns", () => {
    const markdown = `
| Default | Implemented value | Current local/mock source-map basis | Status | Owner |
| ------- | ----------------- | ------------------------------- | ------ | ----- |
| Public surface inspected | \`N/A\` | Not performed in this chunk. | \`Needs public source\` | release |
| Real Noumena traffic sent | \`No\` | This chunk is docs-only; approved real-service checks belong in dedicated approval sections, not defaults provenance. | \`Confirmed from existing local/mock docs\` | release |
`;

    expect(
      hasMarkdownTableRow(markdown, [
        "Public surface inspected",
        "`N/A`",
        "Not performed in this chunk.",
        "`Needs public source`",
      ]),
    ).toBe(true);
    expect(
      hasMarkdownTableRow(markdown, [
        "Real Noumena traffic sent",
        "`No`",
        /docs-only.*real-service checks belong in dedicated approval sections/u,
        "`Confirmed from existing local/mock docs`",
      ]),
    ).toBe(true);
  });

  it("does not match defaults source-map rows when public-source status drifts", () => {
    const markdown = `
| Default | Implemented value | Current local/mock source-map basis | Status | Owner |
| ------- | ----------------- | ------------------------------- | ------ | ----- |
| Model API ID | \`/data/models/hf/moonshotai__Kimi-K2.7-Code\` | Documented in architecture, README, and release-note draft. | \`Confirmed from existing local/mock docs\` | release |
`;

    expect(
      hasMarkdownTableRow(markdown, [
        "Model API ID",
        "`/data/models/hf/moonshotai__Kimi-K2.7-Code`",
        "`Needs public source`",
      ]),
    ).toBe(false);
  });

  it("matches compatibility decision rows with exact tested-version wording", () => {
    const markdown = `
| Question | Release answer |
| -------- | -------------- |
| Supported or tested versions | Draft candidate: \`opencode-ai\` \`1.15.13\`, \`1.16.2\`, \`1.17.8\`, and \`1.17.9\`; not a minimum supported version |
| Release-notes compatibility wording | Draft: \`This release is tested with opencode-ai 1.15.13, 1.16.2, 1.17.8, and 1.17.9. Compatibility is documented for those versions and is not enforced by package metadata; engines.opencode is absent unless a later explicit release-prep decision adds an intentional range.\` |
`;

    expect(
      hasMarkdownTableRow(markdown, [
        "Supported or tested versions",
        "Draft candidate: `opencode-ai` `1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9`; not a minimum supported version",
      ]),
    ).toBe(true);
    expect(
      hasMarkdownTableRow(markdown, [
        "Release-notes compatibility wording",
        "Draft: `This release is tested with opencode-ai 1.15.13, 1.16.2, 1.17.8, and 1.17.9. Compatibility is documented for those versions and is not enforced by package metadata; engines.opencode is absent unless a later explicit release-prep decision adds an intentional range.`",
      ]),
    ).toBe(true);
  });

  it("does not match compatibility wording split across another row", () => {
    const markdown = `
| Question | Release answer |
| -------- | -------------- |
| Supported or tested versions | \`N/A\` |
| Release-notes compatibility wording | Draft candidate: \`opencode-ai\` \`1.15.13\`, \`1.16.2\`, \`1.17.8\`, and \`1.17.9\`; not a minimum supported version |
`;

    expect(
      hasMarkdownTableRow(markdown, [
        "Supported or tested versions",
        "Draft candidate: `opencode-ai` `1.15.13`, `1.16.2`, `1.17.8`, and `1.17.9`; not a minimum supported version",
      ]),
    ).toBe(false);
  });

  it("does not match a compatibility engines row drifted to a range", () => {
    const markdown = `
| Question | Release answer |
| -------- | -------------- |
| \`engines.opencode\` | \`>=1.15.13 <2.0.0\` |
`;

    expect(
      hasMarkdownTableRow(markdown, [
        "`engines.opencode`",
        "`Absent`; add only if a later explicit release-prep decision chooses an intentional range",
      ]),
    ).toBe(false);
  });

  it("does not match Markdown separator rows", () => {
    const markdown = `
| --- | --- |
`;

    expect(hasMarkdownTableRow(markdown, ["---", "---"])).toBe(false);
  });

  it("does not match required cells that appear out of order", () => {
    const markdown = `
| Check | Status | Notes |
| --- | --- | --- |
| Release audit | Pending local verification | Not run |
`;

    expect(
      hasMarkdownTableRow(markdown, [
        "Release audit",
        "Not run",
        "Pending local verification",
      ]),
    ).toBe(false);
  });

  it("does not match required cells split across separate rows", () => {
    const markdown = `
| Check | Status | Notes |
| --- | --- | --- |
| Release audit | Not run | |
| Notes | Pending local verification | |
`;

    expect(
      hasMarkdownTableRow(markdown, [
        "Release audit",
        "Not run",
        "Pending local verification",
      ]),
    ).toBe(false);
  });

  it("matches command rows with backticks, semicolons, and long notes", () => {
    const markdown = `
| Command | Result | Notes |
| ------- | ------ | ----- |
| \`mise exec -- npm run release:audit\` | \`Pass\` | Local-only audit preserved \`private: true\`; absent \`engines.opencode\`; disabled publishing; and a long release-readiness note with additional context. |
`;

    expect(
      hasMarkdownTableRow(markdown, [
        "`mise exec -- npm run release:audit`",
        "`Pass`",
        /^Local-only audit preserved .*disabled publishing/u,
      ]),
    ).toBe(true);
  });

  it("matches regex cells with stateful flags consistently", () => {
    const markdown = `
| Check | Status |
| --- | --- |
| Release audit | Pass |
| Compatibility smoke | Pass |
`;
    const statefulStatus = /^Pass$/gu;

    expect(hasMarkdownTableRow(markdown, ["Release audit", statefulStatus])).toBe(
      true,
    );
    expect(hasMarkdownTableRow(markdown, ["Compatibility smoke", statefulStatus])).toBe(
      true,
    );
    expect(statefulStatus.lastIndex).toBe(0);
  });

  it("finds workflow action uses and distinguishes full-SHA pins from mutable refs", () => {
    const workflow = `
name: CI
jobs:
  checks:
    steps:
      - uses: actions/checkout@${FULL_SHA}
      - uses: "actions/setup-node@v4" # actions/setup-node@v4
      - uses: './.github/actions/local-check'
      - uses: ../shared/action
`;

    const uses = findWorkflowUses(workflow);
    const externalUses = uses.filter((use) => !isLocalWorkflowUse(use.value));
    const unpinnedExternalUses = externalUses
      .filter((use) => !isPinnedActionUse(use.value))
      .map((use) => use.value);

    expect(uses.map((use) => use.value)).toEqual([
      `actions/checkout@${FULL_SHA}`,
      "actions/setup-node@v4",
      "./.github/actions/local-check",
      "../shared/action",
    ]);
    expect(unpinnedExternalUses).toEqual(["actions/setup-node@v4"]);
  });

  it("keeps local action references out of external pin checks", () => {
    const workflow = `
name: CI
jobs:
  checks:
    steps:
      - uses: ./.github/actions/local-check@workspace
      - uses: ../shared/actions/setup@workspace
      - uses: actions/setup-node@v4
`;

    const uses = findWorkflowUses(workflow);
    const localUses = uses
      .filter((use) => isLocalWorkflowUse(use.value))
      .map((use) => use.value);
    const unpinnedExternalUses = uses
      .filter((use) => !isLocalWorkflowUse(use.value))
      .filter((use) => !isPinnedActionUse(use.value))
      .map((use) => use.value);

    expect(localUses).toEqual([
      "./.github/actions/local-check@workspace",
      "../shared/actions/setup@workspace",
    ]);
    expect(unpinnedExternalUses).toEqual(["actions/setup-node@v4"]);
  });

  it("reports workflow action use line numbers from commented source", () => {
    const workflow = `
name: CI
jobs:
  checks:
    steps:
      # actions/checkout@v4
      - uses: actions/checkout@${FULL_SHA}
      # actions/setup-node@v4
      - uses: actions/setup-node@v4
`;

    expect(findWorkflowUses(workflow)).toEqual([
      { line: 7, value: `actions/checkout@${FULL_SHA}` },
      { line: 9, value: "actions/setup-node@v4" },
    ]);
  });

  it("detects publish-like workflow filenames", () => {
    expect(isPublishWorkflowFilename(".github/workflows/publish.yml")).toBe(true);
    expect(isPublishWorkflowFilename(".github/workflows/npm-publishing.yaml")).toBe(
      true,
    );
    expect(isPublishWorkflowFilename(".github/workflows/ci.yml")).toBe(false);
    expect(isPublishWorkflowFilename(".github/workflows/release.yml")).toBe(false);
  });

  it("does not treat uses-looking text inside YAML block scalars as action uses", () => {
    const workflow = `
name: CI
jobs:
  docs:
    steps:
      - name: Write summary
        run: |
          echo "uses: actions/checkout@v4"
          echo "  uses: actions/setup-node@v4"
      - uses: actions/checkout@${FULL_SHA}
`;

    expect(findWorkflowUses(workflow).map((use) => use.value)).toEqual([
      `actions/checkout@${FULL_SHA}`,
    ]);
  });

  it("detects publish-enabling workflow signals with inline comments", () => {
    const workflow = `
name: CI
# npm publish
# NPM_TOKEN
on:
  push:
    tags: # tag-triggered publishing would be release-enabling
      - "v*"
permissions:
  contents: read
  id-token: write # OIDC trusted publishing would be release-enabling
jobs:
  release:
    steps:
      - run: npm publish --dry-run # publish commands stay blocked until release prep
`;

    expect(findForbiddenWorkflowSignals(workflow).map((signal) => signal.label)).toEqual([
      "npm publish command",
      "OIDC publish permission",
      "tag trigger",
    ]);
  });

  it("detects publish commands in multiline run blocks", () => {
    const workflow = `
name: CI
on:
  push:
    branches:
      - main
jobs:
  release:
    steps:
      - run: |
          npm
          publish --dry-run
      - run: >-
          pnpm
          publish --dry-run
`;

    expect(findForbiddenWorkflowSignals(workflow).map((signal) => signal.label)).toEqual([
      "npm publish command",
      "pnpm publish command",
    ]);
  });

  it("ignores benign tags keys outside push triggers", () => {
    const workflow = `
name: CI
on:
  push:
    branches:
      - main
  workflow_dispatch:
    inputs:
      push:
        description: Benign input named push.
        tags:
          description: Nested non-trigger metadata.
      tags:
        description: Optional local test label.
permissions:
  contents: read
jobs:
  checks:
    env:
      tags: local-only
    steps:
      - name: Build metadata
        with:
          tags: opencode-noumena-plugin:local
      - run: |
          echo "tags: not a workflow trigger"
`;

    expect(findForbiddenWorkflowSignals(workflow)).toEqual([]);
  });

  it("ignores publish-enabling strings that only appear in YAML comments", () => {
    const workflow = `
name: CI
on:
  push:
    branches:
      - main # tags: are intentionally not configured yet
permissions:
  contents: read # id-token: write stays disabled until publish approval
jobs:
  checks:
    steps:
      - run: node --version # do not run npm publish before release approval
        env:
          SAFE_NOTE: local-only # do not add NPM_TOKEN before publish approval
`;

    expect(findForbiddenWorkflowSignals(workflow)).toEqual([]);
  });
});
