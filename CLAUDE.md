# Nasiya Platform

Read [docs/CONTEXT.md](docs/CONTEXT.md) before the first task of a session: what the product is today, where things are, the rules for money and tenant data, and which document to open for what. Documents in `docs/archive/` are history.

## Working rules

- Talk to the owner in Uzbek (Latin), in plain words. Code, commits and technical documents are in English.
- A big or unclear task starts with 2–4 multiple-choice questions, then a short plan, then the work. A clear one starts right away.
- One task per session or thread and one branch from `platform/foundation`. Change as little as the task allows; ask before adding a dependency.
- Test new logic. Finished work goes through the skills: `tekshir` (check), `korinish` (look at pages), `matn` (text in uz and ru), `chiqar` (release). The owner allows merging and deploying without asking once the checks pass; `chiqar` lists the cases that still need a question.

## Models and tokens

- Hard and medium work: Opus, high effort. Light, clearly specified work: hand it to the agent `light-worker` (Sonnet, high). Running checks, reading logs, looking something up: `quick-worker` (Haiku, medium). Do a step of one or two calls yourself; an agent costs more than that.
- Read line ranges, not whole files. Keep command output short (`npm run check` already does). Look at a picture once per change, not after every edit.

## Finding code: graphify

`graphify-out/graph.json` is a graph of the code, rebuilt locally and not committed. Ask it before searching or reading source, and tell subagents the same.

- Exact: `graphify def NAME`, `callers NAME`, `callees NAME`, `importers FILE`, `tests NAME`, `outline FILE`, `chain FROM TO`. They answer with `file:line`; read only those lines. `callers` is already checked with rg.
- Broad: `graphify query "<question>"`. One part of a document: `graphify section "<heading>"`.
- Run `graphify callers NAME` before changing a function others use, and `graphify update .` after adding, moving or renaming code.

## Cloud threads (Claude Project)

- First command: `bash scripts/cloud-setup.sh` (dependencies, PostgreSQL, `.env.local`, migrations, graph). After a pause run it again; it skips what is done.
- Prefix Node and graphify commands with `PATH=/opt/node24/bin:$HOME/.local/bin:$PATH`.
- PostgreSQL is 16 there; CI and the live site run 18.

@AGENTS.md
