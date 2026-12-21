# Codex CLI Adapter

This directory documents the Codex CLI-specific integration boundary.

## Managed Surface
- `~/.codex/AGENTS.md -> ~/.agents/AGENTS.md`
- [Codex user skills](https://developers.openai.com/codex/skills/) load from `~/.agents/skills/`. Check that hub first. Duplicating every skill into `~/.codex/skills/` is unnecessary.

## Capability Profile
- commands: `unsupported`
- agents: `bridged` through the shared `AGENTS.md` entry point
- hooks: local configuration in `~/.codex/hooks.json`, not guaranteed by the shared instructions
- MCP: `native`
- approvals: `native`
- session continuity: `bridged` through shared continuity helpers and project-local runtime state

## Capability Interpretation
- This profile describes what the hub currently manages for Codex, not every upstream Codex capability.

## Deliberately Not Managed
- `~/.codex/config.toml`
- `~/.codex/skills/.system/`

## Hook Bridge
Inspect the installed registration before claiming enforcement. This adapter does not install a Codex cleanup guard. For worktree operations use the [checked scripts](../../references/worktrees.md#verified-local-cleanup) even when no preflight runs.

## Model Routing

Codex CLI takes one session model from `--model` or the `model` key in `~/.codex/config.toml`. Spawned subagents use a separate model: `[agents] default_subagent_model` sets their default, an explicit model in the spawn request or in a custom agent file under `~/.codex/agents/` takes precedence, and when none of these set a model the subagent inherits the parent session's model and reasoning effort.

```toml
# ~/.codex/config.toml
[agents]
default_subagent_model = "gpt-6-luna"
```

The model router exposes a category-first recommendation contract with additive fields like `category`, `intent_kind`, `tier_hint`, `primary_model`, and `fallback_candidates`, while keeping legacy `tier` and `model` compatibility fields:

```bash
node ~/.agents/scripts/model-router.mjs route --input "implement auth feature"
# → { "model": "gpt-5.4-mini", "tier": "balanced", ... }
```

Before running `codex exec`, the codex skill can call the router to recommend the session model based on overall task complexity. `fallback_candidates` are advisory alternatives; Codex still has one active session model at a time.

## Canonical Boundary
- [AGENTS.md](../../AGENTS.md#authority-and-conflict-resolution) routes to the policy owners. Commands do not grant permission.
- AGENTS-routing compatibility is bridged through `~/.codex/AGENTS.md -> ~/.agents/AGENTS.md`.
