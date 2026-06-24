import { describe, expect, it } from "vitest";
import {
  findForbiddenWorkflowSignals,
  findWorkflowUses,
  isLocalWorkflowUse,
  isPinnedActionUse,
  isPublishWorkflowFilename,
} from "../scripts/release-readiness-audit.mjs";

const FULL_SHA = "34e114876b0b11c390a56381ad16ebd13914f8d5";

describe("release-readiness workflow audit helpers", () => {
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
