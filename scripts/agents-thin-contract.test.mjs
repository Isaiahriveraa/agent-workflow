import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { brokenReferences } from "./workflow-references.mjs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const hubRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const read = file => readFileSync(path.resolve(hubRoot, file), "utf8");

test("the entry guide stays under budget and routes specialized tasks directly", () => {
  const guide = read("AGENTS.md");
  assert.ok(guide.trim().split(/\s+/).length <= 1000, "entry guide exceeds 1,000 words");
  for (const topic of ["navigation", "worktrees", "ui-contract", "coding-contract"]) {
    assert.ok(guide.includes(`(references/${topic}.md)`), `missing route for ${topic}`);
  }
  // Existing callers also refer to these headings in prose, not just links.
  for (const heading of ["Pick the speed before coding", "Choose the worktree before implementation", "Communication"]) {
    assert.ok(guide.split("\n").includes(`## ${heading}`), `missing entry heading: ${heading}`);
  }
  for (const file of ["AGENTS.md", "skills/writing/SKILL.md"]) {
    assert.doesNotMatch(read(file), /longer than (?:a|one)\s+sentence/i);
  }
});

test("local workflow links, anchors and skill routes resolve", () => {
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z", "--", "*.md", ":(exclude)skills/synced/**"], {
    cwd: hubRoot, encoding: "utf8",
  }).split("\0").filter(Boolean);
  assert.ok(files.includes("AGENTS.md") && files.includes("skills/writing/SKILL.md"));
  assert.deepEqual(files.flatMap(file => brokenReferences(hubRoot, file, read(file))), []);
});

test("references distinguish live routes from examples and report source lines", () => {
  const source = [
    "[guide](AGENTS.md#pick-the-speed-before-coding) /skill:plan",
    "[missing](AGENTS.md#absent) /skill:no-such-skill",
    "```md", "[example](missing.md) /skill:example", "```",
    "[local](missing.md) [external](https://example.org)",
  ].join("\n");
  assert.deepEqual(brokenReferences(hubRoot, "README.md", source), [
    "README.md:2: AGENTS.md#absent", "README.md:2: /skill:no-such-skill", "README.md:6: missing.md",
  ]);
  assert.deepEqual(brokenReferences(hubRoot, "skills/icm-architect/assets/templates/plan.md",
    "[sample]({slug}.md) [broken](missing.md)"), ["skills/icm-architect/assets/templates/plan.md:1: missing.md"]);
});

test("the skill index routes only to available hub skills", () => {
  const index = read("skills/skill-index/SKILL.md");
  const routes = new Set([...index.matchAll(/\/skill:([\w-]+)/g)].map(([, name]) => name));
  assert.ok(routes.size > 0);
  for (const name of routes) read(`skills/${name}/SKILL.md`);
});

function checkDeliveryCommand(text) {
  assert.match(text, /AGENTS\.md#authority-and-conflict-resolution/);
  assert.match(text, /stop before any action not authorized/i);
  assert.doesNotMatch(text, /(?:automatically|always) (?:push|merge)|(?:review|walkthrough) approval authorizes (?:push|merge)/i);
}

test("a delivery command cannot override its own approval checkpoint", () => {
  const command = read("commands/wf-auto.md");
  assert.throws(() => checkDeliveryCommand(`${command}\nAutomatically merge after review.`), assert.AssertionError);
});

test("handoffs preserve user control of execution and publication", () => {
  assert.doesNotMatch(read("skills/recall/SKILL.md"), /spawn the agents below in parallel/i);
  assert.doesNotMatch(read("skills/prototype/SKILL.md"), /cleanup-worktree\.sh --force|pick approves the build/);
  assert.doesNotMatch(read("skills/code-review/references/complexity-revision.md"), /commit gate passes it/);
  for (const file of ["commands/wf.md", "commands/wf-auto.md"]) {
    checkDeliveryCommand(read(file));
  }
});

test("AGENTS.md points to the coding contract instead of carrying the code-quality essay", () => {
  const agents = readFileSync(path.join(hubRoot, "AGENTS.md"), "utf8");
  assert.ok(
    !agents.includes("Single responsibility (one reason to change)"),
    "the code-quality theory belongs in references/coding-contract.md, not the always-on AGENTS.md",
  );
});
