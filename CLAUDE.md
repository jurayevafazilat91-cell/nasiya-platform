## GRAPHIFY PROTOCOL (MANDATORY)
- **Query First:** Never blind-`Read` or `Grep` indexed files. Query `graphify` (`query`, `def`, `callers`, `callees`, `chain`) or MCP (`query_graph`, `affected`, `shortest_path`) first; read ONLY targeted `file:line` ranges.
- **Blast Radius:** Before editing any symbol, run `graphify callers` or `affected`.
- **Sync:** Run `graphify update .` after structural edits.

## Cloud threads (Claude Project)
- First command of a thread: `bash scripts/cloud-setup.sh`. It installs dependencies, starts PostgreSQL, writes `.env.local`, applies migrations and builds the graphify graph.
- Prefix Node and graphify commands with `PATH=/opt/node24/bin:$HOME/.local/bin:$PATH`. After a pause run the script again: it starts PostgreSQL and skips what is done.
- Before calling work done: `npm run lint && npm run typecheck && npm test && npm run build`.
- PostgreSQL is 16 in the cloud; CI and Render run 18.

<!-- Claude Code reads AGENTS.md on its own only when there is no CLAUDE.md, so import it. -->
@AGENTS.md

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
