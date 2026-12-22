import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const writer = path.join(rootDir, "new-artifact.py");
const tempRoots = [];

afterEach(() => {
	for (const root of tempRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

function makeRepo() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "agents-artifact-"));
	tempRoots.push(root);
	execFileSync("git", ["init", "-q"], { cwd: root });
	return root;
}

function run(root, ...args) {
	return execFileSync("python3", [writer, ...args], { cwd: root, encoding: "utf8" });
}

function createdPaths(output) {
	return [...output.matchAll(/^Created: (.+)$/gm)].map((match) => match[1]);
}

function configure(root, target) {
	execFileSync("git", ["config", "--local", "agent.contextRoot", target], { cwd: root });
}

function invoke(root, ...args) {
	return spawnSync("python3", [writer, ...args], { cwd: root, encoding: "utf8" });
}

function assertBlocked(app, setting) {
	configure(app, setting);
	for (const args of [["--type", "plans", "calendar"], ["--type", "handoffs", "calendar"],
		["--recall"], ["--recall", "context/handoffs/calendar.md"]]) {
		const result = invoke(app, ...args);
		assert.notEqual(result.status, 0);
		assert.match(result.stderr, /agent\.contextRoot.*git config --local/s);
		assert.equal(result.stdout, "");
	}
}

function assertRouting(app, context) {
	const lookup = invoke(app, "--recall");
	assert.equal(lookup.status, 0, lookup.stderr);
	assert.equal(lookup.stdout, "");
	assert.equal(fs.existsSync(path.join(context, "handoffs")), false, "recall must not scaffold");
	const plan = invoke(app, "--type", "plans", "calendar");
	assert.equal(plan.status, 0, plan.stderr);
	assert.deepEqual(createdPaths(plan.stdout), [path.join(context, "plans", "calendar.md")]);
	const handoff = invoke(app, "--type", "handoffs", "calendar");
	assert.equal(handoff.status, 0, handoff.stderr);
	const [file] = createdPaths(handoff.stdout);
	assert.equal(path.dirname(file), path.join(context, "handoffs"));
	assert.equal(invoke(app, "--recall").stdout.trim(), file);
	assert.equal(invoke(app, "--recall", `context/handoffs/${path.basename(file)}`).stdout.trim(), file);
}

describe("project context routing", () => {
	it("uses the configured checkout rather than a stale context link", () => {
		const app = fs.realpathSync(makeRepo());
		const legacy = path.join(makeRepo(), "main", "context");
		fs.mkdirSync(path.join(legacy, "handoffs"), { recursive: true });
		const legacyNote = path.join(legacy, "handoffs", "calendar.md");
		fs.writeFileSync(legacyNote, "legacy");
		fs.symlinkSync(legacy, path.join(app, "context"));
		const context = fs.realpathSync(makeRepo());
		configure(app, context);
		assertRouting(app, context);
		const staleRecall = invoke(app, "--recall", legacyNote);
		assert.notEqual(staleRecall.status, 0);
		assert.match(staleRecall.stderr, /outside/);
		assert.deepEqual(fs.readdirSync(legacy), ["handoffs"]);
		assert.deepEqual(fs.readdirSync(path.dirname(legacyNote)), ["calendar.md"]);
	});

	it("rejects invalid, empty, or local-with-external-link settings without fallback", () => {
		const app = fs.realpathSync(makeRepo());
		const context = fs.realpathSync(makeRepo());
		fs.symlinkSync(context, path.join(app, "context"));
		for (const invalid of [path.join(app, "missing"), app, "", "local", "relative/path"]) {
			assertBlocked(app, invalid);
		}
		assert.deepEqual(fs.readdirSync(context), [".git"]);
	});

	it("keeps following an existing worktree link when the setting is unset", () => {
		const app = fs.realpathSync(makeRepo());
		const target = fs.realpathSync(makeRepo());
		const link = path.join(app, "context");
		fs.symlinkSync(target, link);
		assertRouting(app, link);
		assert.ok(fs.existsSync(path.join(target, "plans", "calendar.md")));
	});

	for (const setting of [undefined, "local"]) {
		it(`keeps notes under the current worktree when the setting is ${setting ?? "unset"}`, () => {
			const root = fs.realpathSync(makeRepo());
			if (setting) configure(root, setting);
			assertRouting(root, path.join(root, "context"));
		});
	}
});

describe("new-artifact.py", () => {
	it("creates a canonical timestamped ADR path with frontmatter", () => {
		const root = makeRepo();
		const output = run(root, "--type", "adr", "use postgres");
		const [file] = createdPaths(output);
		assert.match(file, /\/context\/adr\/\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_use-postgres\.md$/);
		const content = fs.readFileSync(file, "utf8");
		assert.match(content, /^---\ndate: \d{4}-\d{2}-\d{2}\ntitle: use postgres\ntype: adr\nstatus: proposed\n---/);
		assert.ok(content.includes("## Context"));
		assert.ok(content.includes("## Decision"));
		assert.ok(content.includes("## Consequences"));
	});

	it("uses shared profile headings and required metadata", () => {
		const root = makeRepo();
		const expected = {
			handoffs: ["## Active Goal", "## Open Questions or Blockers", "## Resume Here", "## Success Criteria"],
			research: ["## Workflow links", "## Question", "## Key Evidence", "## Options & Tradeoffs", "## Remaining Uncertainty"],
			reviews: ["## Rationale Table", "## Remaining Issues", "## Per-module Details"],
		};
		for (const [type, headings] of Object.entries(expected)) {
			const [file] = createdPaths(run(root, "--type", type, `sample ${type}`));
			const content = fs.readFileSync(file, "utf8");
			assert.ok(content.includes(`type: ${type === "handoffs" ? "handoff" : type === "reviews" ? "review" : type.slice(0, -1)}`));
			for (const heading of headings) assert.ok(content.includes(heading), `${type} missing ${heading}`);
			if (type === "handoffs") {
				for (const field of ["date", "author", "commit", "branch", "repository", "topic", "tags", "status", "last_updated", "last_updated_by", "type"]) {
					assert.match(content, new RegExp(`^${field}:`, "m"));
				}
			}
		}
	});

	it("accepts both review type aliases", () => {
		const root = makeRepo();
		for (const type of ["review", "reviews"]) {
			const [file] = createdPaths(run(root, "--type", type, `${type} sample`));
			assert.match(fs.readFileSync(file, "utf8"), /type: review/);
		}
	});

	it("preserves terminal-first grill orientation and transcript scaffolding", () => {
		const root = makeRepo();
		const [file] = createdPaths(run(root, "--type", "grill", "grill session"));
		const content = fs.readFileSync(file, "utf8");
		assert.ok(content.includes("## Opening Orientation"));
		assert.ok(content.includes("## Q&A Transcript"));
		assert.equal(content.includes("[!"), false);
		assert.equal(content.includes("[["), false);
		assert.ok(content.includes("## Summary"));
		assert.ok(content.includes("### Open Questions"));
	});

	it("creates canonical design, plan, and issue bundles with stable files", () => {
		const root = makeRepo();
		const designOutput = run(root, "--type", "designs", "checkout flow");
		const designRoot = path.join(root, "context", "designs", "checkout-flow");
		assert.deepEqual(fs.readdirSync(designRoot).sort(), ["00-index.md"]);
		assert.ok(designOutput.includes(path.join(designRoot, "00-index.md")));
		const design = fs.readFileSync(path.join(designRoot, "00-index.md"), "utf8");
		assert.match(design, /type: design/);
		for (const heading of ["## Situation and who", "## Opportunity", "## Success and worth it", "## Proposed experience", "## Scope and slices", "## Key nouns", "## Decisions", "## Open questions", "## Appendix: evidence", "## Appendix: original brain spill (private)"]) {
			assert.ok(design.includes(heading), `design missing ${heading}`);
		}
		assert.match(design, /Invest, explore more, defer, or stop/);

		const planOutput = run(root, "--type", "plans", "checkout flow", "--split");
		const planRoot = path.join(root, "context", "plans", "checkout-flow");
		assert.deepEqual(fs.readdirSync(planRoot).sort(), ["00-index.md"]);
		assert.ok(planOutput.includes(path.join(planRoot, "00-index.md")));
		const plan = fs.readFileSync(path.join(planRoot, "00-index.md"), "utf8");
		assert.match(plan, /type: plan/);
		for (const heading of ["## Ticket", "## Answers the ticket", "## Approach", "## Data", "## Security", "## Tests", "## Interface impact", "## Status"]) {
			assert.ok(plan.includes(heading), `plan missing ${heading}`);
		}
		assert.ok(plan.includes("**Plan status:** draft"));
		for (const field of ["Ticket", "Planned at", "In-scope files"]) {
			assert.ok(plan.includes(`**${field}:**`), `plan missing ${field}`);
		}
		assert.equal(plan.includes("## Concern map"), false);
		const planHeadings = [...plan.matchAll(/^## (.+)$/gm)].map((match) => match[1]);
		assert.ok(planHeadings.indexOf("Approach") < planHeadings.indexOf("Code baseline"));
		assert.ok(planHeadings.indexOf("Decisions") < planHeadings.indexOf("Current behavior"));
		assert.match(plan, /Done when/);

		const issueOutput = run(root, "--type", "issues", "checkout flow");
		const issueRoot = path.join(root, "context", "issues", "checkout-flow");
		assert.deepEqual(fs.readdirSync(issueRoot).sort(), ["001-checkout-flow.md"]);
		assert.ok(issueOutput.includes(path.join(issueRoot, "001-checkout-flow.md")));
		const issue = fs.readFileSync(path.join(issueRoot, "001-checkout-flow.md"), "utf8");
		assert.deepEqual([...issue.matchAll(/^## (.+)$/gm)].map((match) => match[1]), [
			"Done when",
		]);
		assert.doesNotMatch(issue, /mandatory|Mermaid|^Parent:/im);
		assert.match(issue, /who.*what.*why/i);
		assert.match(issue, /- \[ \] .*observable/i);
		assert.match(issue, /failure.*access.*where relevant/i);
		assert.equal(/^(Priority|Size|Blocked by):/m.test(issue), false);
		assert.equal(issue.includes("Tests pass · reviewed"), false);
		assert.equal(issue.includes("context/"), false, "published ticket text never references private working files");
		assert.equal(/^Status:/m.test(issue), false, "the Project alone owns status");
	});

	it("scaffolds experience discovery before tickets without inventing validation", () => {
		const root = makeRepo();
		const [file] = createdPaths(run(root, "--type", "designs", "find a study partner"));
		const content = fs.readFileSync(file, "utf8");
		for (const heading of ["## Situation and who", "## Proposed experience", "## Appendix: evidence", "## Scope and slices"]) {
			assert.ok(content.includes(heading), `design missing ${heading}`);
		}
		assert.match(content, /starting state, action, visible result/i);
		assert.match(content, /not tested/i);
		assert.match(content, /prototype.*question/i);
		assert.match(content, /optional.*diagram/i);
		assert.ok(content.includes("**Decided:**"));
		assert.ok(content.includes("**Open:**"));
		assert.deepEqual([...content.matchAll(/^## (.+)$/gm)].map((match) => match[1]), [
			"Situation and who", "Opportunity", "Success and worth it", "Proposed experience",
			"Scope and slices", "Key nouns", "Decisions", "Open questions",
			"Appendix: evidence", "Appendix: original brain spill (private)",
		]);
		assert.equal(fs.existsSync(path.join(root, "context", "issues")), false);
	});

	it("keeps a flat plan intact and refuses ambiguous layouts", () => {
		const root = fs.realpathSync(makeRepo());
		const [file] = createdPaths(run(root, "--type", "plans", "small change"));
		assert.equal(file, path.join(root, "context/plans/small-change.md"));
		fs.appendFileSync(file, "manual note");
		assert.ok(run(root, "--type", "plans", "small change").includes(file));
		assert.ok(fs.readFileSync(file, "utf8").endsWith("manual note"));
		assert.notEqual(invoke(root, "--type", "plans", "small change", "--split").status, 0);
		fs.mkdirSync(file.slice(0, -3));
		assert.notEqual(invoke(root, "--type", "plans", "small change").status, 0);
	});

	it("does not overwrite an existing bundle on rerun", () => {
		const root = makeRepo();
		const bundle = path.join(root, "context", "plans", "safe-rerun");
		run(root, "--type", "plans", "safe rerun", "--split");
		const index = path.join(bundle, "00-index.md");
		fs.appendFileSync(index, "\nmanual note\n");
		const output = run(root, "--type", "plans", "safe rerun");
		assert.match(output, /Already exists:/);
		assert.ok(fs.readFileSync(index, "utf8").includes("manual note"));
	});

	it("preserves terminal-first grill and glossary append behavior", () => {
		const root = makeRepo();
		const [grill] = createdPaths(run(root, "--type", "grill", "grill session"));
		const content = fs.readFileSync(grill, "utf8");
		assert.equal(content.includes("[!"), false);
		assert.equal(content.includes("[["), false);
		assert.ok(content.includes("## Summary"));
		assert.ok(content.includes("### Open Questions"));

		run(root, "--type", "glossary", "Order");
		const glossary = path.join(root, "context", "glossary", "glossary.md");
		run(root, "--type", "glossary", "Invoice");
		const glossaryText = fs.readFileSync(glossary, "utf8");
		for (const field of ["_Avoid_", "Relationships:", "Flagged ambiguities:", "Example dialogue:"]) {
			assert.ok(glossaryText.includes(field), `glossary missing ${field}`);
		}
		assert.ok(glossaryText.includes("**Order**:"));
		assert.ok(glossaryText.includes("**Invoice**:"));
	});

	it("scaffolds research with an architecture decision block that starts undecided", () => {
		const root = makeRepo();
		const [file] = createdPaths(run(root, "--type", "research", "--topic", "queue storage"));
		const content = fs.readFileSync(file, "utf8");
		assert.ok(content.includes("## Decision needed from you"));
		assert.match(content, /\*\*Status:\*\* UNDECIDED/);
	});

	it("accepts --topic and positional topics", () => {
		const root = makeRepo();
		const [file] = createdPaths(run(root, "--type", "research", "--topic", "caching layer"));
		assert.match(file, /caching-layer\.md$/);
	});
});
