import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const hubRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("AGENTS.md points to the coding contract instead of carrying the code-quality essay", () => {
  const agents = readFileSync(path.join(hubRoot, "AGENTS.md"), "utf8");
  assert.ok(
    !agents.includes("Single responsibility (one reason to change)"),
    "the code-quality theory belongs in references/coding-contract.md, not the always-on AGENTS.md",
  );
});
