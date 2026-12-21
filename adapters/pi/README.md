# Pi agents

Run `node ~/.agents/adapters/pi/install-agents.mjs` to install or refresh the Pi versions of the shared agents. Edit the prompts in `~/.agents/agents/`, not the installed copies. The installer translates tool names and refuses to replace an unmanaged agent with the same filename.

If Pi discovers the shared Claude definitions through its legacy `~/.agents` scan, add `"~/.agents/agents"` to `subagents.agentExcludeDirs` in `~/.pi/agent/settings.json`. Keep any existing exclusions. This keeps the legacy scan from selecting the Claude allowlists over the Pi copies.

The Pi copy of `codebase-locator` also uses pi-lens `symbol_search` and `module_report` for definitions and cross-file references. Run it as a background child with the installed pi-lens extension available. It retains `grep` and `find` for exact text and cold indexes.

Run `node --test ~/.agents/adapters/pi/install-agents.test.mjs` to check tool translation and local agent preservation.
