# Pi agents

Run `node ~/.agents/adapters/pi/install-agents.mjs` to install or refresh the Pi versions of the shared agents. Edit the prompts in `~/.agents/agents/`, not the installed copies. The installer translates tool names and refuses to replace an unmanaged agent with the same filename.

After adding, changing, renaming or removing a shared agent:

1. Update its model and thinking level in [agent-models.json](agent-models.json). The installer stops if an agent is missing from this file or no longer exists. Review and cleanup agents must match the [agent models table](../../skills/orchestration/references/routing.md#review-and-cleanup-agent-models).
2. Run the installer. It moves Pi copies of removed agents to `~/.pi/agent/agents-retired/`, where Pi does not load them.
3. Run the installer with `--check`. It changes nothing and fails if Pi is out of date.
4. If the agent uses a new model, add that model to `subagents.modelScope.allow` in `~/.pi/agent/settings.json`. Pi rejects models outside that list.

If Pi discovers the shared Claude definitions through its legacy `~/.agents` scan, add `"~/.agents/agents"` to `subagents.agentExcludeDirs` in `~/.pi/agent/settings.json`. Keep any existing exclusions. This keeps the legacy scan from selecting the Claude allowlists over the Pi copies.

The Pi copy of `codebase-locator` also uses pi-lens `symbol_search` and `module_report` for definitions and cross-file references. Run it as a background child with the installed pi-lens extension available. It retains `grep` and `find` for exact text and cold indexes.

Run `node --test ~/.agents/adapters/pi/install-agents.test.mjs` to check tool translation and local agent preservation.
