# CLAUDE.md — Claude Code instructions

> Anthropic's Claude Code looks for this file at the repo root. The substance
> lives in `AGENTS.md` and `.ai-brain/`; this file is a Claude-specific
> pointer that keeps token usage low.

**Read first:** `AGENTS.md` at the repo root.

## What this repo is

A registry-driven UI component library (Next.js 15 / React 19 / Tailwind v4)
plus its installable CLI (`afnoui` under `afnoui-cli/`). Files in `app/` are
the source of truth; `public/registry/*.json` is the generated wire format
shipped to consumer projects via `afnoui add`.

## Non-negotiable rules

1. Rebuild the matching registry generator whenever you edit `app/components/ui/**`,
   `app/forms/**`, `app/kanban/**`, `app/components/lab/dnd/variants/**`, or
   `app/registry/**`. The exact command is in `.ai-brain/AI_AGENT_RULES.md § R-00`.
2. `afnoui-cli/src/**` MUST NOT import from `app/**`. Encode frontend facts
   in the registry JSONs.
3. Banned deps: `@dnd-kit/*`, `redux`, `zustand`, `jotai`, `valtio`, `prettier`,
   `playwright`, `cypress`. See § R-04.
4. DnD drag-data: `type X = { id: string } & Record<string, unknown>`, never
   `interface X { id: string }` (§ R-32).
5. **No transport in the engine layer.** No engine/shared file may import `axios`,
   `@tanstack/react-query`, or any HTTP client. Requests are *described* by the
   engine and *sent* by the variant's `services.ts` (§ R-53, R-54).
6. **`component → hooks.ts → services.ts`** in every variant. A component never
   imports `services.ts`; only the hook layer calls services. `services.ts` is
   emitted for every variant, stub body included (§ R-55).
7. axios / TanStack Query are **CLI-gated opt-ins** — generated default is
   `fetch` + local state; the other paths are selected, not written (§ R-56).
8. **A CLI change updates the playground in the same commit.** Any new/renamed/
   removed command, subcommand or flag in `afnoui-cli/src/cli/**` must be
   reflected in `app/components/shared/cli-playground/commandSpecs.ts` — the
   site's interactive CLI reference. `pnpm run verify:cli-playground` fails the
   build on flag drift, but cannot check descriptions (§ R-58).
9. Production gate before "done":
   `pnpm lint && pnpm test && pnpm run build:cli && pnpm run verify:quick &&
    VALIDATE_STRICT_TSC=1 pnpm run validate:variants && cd test && pnpm build`
   (plus `cd afnoui-cli && npm test` for CLI changes — `build:cli` is tsc only).
10. **Every CLI prompt goes through `shouldPrompt(options)`** and has a stated
   unattended answer: `--yes` goes ahead on confirmations but keeps edited
   files; only `--force` replaces them (§ R-59).

## Deep references

- `.ai-brain/ARCHITECTURE_OVERVIEW.md` — source-verified walkthrough of the
  source→registry→CLI→consumer pipeline (the three layers, injection passes,
  topology mirror, file:symbol anchors). Read this to get oriented fast.
- `.ai-brain/AI_AGENT_RULES.md` — every rule, numbered (R-00 — R-59, F-01 — F-16).
- `.ai-brain/CLI_REFERENCE.md` — exhaustive CLI docs.
- `.ai-brain/STRUCTURAL_MAP.md` — the directory map.
- `.ai-brain/THE_DECISION_LOG.md` — decisions + past mistakes (don't repeat).
- `.ai-brain/CURRENT_SPRINT.md` — wave status + queued work.

## Style notes for Claude

- Prefer `Read` / `Grep` over guessing. The registry JSONs are large but they
  ARE the contract — opening them is usually faster than re-deriving.
- When in doubt about a flag or alias, run `node afnoui-cli/dist/index.js help`
  or open `.ai-brain/CLI_REFERENCE.md` — do not invent flags.
- Cite rule numbers in your explanations ("per R-32, drag-data uses the
  intersection type"). It makes the reasoning auditable.
