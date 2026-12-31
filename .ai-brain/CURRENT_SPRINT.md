# CURRENT_SPRINT.md

> Living document of feature status + the immediate next-step roadmap.
> Update this file *before* committing new work, not after. Stale sprints are silent technical debt.
>
> Last updated: 2026-12-25 — Wave-10: CLI hardening (lock, 4xx retry, forms transport per stack, globals.css prompt, `--static` codegen, global `-y/--yes`) on `fix/cli-bugs`; tree-builder refactor on `refactor/tree-builder`; `.ai-brain/` re-verified against source on `docs/refresh-ai-brain`. All three branches unmerged — merging is the user's step. See §2 Step 0-W10.
> Earlier: 2026-05-15 — Wave-8 CLI documentation + cross-tool AI rules pass (`.ai-brain/CLI_REFERENCE.md`, `AGENTS.md`, `.cursor/rules/`, `CLAUDE.md`, `.github/copilot-instructions.md` — all richer command/flag help text in `afnoui-cli/src/cli/commands/*`).
> Wave 7 — 2026-05-15 — production readiness pass (DnD primitives → `components/dnd/*`, DnD variants → top-level `dnd/`, progress-shared → `components/ui/`, snippet type-safety contract, end-to-end `next build` in `test/`).
> Previous: 2026-05-10 — Wave-6 wrap-up (kanban-variant pipeline, sandbox-helper folder relocation, custom-DnD-only tables, schema-engine fit-view fix, form-export field-tab content fix, pinned-column UI hardening) **plus the Wave-6 follow-up** (pinned body-cell bleed-through fix via `zBase`/`--card`/`overflow: hidden`/`stackBias` and `/forms` variant-gallery field-file emission via `generateAllFiles`).
> Anchor commit reference: working tree against `8f5fba3 Fix: Fixed Table Cli Code Generation Issue` plus the post-summary refactor sweep and the Wave-7 production-readiness sweep.

---

## 1. Feature Status

### 1.1 Live (production-ready, snapshot-locked, registry-synced)

| Feature | Path | Notes |
|---|---|---|
| **Component Lab** (CSS-variable theme editor) | `app/(pages)/lab/page.tsx`, `app/components/lab/*` | 51 UI primitives. Live-edit CSS variables. Theme export to `globals.css`. |
| **Form Builder** (3 stacks: RHF / TanStack Form / Action) | `app/form-builder/`, `app/(pages)/form-builder/` | 25+ field types. Conditional logic. Async + infinite. Wizard / multi-tab / single layouts. JSON import/export. |
| **Form Variants** | `app/(pages)/forms/page.tsx` | Curated examples installable via `npx afnoui add forms/<slug>`. RTL/LTR across all three stacks (2026-12-28): header RTL toggle, builder "Right-to-left" switch, `FormConfig.dir`; unset follows the page's direction. |
| **Table Builder** | `app/table-builder/`, `app/(pages)/table-builder/` | Pinned columns (z-index biased per side), virtualization, server / client per-feature data modes, DnD reordering on the project's **custom Pointer DnD** (no `@dnd-kit/*`), grouped headers, row-detail dialog with sandboxed JS. |
| **Table Variants** | `app/(pages)/tables/page.tsx` | **26** variants (2026-12; 21 at Wave-6) live in `public/registry/variants/tables/*.json` (default-pin, expert-pinned-grouped, pinned-virtualized, sandbox-js-demo, server-crm, …). |
| **Kanban Builder** | `app/kanban-builder/`, `app/(pages)/kanban-builder/` | Three layouts (board / compact / swimlane), WIP limits, custom card fields, user-templated dialog with sandboxed JS. Uses the same custom Pointer DnD library as tables and the ui-builder. |
| **Kanban Variants** | `app/(pages)/kanban/page.tsx` | **16** variants (2026-12; 12 at Wave-6) live in `public/registry/variants/kanban/*.json` (personal-tasks, sprint-board, hiring-pipeline, content-calendar, infinite-scroll-demo, rtl-sprint-timeline, …). All installable via `npx afnoui add kanban/<slug>`; engine + custom DnD + sandbox helpers are pulled in transitively. |
| **Tree Builder** | `app/tree-builder/`, `app/(pages)/tree-builder/` | Node graph / tree / flow builder: 5 layouts, per-node actions (dialog, drawer, panel, route, table), edge labels, permissions, drop modes, custom node renderers. On the shared builder systems since Wave-10 (header, history, workspace, insights, diff, preview frame, export panels). |
| **Tree Variants** | `app/(pages)/trees/page.tsx` | **30** variants in `public/registry/variants/tree/*.json`, installable via `npx afnoui add tree/<slug>`; TreeCanvas engine + GraphToolbar pulled in transitively. |
| **UI Builder** (drag-and-drop page composer) | `app/ui-builder/`, `app/(pages)/ui-builder/` | 50+ components. Responsive breakpoints. Code export. **Unfinished — noindex, out of the sitemap, none of the shared builder systems. Deliberately parked (user, 2026-12).** |
| **Charts & Data Viz** | `app/components/ui/charts/*`, `app/(pages)/charts/<type>/page.tsx` | Bar / Line / Pie / Area / Radar / Scatter / Sankey / Bump / Funnel / Gauge / Heatmap / PolarArea / RadialBar / Treemap / Donut-Progress / Candlestick / Waterfall. RTL/LTR aware; unset `direction` follows the page (`useChartDirection`, 2026-12-29). |
| **Schema Engine** | `app/(pages)/schema-engine/` | JSON-schema visualizer with reactflow + dagre. |
| **Dashboard** (reference) | `app/(pages)/dashboard/page.tsx` | Stats cards + table + activity feed + quick actions. Demonstrates layouts. |
| **i18n** | `app/lib/i18n.ts` | 7 locales: en, es, fr, de, zh, ja, ar. RTL handling for ar via `RtlLayoutProvide`. Init renders `en` (matches SSR); the saved/browser language (`preferredLanguage`) is applied once after hydration. |
| **Theme system** | `app/contexts/ThemeContext.tsx`, `app/data/*` | Light / dark + uploadable presets. Live CSS-variable mutation. |
| **`afnoui` CLI** | `afnoui-cli/` | 15 commands: `add`, `init`, `form init`, `table · kanban · tree · dnd · chart init`, `update`, `transport`, `list`, `diagnose`, `doctor`, `clean`, `help`; global `--dry-run` `--debug` `--force` `-y/--yes`. **151/151** unit tests (2026-12-25, `fix/cli-bugs`). Sandbox-helper paths (`utils/cellJsRunner.ts`, `utils/rowDialogTemplate.ts`) routed via a dedicated `resolveUtilsHelperPath` to a sibling `<libBase>/utils/` folder so they don't collide with the `utils` alias (which points at `lib/utils.ts`) and don't pollute `components/tables/` for kanban-only installs. |
| **Registry pipeline** | `scripts/build-*-registry.ts`, `scripts/verify-*-registry-sync.mjs` | Forms / tables / kanban / tree / dnd / primitives / variants (358). `build-variants-registry.ts` emits every variant from in-app template tables (single source of truth). Seven sync verifiers + the CLI playground check gate CI. |

### 1.2 Partially baked (works but has known sharp edges)

| Feature | Sharp edge | Path |
|---|---|---|
| **`afnoui form init` for TanStack and Action stacks** | Has been less stress-tested than the RHF default. JSON-object input fields and date-helpers may have subtle differences. | `afnoui-cli/src/cli/commands/form.ts`, `app/forms/{tanstack-forms,action-forms}/*` |
| **`validate-installed-variants.ts`** | No longer needs a dev server (it serves its own registry via `next start` on :3105). Still not wired into CI, and it only typechecks installs with `VALIDATE_STRICT_TSC=1`. | `scripts/validate-installed-variants.ts` |
| **Chart Builder UI** | Builder UI does not exist yet — chart variants are hand-coded in `app/components/ui/charts/*` and registered via the variant registry pipeline (93 installable). Parked by the user (2026-12). | (not present) |
| **UI Builder code export for nested containers > 3 levels deep** | Generates correct code but the inspector’s drop targets get visually crowded. Existing TODO in `RenderNode.tsx`. | `app/ui-builder/RenderNode.tsx` |
| **`@tanstack/react-store` dependency** | Listed in `package.json` but currently unused. Reserved for the planned ui-builder selection store. | `package.json` |
| **CLI `--debug` output verbosity** | Inconsistent across commands. Some print full stack traces, others print one line. | `afnoui-cli/src/cli/commands/*` |
| **Registry caching on the CLI** | Currently disabled (`ENABLE_CACHE = false`). Re-installs to the same project re-download every JSON. | `afnoui-cli/src/lib/constants.ts` |

### 1.3 Ghost (planned, file scaffolds may exist, behaviour does not)

| Ghost feature | Why it’s ghosted | Where it would land |
|---|---|---|
| **Chart Builder** | Same shape as form/table/kanban builders. Needs a config schema, a builder canvas, an export tab, and a registry pipeline. | `app/chart-builder/` (does not exist). `chartVariants` alias already in `afnoui.json` — CLI half-ready. The kanban variant pipeline (Wave-6 above) is the template to copy. |
| **Theme registry as a CLI install target** | Currently themes are exported from the lab page and pasted into `globals.css`. The CLI’s `theme.json` exists but `afnoui add theme/<preset>` doesn’t. | `afnoui-cli/src/cli/commands/theme.ts` (does not exist) |
| **CLI `afnoui upgrade`** for in-place engine updates | Today users run `afnoui add forms/forms-contact --force` to refresh the engine. A dedicated upgrade command would be friendlier. | `afnoui-cli/src/cli/commands/upgrade.ts` |
| **Kanban "swimlane" layout JSON-import edge cases** | Imports a config but cards mapped to swimlanes with missing field references silently drop. | `app/kanban-builder/KanbanJsonImportDialog.tsx` |
| **Mobile breakpoint preview** in ui-builder | The breakpoint picker exists; mobile-first stacking semantics not yet validated against deeply nested grids. | `app/ui-builder/utils/codegen/responsiveClasses.ts` |
| **Per-component dependency tree visualizer** | An "see what `dialog` actually pulls in" page. Data is in `components.json` already. | (not present) |
| **CLI offline mode** with a snapshot of the registry | Pairs with caching. | (not present) |

---

## 2. The Next 10 Steps (hyper-detailed roadmap)

> These are immediate-priority moves in the order they should be tackled. Each step has explicit start/finish criteria.

### Step 0-W10 — DONE in Wave 10 (2026-12-25), on three unmerged branches

Started from a whole-codebase audit (`docs/refresh-ai-brain` records the drift it
found). Merge order: `fix/cli-bugs` → `refactor/tree-builder` → `docs/refresh-ai-brain`
(the docs branch is stacked on `fix/cli-bugs`). A local `test/merge-preview`
(`dev` + both code branches) merged with zero conflicts and passed every gate below.

**`fix/cli-bugs`** (main repo + `afnoui-cli`, same branch name in both):
- CLI: exclusive re-entrant install lock (past mistake 3.17); 4xx no longer retried
  or counted by the breaker (3.18); `afnoui transport` works on form variants and
  every stack × `--static` × transport combo installs the right engine (3.19,
  DECISION 1.21); no `globals.css` overwrite prompt on every add, no CI crash
  (3.20); `transport` refuses a variant that is not installed; global `-y/--yes`
  (DECISION 1.20, R-59); help/docs slugs fixed.
- Site: form `--static` pages compile and honour the transport (3.21); the form
  transport provider wiring is one helper; CLI playground knows `--yes` (R-58).
- Gates: CLI 151/151, repo 391/391, `verify:quick` exit 0, `VALIDATE_STRICT_TSC=1
  validate:variants` 358/358, `cd test && pnpm build` clean, plus a 968-check e2e
  matrix (3 form stacks × config/static × 4 transports with `tsc` per install;
  transport switch chains byte-identical to fresh installs; edge cases; `--yes`).

**`refactor/tree-builder`** (main repo only): the 1580-line page now has the
kanban/table shape (~290-line shell + components in `app/tree-builder/`), uses the
shared `useBuilderHistory` (new optional `clone`, so node render functions
survive), `BuilderPreviewFrame`, one `loadTemplate` path. Fixes the Export tab
generating from the template config instead of the edited one (3.22).
Browser-verified on the merged build.

**Found during the wave and fixed in the same wave** (user-approved follow-ups):
`init` now uses `add`'s write path and merges `afnoui.json` (past mistake 3.23);
a custom `aliases.forms` is respected, with form variant imports re-pointed at
install (DECISION 1.22); root and locked tree nodes are clickable again (3.24);
the SEO structured data says "Tree Builder (flow diagrams)"; the theme toggles no
longer cause a hydration mismatch; right-aligned controls no longer jump when a
scrollbar appears (`scrollbar-gutter: stable`, site only). Extra gates: init e2e
27/27 (3 layouts), custom-forms-folder e2e 66/66, regression matrix 968/968,
CLI 156/156.

### Step 0 — IN PROGRESS in Wave 9 — engine/variant transport seam (2026-08-08)

Wave-9 removes user-changeable code from the engine layer. Rules R-53 → R-56 and
DECISION 1.17 are the canonical write-up; this is the status board.

**Landed (gate green: verify:quick exit 0, 287/287 tests, lint 0 errors):**
- `app/forms/transport/*` (5 files) — `OptionsRequest` / `OptionsTransport` /
  `OptionsQueryAdapter` contracts, pure request builder, fetch default,
  React-state adapter reproducing react-query's 5-min/10-min cache, provider.
- `app/forms/hooks/useInfiniteOptions.ts` rewritten transport-agnostic. Names and
  return shapes unchanged, so all **20** field files that import it changed by
  zero lines.
- The **4** `action-forms` Combobox fields that called `axios` inline now use the
  shared hooks like their rhf/tanstack twins (~90 duplicated lines each removed).
- `app/tables/transport/*` (4 files) + `useRowApiActions.ts` — row-action fetch,
  toast policy and rollback now injected. `tableServices.ts` deleted (pure half →
  `transport/requestBuilder.ts`, fetch half → `transport/defaultTransport.ts`).
- Renames: `app/tables/useRowApiActions.hook.ts` → `useRowApiActions.ts`
  (`.hook.ts` suffix used nowhere else); `app/trees/types.d.ts` → `types.ts`
  (a `.d.ts` was being used as a source module).
- `grep -rn "axios\|@tanstack/react-query" app/forms app/tables app/kanban app/trees`
  now prints nothing.
- Rules propagated to `AI_AGENT_RULES.md` (§ 4b), `THE_DECISION_LOG.md` § 1.17,
  `ARCHITECTURE_OVERVIEW.md` § 7b, `STRUCTURAL_MAP.md`, `AGENTS.md`, `CLAUDE.md`,
  `.cursor/rules/afnoui.mdc`, `.github/copilot-instructions.md`.

**Landed — variant layering (R-55), all four families:**
- **tables** — `generateHook` split into `generateDataFiles`, emitting
  `services.ts` (every `fetch`) + `useTableData.ts` (state, optimistic updates,
  rollback). `useRowInteractions.ts` kept as a second hook file by design.
- **kanban** — `useCardChange.ts` → `hooks.ts`, new `services.ts`.
- **tree** — `handlers.ts` → `hooks.ts`, new `services.ts`.
- **forms** — added the missing hook layer (`hooks.ts` / `useFormSubmit`); the
  page called `formService.submitForm` directly before. `formService.ts` →
  `services.ts`, and it now uses `fetch` instead of axios, so shipped form
  variants dropped `axios` from `npmDependencies` (`["axios","zod"]` → `["zod"]`).
- Generated hooks deliberately do **not** catch: errors propagate so projects
  apply their own error class / status mapping. Fire-and-forget handlers are
  `async` + `await` rather than `void`-ed, so nothing floats.
- Conformance: 383 generated components scanned, **0** import `./services`;
  77 `services.ts` emitted (21 tables + 16 kanban + 30 tree + 10 forms).
- One source of truth confirmed: the variant galleries, the builder Export tabs
  and the registry JSONs all call the same generator functions.

**Remaining in Wave 9** (status 2026-12-25):
1. ~~CLI-gated axios / TanStack generation (R-56) + per-variant `npmDependencies`,
   with all tunables in a generated `constants.ts` (R-57).~~ Done (Aug 2026;
   per-stack form overrides in Wave-10).
2. Optional global error-handling layer — a third *orthogonal* axis wrapping at
   the hook boundary, default OFF. **On hold — the user has no UX answer yet; do
   not restart unasked**.
3. ~~Full R-52 gate incl. `validate:variants` and `cd test && pnpm build`.~~ Done
   in Wave-10 (no dev server needed any more).
4. ~~CLI command playground in each builder + variant page.~~ Done (Aug 2026).

### Step 0a — DONE in Wave 8 (recorded for traceability — 2026-05-15)

Wave-8 was a **CLI verifiability + cross-tool AI-rule** pass. Goal: every `afnoui` command discoverable, documented, and verifiable; every AI tool (Cursor, Codex, Claude Code, Copilot, Antigravity) reading from one canonical rule set.

- **Help text overhaul** — every `cli/commands/<cmd>.ts` got a `.summary()` + multi-line `.description()` with copy-pasteable examples covering forms (3 stacks), tables, kanban, charts, dnd. `program.ts` description now shows the quick-start menu. `help.ts` rewritten with grouped sections.
- **`.ai-brain/CLI_REFERENCE.md`** — authoritative single-page reference: every command, every flag, every alias key, every variant category (319 variants snapshot), and CI recipes.
- **Cross-tool rule scaffolding** (single source of truth = `.ai-brain/AI_AGENT_RULES.md`):
  - `AGENTS.md` at repo root — universal entry point (Cursor / Codex / Antigravity / agents.md convention).
  - `.cursor/rules/afnoui.mdc` + `.cursor/rules/cli.mdc` — Cursor-native rules with frontmatter, globs, `alwaysApply`.
  - `.github/copilot-instructions.md` — Copilot Chat repo-level instructions.
  - `CLAUDE.md` — Claude Code entry point.
  - All four delegate to `.ai-brain/AI_AGENT_RULES.md` + `.ai-brain/CLI_REFERENCE.md` rather than duplicating rules.
- **End-to-end production gate re-confirmed**: 213/213 vitest tests pass, 106/106 CLI tests pass, lint 0 errors / 45 warnings, all 4 registry verifiers pass, `validate:variants` installs 319/319 variants exit 0, `cd test && pnpm build` exits 0 with all static pages prerendered.

### Step 0a — DONE in Wave 7 (recorded for traceability — 2026-05-15)

Wave-7 was a **layout consistency + production-readiness** pass. Three structural moves landed together so the consumer directory tree matches the mental model "every variant family is a top-level sibling of `components/`":

- **DnD primitives** moved from `lib/dnd/*` to `components/dnd/*` on the consumer side. Source of truth (`app/components/ui/dnd/`) unchanged. Touched build scripts: `scripts/build-dnd-registry.ts`, `scripts/build-tables-registry.ts`, `scripts/build-kanban-registry.ts` (all rewrite `@/components/ui/dnd` → `../../components/dnd` now). Touched verifiers: the three `verify-*-registry-sync.mjs` `TARGET_TO_SOURCE` maps. Touched CLI: `isDndSystemInstalled` probe (`lib/dnd/index.ts` → `components/dnd/index.ts`); `installDndSystemShared` tip text.
- **DnD variants** moved from `components/dnd-examples/<slug>/<Pascal>Demo.tsx` to `dnd/<slug>/<Pascal>Demo.tsx` (top-level, sibling of `components/`). Mirrors forms / tables / kanban / charts. New CLI alias `dndVariants` (default `"dnd"`); added to `AfnoConfig.aliases`, `DEFAULT_CONFIG`, `inferMissingAliasFields`, `afnoAliasesForBaseDir`, and `VARIANT_ROOT_ALIASES` + new `if (norm.startsWith("dnd/"))` branch in `resolveRegistryOutputPath`. DECISION 1.13 explicitly marked **Superseded** by DECISION 1.15.
- **`progress-shared.tsx`** moved on the consumer side from `components/lab/progress/progress-shared.tsx` (and a brief intermediate at `components/ui/progress/progress-shared.tsx`) to **`components/ui/progress-shared.tsx`** — directly under `ui/`, mirroring `chart-primitives.tsx` and `form-primitives.tsx`. Single touched build script: `scripts/build-registry.ts` (`target` for the `progress-shared` entry). All 8 `progress-*` variant snippets in `app/registry/popover/progress-*.tsx` updated their import from `@/components/lab/progress/progress-shared` to `@/components/ui/progress-shared`.
- **Snippet type-safety contract** (NEW, locked in DECISION 1.15):
  - Every DnD variant snippet declares drag data as `type X = { … } & Record<string, unknown>` (NOT `interface X { … }`). Closed interfaces don't satisfy `T extends DragData = Record<string, unknown>` under consumer-side strict TS.
  - Drop zones spread `{...zoneProps}` only — `<div ref={zoneProps.ref} {...zoneProps}>` is now a hard build error (duplicate `ref`).
  - `react-day-picker` v10 API: `<Calendar autoFocus />` (NOT `initialFocus`).
- **End-to-end production gate** (NEW): `npm run validate:variants` now scaffolds `test/` with a full runnable Next.js app (`next.config.mjs`, `postcss.config.mjs`, `app/{layout,page,globals.css}`, `package.json` with `build`/`start`/`dev` scripts, `tsconfig.json` with Next plugin), installs all 319 variants, and the contributor runs `cd test && pnpm build` as the final gate. Reference baseline this wave: lint 0 errors / 45 warnings, vitest 213/213, CLI 105/105, validate:variants 319/319, `pnpm build` in `test/` clean.

Past mistake `THE_DECISION_LOG.md::3.14` captures the three TS errors that surfaced during Wave-7 and the lessons encoded against them.

### Step 0b — DONE in Wave 6 (recorded for traceability)
- `afnoui add kanban/<slug>` is no longer a 404 — `scripts/build-variants-registry.ts` emits 12 kanban variant JSONs from `app/kanban-builder/data/kanbanBuilderTemplates.ts`. New helper: `app/kanban-builder/utils/variantBundle.ts` (mirrors `table-builder/utils/variantBundle.ts`).
- Sandbox helpers (`cellJsRunner.ts`, `rowDialogTemplate.ts`) now ship at `utils/<file>` (not `components/tables/<file>`). CLI’s `resolveRegistryOutputPath` short-circuits `utils/<file>` paths into a sibling `<libBase>/utils/` folder.
- `tables.json` no longer ships `@dnd-kit/*` — the table engine consumes the project's custom `lib/dnd/*` (7 files: `DndContext.tsx`, `DropIndicator.tsx`, `dnd.css`, `index.ts`, `types.ts`, `useDraggable.ts`, `useDropZone.ts`). Build script rewrites the import from `@/components/ui/dnd` → `../../lib/dnd` at registry-build time.
- `app/table-builder/TablePreview.tsx`: pinned-column z-index biased per side (header `20 + stackBias`, filter `15 + stackBias`); filter cells `overflow-hidden` + input wrapper `min-w-0 max-w-full overflow-x-hidden`; sortable header label `min-w-0 flex-1 truncate` so resize handle stays usable.
- `app/schema-engine/SchemaCanvas.tsx`: `onInit` performs an immediate + RAF-deferred `fitView`; layout effect re-fits on `setTimeout(0)` after `ResizablePanel` settles. `min-h-0 min-w-0` on `ReactFlow` + page wrappers prevents the horizontal scroll the panel group used to leak.
- `app/form-builder/ExportTab.tsx`: each `requiredComponents.fieldComponents` entry now renders a `TabsContent` that pulls source via `getFieldFile(file, formLibrary)` — clicking a field tab now shows its actual code (used to render a blank panel).
- **(later in Wave 6)** `app/table-builder/TablePreview.tsx` body cells: `pinStyle()` gained a `zBase` parameter (header `20+stackBias`, filter `15+stackBias`, body `10+stackBias`); default background is now `hsl(var(--card))` (fully opaque, matches the `<Card>` chrome) with `overflow: hidden` to clip cell-internal overflow. New helper `computeStackBias()` extracts the per-side biasing math. Body cell `widthStyle` gained `maxWidth` (was missing — header already had it). Together this stops Buy/Sell `<Badge>`s from bleeding across the pinned ID column on `tables/tables-pinned-virtualized` during horizontal scroll.
- **(later in Wave 6)** `app/form-builder/utils/codegen/generateAllFiles.ts` now appends per-field-type registry files (`TextField.tsx`, `SelectField.tsx`, `DateField.tsx`, …) for every `usedFieldType`, sourced via `getRequiredComponents(config) → getFieldFile(file, library)`. Without this, `FormsCodePanel` in `/forms` silently dropped them. Companion cleanup in `app/form-builder/ExportTab.tsx`: removed the duplicate `requiredComponents.fieldComponents.map(...)` rendering — single source of truth now. 6 "file shape locked" snapshots in `tests/codegen/formCodeGenerator.test.ts` updated to the new shape.

### Step 1 — Resolve all `react-hooks/preserve-manual-memoization` lint warnings
**Status**: `pnpm lint` is at 0 errors / 44 warnings. Most warnings are `any` types and `next/image` suggestions, but a handful are React-Compiler memoization mismatches.
**Acceptance**:
- Run `pnpm lint --max-warnings=0` and triage each remaining warning.
- For each warning: either fix (extract optional-chained deps to stable locals; replace `useMemo`-with-side-effects with `useEffect`) OR add an inline disable with a justification.
**Files to scan first**: `app/ui-builder/RenderNode.tsx`, `app/ui-builder/InspectorPanel.tsx`, `app/table-builder/TablePreview.tsx`.
**Expected diff size**: small (≤10 files, ≤100 LOC).

### Step 2 — DONE in Wave 10 as the global `-y/--yes` flag (DECISION 1.20) — original plan below
**Why**: needed for CI runs of `validate-installed-variants.ts`.
**Acceptance**:
- `afnoui-cli/src/cli/program.ts` exposes a top-level `--non-interactive` flag.
- Every prompt site (`inquirer.prompt(...)` calls) reads `globalOpts.nonInteractive` and short-circuits with the default value.
- Add CLI tests asserting `--non-interactive` on `init` chooses defaults without prompting.
**Files**: `afnoui-cli/src/cli/program.ts`, `afnoui-cli/src/cli/commands/init.ts`, `afnoui-cli/src/cli/commands/add.ts`, `afnoui-cli/tests/unit/init.test.ts` (new).

### Step 3 — Wire `validate-installed-variants.ts` into a non-blocking CI job
**Why**: catches CLI install regressions that unit tests can’t.
**Acceptance**:
- A GitHub Actions matrix step that:
  1. `pnpm install`
  2. `pnpm run dev &` and wait for `localhost:3000/registry/components.json` to respond.
  3. `pnpm run validate:variants`
- The job is `continue-on-error: true` initially. After two green weeks, flip to a hard gate.
**Files**: `.github/workflows/validate-variants.yml` (new).

### Step 4 — Generate Chart Builder MVP (mirroring kanban-builder layout)
**Why**: largest gap in the "every visual primitive has a builder" story.
**Acceptance**:
- `app/chart-builder/` exists with `ChartBuilderGuide`, `ChartCanvas`, `ChartExportTab`, `ChartSettingsPanel`, `ChartJsonImportDialog`.
- `app/chart-builder/utils/{chartCodeGenerator.ts, chartSharedFiles.ts}` exist.
- `app/(pages)/chart-builder/page.tsx` exists; the landing page tile linking to `/charts` updates to `/chart-builder` once non-empty.
- Initial scope: bar + line + area + pie. Deeper variants (sankey, bump, gauge) later.
**Out of scope**: chart variants registry pipeline (Step 7).

### Step 5 — Add `afnoui upgrade` command
**Why**: clarifies the "refresh the engine after a registry update" workflow.
**Acceptance**:
- `afnoui upgrade` detects which engines (forms / tables / kanban) are installed, fetches their registry JSONs, and refreshes shared files.
- Prompts before overwriting user-modified files (use the existing managed-file marker).
- `--dry-run` shows a per-file diff (uses existing `diff` package).
**Files**: `afnoui-cli/src/cli/commands/upgrade.ts` (new), `afnoui-cli/src/lib/operations.ts` (extract `refresh*EngineSharedFiles` into a public surface).

### Step 6 — CLI registry caching with ETag invalidation
**Why**: removes the perf cost of `ENABLE_CACHE = false` while keeping correctness.
**Acceptance**:
- `afnoui-cli/src/lib/network.ts` records `ETag` per URL on the first fetch.
- Subsequent fetches send `If-None-Match`; on `304 Not Modified` reuse the cached body.
- Cache lives in `~/.afnoui-cache/<host>/<path>.json` with a versioning header (`CACHE_VERSION`).
- `afnoui clean` deletes it.
- Default OFF (preserve current stateless behaviour); enable via `AFNOUI_CACHE=1` or a future flag.
**Files**: `afnoui-cli/src/lib/network.ts`, `afnoui-cli/src/cli/commands/clean.ts`, `afnoui-cli/tests/unit/network.test.ts`.

### Step 7 — Chart variants registry pipeline
**Why**: parity with forms / tables / kanban so `afnoui add charts/<type>/<variant>` is a real command.
**Acceptance**:
- `scripts/build-charts-registry.ts` exists; emits `public/registry/charts.json` and `app/registry/chartRegistryGenerated.ts`.
- `scripts/verify-charts-registry-sync.mjs` exists.
- CLI parses `charts.json` (extends `parseTablesRegistry` shape).
- `afnoui-cli/tests/unit/registryShape.test.ts` adds `parseChartsRegistry` cases.
- `package.json` `verify:quick` chain extended.

### Step 8 — Type the CLI `--debug` output via a structured logger
**Why**: easier to grep, easier to test, friendlier to non-TTY consumers.
**Acceptance**:
- `afnoui-cli/src/lib/log.ts` exposes `log.info / log.warn / log.error / log.debug` with consistent fields (`scope`, `phase`, `meta`).
- All `console.log(chalk...)` calls in `afnoui-cli/src/lib/operations.ts` and `cli/commands/*` migrated.
- `--debug` prints JSON lines; absent flag uses chalk pretty output.
- Tests assert one log line per install phase.

### Step 9 — Extract per-builder registry templates to JSON files (instead of TS)
**Why**: today `app/{form,table,kanban}-builder/data/*Templates.ts` are huge TS files. Treating templates as data lets the export panel ingest user-uploaded templates symmetrically.
**Acceptance**:
- `app/{form,table,kanban}-builder/data/templates/<slug>.json` files exist.
- A small loader (`loadTemplates.ts`) imports them via `import.meta.glob` (Next 16 supports this) and validates with Zod at load time.
- The existing `data/*Templates.ts` becomes a thin re-export.

### Step 10 — Replace remaining hardcoded UI strings with i18n keys
**Why**: i18n coverage was expanded recently but isn’t exhaustive.
**Acceptance**:
- Run a one-off grep of every TSX file in `app/(pages)/**` and `app/{form,table,kanban,ui}-builder/**` for English-language strings ≥3 words long that aren’t already inside `t("…")`.
- For each, add a key to `app/lib/i18n.ts` (all 7 locales) and replace the hardcoded string.
- Add an ESLint custom rule (or a CI grep) that fails on regressions.

---

## 3. Standing Quality Gates (must always be green before merge)

These are not "next steps" — they’re the floor. Listed so future contributors know what to run.

```
pnpm run verify:quick
  └─ verify:forms-registry      ← scripts/verify-forms-registry-sync.mjs
  └─ verify:tables-registry     ← scripts/verify-tables-registry-sync.mjs   (13 shared files)
  └─ verify:kanban-registry     ← scripts/verify-kanban-registry-sync.mjs   (14 shared files)
  └─ verify:tree-registry       ← scripts/verify-tree-registry-sync.mjs     (7 embedded files)
  └─ verify:dnd-registry        ← scripts/verify-dnd-registry-sync.mjs      (7 shared files)
  └─ verify:charts-registry     ← scripts/verify-charts-registry-sync.mjs   (18 embedded files)
  └─ verify:theme-export-sync   ← scripts/verify-theme-export-sync.mjs
  └─ verify:cli-playground      ← scripts/verify-cli-playground-flags.ts    (R-58; afnoui-cli branch must match)
  └─ build:chart-ui-lab-sources (rewrites chartUiFullSourceGenerated.ts)
  └─ npx tsc --noEmit           (workspace, excludes afnoui-cli)
  └─ pnpm lint                   (workspace ESLint v9 flat config — floor: 0 errors; 38 warnings on 2026-12-25)
  └─ pnpm test                   (workspace Vitest — 391 tests on 2026-12-25)
  └─ pnpm run build:cli          (afnoui-cli tsc ONLY; run `cd afnoui-cli && npm test` for its 151 tests)

# Variant pipeline (must rerun after touching template files, codegen, or shared engine sources)
pnpm run build:tables-registry && pnpm run build:kanban-registry && pnpm run build:tree-registry && pnpm run build:dnd-registry && pnpm run build:variants-registry
# Emits 358 variants (2026-12-25): forms 10, tables 26, kanban 16, tree 30, dnd 9, charts 93, primitives 174.

# Production-equivalent gate (run before any release-shaped PR — Wave-10 baseline)
VALIDATE_STRICT_TSC=1 pnpm run validate:variants   # builds everything, serves on :3105, installs all 358 with the LOCAL CLI, tsc
cd test && pnpm build         # ← MUST succeed cleanly.

# Documentation cross-check (Wave-8 baseline — keep in sync with CLI changes)
# After any change to afnoui-cli/src/cli/commands/* OR afnoui-cli/src/lib/config.ts::DEFAULT_CONFIG
# update BOTH .ai-brain/CLI_REFERENCE.md AND afnoui-cli/src/cli/commands/help.ts in the same commit.
```

Plus `pnpm exec next build` — should compile cleanly. Recent baseline: 22.3s in `app/`, ~22s in `test/` for the all-variants scaffold.

---

## 4. Out-of-Sprint Backlog (good ideas, no commitment)

- Bun-native CLI binary (currently node only).
- VS Code extension that surfaces registry variants in the command palette.
- Per-variant Storybook export.
- A "diff against previous version" view in the export tabs.
- A markdown-based doc generator that consumes `.ai-brain/` for end-user docs (meta!).
- Server-actions form stack (next-safe-action) as a fourth option.
- WCAG audit pass on every UI primitive.

---

## 5. Communication conventions for AI agents continuing this work

When picking up a task from this file, an agent should:

1. **Read in order**: `CORE_IDENTITY.md` → `STRUCTURAL_MAP.md` → `DATA_AND_LOGIC_FLOW.md` → `THE_DECISION_LOG.md` → `CURRENT_SPRINT.md`.
2. **Pick a step**, not a feature description. Each step in §2 has explicit acceptance criteria.
3. **Update `CURRENT_SPRINT.md` in the same commit** when promoting a "Ghost" to "Partially baked" or to "Live", or when adding a step.
4. **Add to `THE_DECISION_LOG.md`** whenever a decision is made that future contributors might be tempted to reverse.
5. **Run `pnpm run verify:quick` before saying "done".** The standing quality gate is non-negotiable.
