# AGENTS.md

> Universal entry point for AI coding agents working in this repo. Read by:
> Cursor, Cursor CLI, OpenAI Codex/Codex CLI, Google Antigravity, Aider,
> Continue, and any agent that follows the [agents.md](https://agents.md)
> convention. Tool-specific entry points (`.cursor/rules/`, `CLAUDE.md`,
> `.github/copilot-instructions.md`) delegate to this file and to `.ai-brain/`.

## You are working in: AfnoUI

A Next.js 15 / React 19 / Tailwind v4 component library + CLI distribution
system. Components are authored in `app/`, baked into `public/registry/*.json`,
and installed into consumer projects via the `afnoui` CLI under
`afnoui-cli/`.

## Required reading (in order, before any code edit)

1. **`.ai-brain/CORE_IDENTITY.md`** — who we are, what we ship, who consumes it.
2. **`.ai-brain/STRUCTURAL_MAP.md`** — the directory map. The CLI's behaviour
   is determined by this layout; do not move files without consulting it.
3. **`.ai-brain/DATA_AND_LOGIC_FLOW.md`** — how a component goes from source
   to consumer project. Read this if you touch a build script or a registry JSON.
4. **`.ai-brain/THE_DECISION_LOG.md`** — irrevocable architectural decisions
   and a list of past mistakes you must not re-introduce.
5. **`.ai-brain/AI_AGENT_RULES.md`** — numbered hard rules (R-00 to R-59) and
   a Forbidden-changes table (F-01 to F-16). Cite the rule number when you
   apply or explain it.
6. **`.ai-brain/CLI_REFERENCE.md`** — exhaustive `afnoui` CLI documentation:
   every command, every flag, every variant kind, every alias. Use this
   instead of guessing flag names.
7. **`.ai-brain/CURRENT_SPRINT.md`** — what wave we are in and what's queued.

## The five non-negotiables

1. **Registry is the wire contract.** Files inside `app/components/ui/**`,
   `app/forms/**`, `app/kanban/**`, `app/registry/**` MUST be paired with a
   rebuild of the matching registry generator in the same commit. Run
   `pnpm run verify:quick` before declaring done.
2. **CLI is independent of the frontend.** `afnoui-cli/src/**` MUST NOT
   `import` from `app/**`. If the CLI needs to know something about a
   component, encode it in `public/registry/*.json` at build time.
3. **No forbidden deps:** `@dnd-kit/*`, `redux`, `zustand`, `jotai`,
   `valtio`, `prettier`, `playwright`, `cypress`. (See AI_AGENT_RULES § R-04
   for rationale.)
4. **Strict TS, no `any` (except parser boundaries).** `interface X { id: string }`
   for snippet drag-data is BANNED — use
   `type X = { id: string } & Record<string, unknown>` (see § R-32).
5. **No transport in the engine layer.** No engine/shared file may import
   `axios`, `@tanstack/react-query`, or any HTTP client — the engine *describes*
   a request, the variant's `services.ts` *sends* it (§ R-53, R-54).
6. **`component → hooks.ts → services.ts`** in every variant. Components never
   import `services.ts`; only the hook layer does. Every variant gets a
   `services.ts`, stub body included (§ R-55).
7. **axios / TanStack Query are CLI-gated opt-ins.** Generated default is
   `fetch` + local React state; the other paths are selected by CLI flags, not
   hand-written. Mark them `TODO(cli-gated)` (§ R-56).
8. **A CLI change updates the site's CLI playground in the same commit.** Any
   command, subcommand or flag added/renamed/removed in `afnoui-cli/src/cli/**`
   must be reflected in `app/components/shared/cli-playground/commandSpecs.ts`.
   `pnpm run verify:cli-playground` gates the flag sets; descriptions are on you
   (§ R-58).
9. **Production gate before "done":** `pnpm lint && pnpm test && pnpm run build:cli
   && pnpm run verify:quick && pnpm run validate:variants && cd test && pnpm build`.

## Quick commands by task

| Task | Run |
|---|---|
| Add an AfnoUI primitive | add `app/components/ui/<name>.tsx` + its entry in `scripts/build-registry.ts` + lab demo → `pnpm run build:registry` |
| Add a primitive variant | add `app/registry/<primitive>/<slug>.tsx` → `pnpm run build:variants-registry` |
| Add a form variant | add `app/registry/forms/<slug>.tsx` (exports `formConfig`) → `pnpm run build:variants-registry` |
| Edit the form engine | edit `app/forms/**` → `pnpm run build:forms-registry` (there is no `generate:registry`) |
| Add a table / kanban / tree variant | add a template to `app/{table,kanban,tree}-builder/data/*Templates.ts(x)` → `pnpm run build:variants-registry` |
| Edit the table / kanban / tree engine | `app/tables/**` + `app/table-builder/TablePreview.tsx` / `app/kanban/**` / `app/trees/**` → `pnpm run build:tables-registry` / `pnpm run build:kanban-registry` / `pnpm run build:tree-registry` (the one for the engine you edited) |
| Add a DnD variant | edit `app/components/lab/dnd/variants/<slug>.tsx` → `pnpm run build:variants-registry` |
| Edit DnD primitives | edit `app/components/ui/dnd/*` → run BOTH `build:tables-registry` AND `build:kanban-registry` AND `build:dnd-registry` |
| Touch the CLI | edit `afnoui-cli/src/**` → `cd afnoui-cli && npm test && npm run build` |
| Bump the AfnoUI CLI publish | bump `afnoui-cli/package.json` version + `afnoui-cli/src/lib/constants.ts::CLI_VERSION` |

## How to use `afnoui` from this repo

The CLI is at `afnoui-cli/`. Built bin is `afnoui-cli/dist/index.js`.

```bash
# Run the local build
cd afnoui-cli && npm run build && node dist/index.js help

# Run end-to-end against the on-disk test project
npm run validate:variants                     # repo root
```

See `.ai-brain/CLI_REFERENCE.md` for every command, flag, and variant kind.

## If you cause a regression

1. Find the matching `Past mistake N.N` in `.ai-brain/THE_DECISION_LOG.md`.
2. If it doesn't exist, ADD it before you fix the code.
3. If it exists, cite it in your PR description (`fixes regression of past
   mistake 3.14`).
4. Update `AI_AGENT_RULES.md` if the rule that should have caught the
   regression was missing.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
