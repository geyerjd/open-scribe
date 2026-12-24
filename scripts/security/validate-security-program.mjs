#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
/** @type {string[]} */
const errors = [];
const headings = [
  "## System",
  "## Principals",
  "## Assets",
  "## Wanted",
  "## Not wanted",
  "## Validation",
  "## Surfaces",
  "## Global invariants",
];
/** @param {string} message */
const fail = (message) => errors.push(message);
/** @param {string} ref */
const isPinned = (ref) =>
  ref.startsWith("./") ||
  ref.startsWith("docker://") ||
  /@[0-9a-f]{40}(?:\s|$)/.test(ref);

/**
 * @param {string} name
 * @param {string} text
 */
function validateWorkflow(name, text) {
  if (/^\s*pull_request_target\s*:/m.test(text)) {
    fail(name + ": pull_request_target is prohibited");
  }
  if (/^\s*permissions\s*:\s*write-all\s*$/m.test(text)) {
    fail(name + ": write-all permissions are prohibited");
  }
  for (const match of text.matchAll(/^\s*-?\s*uses:\s*([^\s#]+)/gm)) {
    const ref = match[1];
    if (ref && !isPinned(ref)) fail(name + ": unpinned action " + ref);
  }
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    if (!/uses:\s*actions\/checkout@[0-9a-f]{40}/.test(lines[index])) continue;
    const checkoutBlock = lines.slice(index + 1, index + 8).join("\n");
    if (!/persist-credentials:\s*false/.test(checkoutBlock)) {
      fail(
        name + ": checkout at line " + (index + 1) + " persists credentials",
      );
    }
  }
}
if (process.argv.includes("--self-test")) {
  const cases = [
    ["actions/checkout@11d5960a326750d5838078e36cf38b85af677262", true],
    ["actions/checkout@v4", false],
    ["./.github/actions/local", true],
  ];
  for (const item of cases) {
    if (isPinned(item[0]) !== item[1])
      throw new Error("self-test failed: " + item[0]);
  }
  console.log("security validator self-test: PASS");
  process.exit(0);
}
const harnessFile = path.join(root, ".security-audit", "harness.json");
/** @typedef {{ schemaVersion?: unknown, cloudflareSkill?: { commit?: unknown }, semgrepConfigs?: unknown, iacScan?: unknown, containerScan?: unknown }} Harness */
/** @type {Harness | null} */
let harness = null;
if (!fs.existsSync(harnessFile)) fail("missing .security-audit/harness.json");
else {
  try {
    const parsed = /** @type {unknown} */ (
      JSON.parse(fs.readFileSync(harnessFile, "utf8"))
    );
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      harness = /** @type {Harness} */ (parsed);
    } else {
      fail("invalid harness.json: top level must be an object");
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    fail("invalid harness.json: " + message);
  }
}
if (harness) {
  if (harness.schemaVersion !== 1) fail("harness schemaVersion must be 1");
  if (
    harness.cloudflareSkill?.commit !==
    "ff8913ca900023b4b50b7d0db54fb9c321d7d29f"
  ) {
    fail("Cloudflare skill commit is not pinned");
  }
  if (
    !Array.isArray(harness.semgrepConfigs) ||
    harness.semgrepConfigs.length === 0
  ) {
    fail("Semgrep configs are empty");
  }
  if (harness.iacScan !== false) {
    fail("IaC scan must remain false until a supported IaC artifact exists");
  }
}
const threatFile = path.join(root, "THREAT-MODEL.md");
if (!fs.existsSync(threatFile)) fail("missing THREAT-MODEL.md");
else {
  const text = fs.readFileSync(threatFile, "utf8");
  for (const heading of headings) {
    if (!text.includes(heading)) fail("threat model missing " + heading);
  }
  if (!text.includes("<!-- threat-model-format: 1 -->")) {
    fail("threat model format marker is missing");
  }
}
const workflows = path.join(root, ".github", "workflows");
if (!fs.existsSync(workflows)) fail("missing .github/workflows");
else {
  for (const name of fs
    .readdirSync(workflows)
    .filter((item) => /\.ya?ml$/.test(item))) {
    const text = fs.readFileSync(path.join(workflows, name), "utf8");
    validateWorkflow(name, text);
  }
}
const securityFile = path.join(workflows, "security.yml");
if (!fs.existsSync(securityFile)) fail("missing security.yml");
else {
  const security = fs.readFileSync(securityFile, "utf8");
  for (const job of [
    "program-contract:",
    "gitleaks:",
    "dependency-scan:",
    "sast:",
    "zizmor:",
    "security-required:",
  ])
    if (!security.includes("  " + job)) fail("security.yml missing " + job);
  if (
    Boolean(harness?.containerScan) !== security.includes("  container-scan:")
  ) {
    fail("container scan does not match repository artifacts");
  }
}
if (errors.length) {
  for (const error of errors) console.error("ERROR: " + error);
  process.exit(1);
}
console.log("repository security program: PASS");
