# UI design system

Before designing or implementing UI, inspect the project's components, token definitions and existing checks. Reuse existing components. Choose semantic tokens by role (for example, `text-muted`), not raw color or spacing values. Don't introduce a design system as part of an unrelated change.

For shared components, document when and how to use them. Use strict, type-safe props to rule out unsupported combinations where the stack supports it.

Use lint rules and CI checks that fail on component or token misuse. Reuse existing checks and add missing enforcement within scope. If adding it would widen the task, report the gap and propose the smallest check separately. Verify the affected UI and report which checks ran.

For visual decisions, follow [UI design](../skills/ui-design/SKILL.md). For motion, use [animate](../skills/animate/SKILL.md).
