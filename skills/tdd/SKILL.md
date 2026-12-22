---
name: tdd
description: "Use when the user wants a feature or fix built test-first. Runs red, green, refactor one test at a time."
---

# Test-Driven Development

Work one behavior at a time. Watch the test fail for the intended reason, make the smallest change that passes, then repeat. Keep the test as regression coverage.

When exploring the codebase, read the project's domain docs (`context/`, `CONTEXT.md`, and ADRs if they exist) so test names and interface vocabulary match the project's domain language.

## What a good test is

Tests verify behavior through public interfaces, not implementation details. Code can change entirely; tests shouldn't. A good test reads like a specification — "user can checkout with valid cart" tells you exactly what capability exists — and survives refactors because it doesn't care about internal structure.

Before choosing assertions, consult [tests.md](tests.md) for contract selection and examples. Use [mocking.md](mocking.md) when a real collaborator is unsafe, expensive, or hard to control. If a test pins an implementation detail, protect its useful guarantee first. Follow [test cleanup](../../references/test-cleanup.md) for rewrite and deletion permissions.

## Seams — where tests go

Choose the smallest boundary where a caller can observe the promised result. Follow the [delivery speed and approvals](../../AGENTS.md#pick-the-speed-before-coding) already in effect. TDD adds no approval step.

- **Small fix:** Use the existing contract and nearby tests. Start with the failing case without asking the user to pick a test location.
- **Full change:** Wait for technical approval and placement. Reuse the approved behavior and test boundaries without asking again.
- **Unsettled behavior:** If the choice changes what a caller can rely on, explain the competing outcomes and ask which one is required. If a local fix would change a shared contract, stop and reassess the speed first.

For example, a component test can prove that clicking Sign out requests logout. To prove the session ends, sign out and try to access a protected page.

## Anti-patterns

- **Implementation-coupled** — pins private methods, collaborator arrangements, or storage layout rather than a required outcome. Database assertions and interaction checks are valid when persistence or an external interaction is the contract under test; see [tests.md](tests.md). The tell: the test breaks when you refactor but behavior hasn't changed.
- **Tautological** — the expected result comes from the implementation under test, so it cannot independently establish correctness. Repeating the implementation's algorithm risks repeating its defect. Use independently justified expectations: known literals, worked examples, the specification, or properties; see [tests.md](tests.md).
- **Horizontal slicing** — writing all tests first, then all implementation. Bulk tests verify _imagined_ behavior: you test the _shape_ of things rather than user-facing behavior, the tests go insensitive to real changes, and you commit to test structure before understanding the implementation. Work in **vertical slices** instead — one test → one implementation → repeat, each test a **tracer bullet** that responds to what the last cycle taught you.

## Testing APIs

When three or more tests repeat the same setup — constructing the same object, wiring the same dependencies, seeding the same data — extract it into a **testing API**: a factory function or builder that captures the shared setup behind a simple call.

Testing APIs make tests cheaper to write and maintain:

- Constructor signatures change in one place, not thirty.
- Each test shows only what's unique about it — the setup noise is hidden.
- New tests are trivial to add because the factory offers a path of least resistance.

### Anatomy

Good testing APIs use **sensible defaults** with **explicit overrides**:

```typescript
// Testing API — a factory with defaults
function makeUser(overrides = {}) {
  return {
    id: crypto.randomUUID(),
    name: "Default User",
    email: "user@example.com",
    role: "customer",
    ...overrides,
  };
}

// Tests only mention what matters
test("admin can delete any post", () => {
  const admin = makeUser({ role: "admin" });
  expect(canDelete(admin, anyPost)).toBe(true);
});

test("customer can delete own post", () => {
  const owner = makeUser();
  const post = makePost({ authorId: owner.id });
  expect(canDelete(owner, post)).toBe(true);
});
```

Default values should be valid but obviously fake — `"Test User"`, `0`, `crypto.randomUUID()`. A test that uses the default shouldn't accidentally conflate the value with something meaningful.

### When to extract

- **3+ tests** repeat the same constructor or setup block → extract.
- **Setup chain** (create user → create cart → add items → create payment method) → extract each step as a factory for composition.
- **`beforeEach` is doing real work** → extract into a named factory. `beforeEach` is for resetting state, not constructing domain objects.

### What NOT to do

- **Don't share test helpers between test files when they encode file-specific assumptions.** Keep them local or in a `test-utils.ts` at the module level. Moving a factory into a shared file means naming it precisely (`makeAdminUser`, not `makeUser`) and committing to its API across consumers.
- **Don't expose test helpers from your library's public API.** They belong in the test suite, not to external consumers.
- **Don't hide the critical value.** If a test is about a specific email address, pass it as an override, not buried in a default.

## Rules of the loop

- **Red before green.** Write the failing test first, then only enough code to pass it. Don't anticipate future tests or add speculative features.
- **One slice at a time.** One seam, one test, one minimal implementation per cycle.
- **Refactor on green.** Keep cleanup separate from the change that makes the test pass. Follow the selected speed's review requirements.

## Workflow

### 1. Choose the first behavior

Name the caller, expected result, and plausible defect the test must catch. For a new module, use the approved [interface contract](../codebase-design/SKILL.md#designing-a-new-module) before writing its implementation.

### 2. Exercise one behavior

Write one test through the chosen interface. Run it and confirm the failure exposes the missing behavior, not a broken fixture. Make the smallest change that passes. Repeat for the next behavior.

### 3. Refactor (after all tests pass)

After all tests are green, look for refactoring opportunities:

- [ ] Extract duplication
- [ ] Deepen modules (move complexity behind simple interfaces)
- [ ] Apply SOLID principles where natural
- [ ] Run tests after each refactor step

**Never refactor while RED.** Get to GREEN first.

## Checklist Per Cycle

- [ ] Test describes behavior, not implementation
- [ ] Test uses public interface only
- [ ] Test would survive internal refactor
- [ ] A named plausible behavioral defect would make the test fail
- [ ] Expectations are independently justified, not derived from the implementation under test
- [ ] Code is minimal for this test
- [ ] No speculative features added
- [ ] Setup duplication extracted into a testing API when 3+ tests share it
