# THE_DECISION_LOG.md

> Permanent record of architectural decisions, what was rejected, and the workarounds future contributors must NOT "fix".
> Format: each decision is dated and has a `Status` (Accepted / Superseded / Reverted). When a decision is superseded, leave the original entry — append a new one referencing it.

---

## Section 1 — Architecture Debt (decisions deliberately deferred)

### 1.1 [Accepted] No global state library
**Decision**: Builder canvas state lives in `useBuilderHistory` (a `[past, present, future]` tuple per builder page). UI state stays local. Server state goes through TanStack Query.

**Rejected alternative**: Zustand / Redux Toolkit / Jotai.

**Reasoning**:
- The builder’s only meaningful state is *one* config object. A 60-line custom hook beats pulling a global-store dependency for a single value.
- Forms, tables, kanban builders are siblings — they never share state. There is nothing global to globalise.
- Theme + i18n already use React context with no perf issues.

**When to revisit**: when a third independent builder needs to share state with one of the existing builders. Not before.

---

### 1.2 [Accepted] No backend, no auth, no persistence
**Decision**: The website ships zero backend code. Builders are 100% client-side; export is the only persistence mechanism.

**Rejected alternative**: Save drafts to localStorage. Save drafts to a backend with accounts.

**Reasoning**:
- Auth + storage are 10× the surface area we’d be willing to maintain.
- localStorage drafts get corrupted across schema changes (config shape evolves quarterly). The blast radius is too large.
- The JSON import/export dialog is the explicit save path. Users who want versioning use git.

---

### 1.3 [Accepted] Stateless CLI (no `.afnoui-cache/`)
**Decision**: `ENABLE_CACHE = false` in `afnoui-cli/src/lib/constants.ts`. Every install hits the network.

**Rejected alternative**: Cache registry JSONs by ETag.

**Reasoning**:
- CI environments hate persistent caches across runs (cause non-deterministic builds).
- Registry JSONs are small (forms.json ~500KB, kanban.json ~92KB). Even on bad connections this is sub-second.
- A stale cache is far worse than a slow network — silent drift between what the user sees in the export tab and what the CLI installs.

**When to revisit**: when registry JSONs cross 5MB or users start asking for offline-mode installs.

---

### 1.4 [Accepted] No Prettier
**Decision**: ESLint flat config (v9) only. No Prettier, no `.prettierrc`.

**Rejected alternative**: Prettier with `eslint-config-prettier`.

**Reasoning**:
- Prettier reformats *everything* on save → noisy diffs in PRs.
- Most of our generated code is byte-locked by snapshot tests; Prettier reformatting would break snapshots constantly.
- Manual review catches the formatting drift we care about.

**When to revisit**: when the team grows past ~5 active contributors and merge conflicts on whitespace become real.

---

### 1.5 [Accepted] Custom DnD library instead of @dnd-kit
**Decision**: Pointer-event-based DnD library at `app/components/ui/dnd/` (`DndContext`, `useDraggable`, `useDropZone`, `DropIndicator`, `dnd.css`). Zero external dependency. Used by **kanban + tables + ui-builder** — three independent consumers, one library.

**Rejected alternative**: `@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities`.

**Reasoning**:
- @dnd-kit pulls 3 packages, ships ~30KB minified. We use DnD in 3 places (kanban, ui-builder, table rows) and need only ~600 lines of logic.
- @dnd-kit’s RTL handling required wrapping every consumer in extra boilerplate.
- Our Pointer API approach handles autoscroll, prefers-reduced-motion, and RTL index resolution natively.

**Cost**: We own a small DnD codebase. We must keep it documented and tested (via the kanban, tables, AND dnd registry verifiers — all three ship the files to user projects). `tables.json`, `kanban.json`, and `dnd.json` all embed the 7 DnD primitives in their `shared` arrays; their build scripts rewrite the source-side `@/components/ui/dnd` import to `../../components/dnd` (Wave-7 — was `../../lib/dnd` before) so the file lands at the consumer's `<componentsBase>/dnd/*` and resolves naturally.

**Forbidden change**: Do NOT add `@dnd-kit/*` back as a dependency. If you need a new DnD primitive, extend `app/components/ui/dnd/`. (Past mistake 3.6 below traces what regressed when `tables.json` accidentally kept the `@dnd-kit/*` deps.)

---

### 1.6 [Accepted] No e2e test framework
**Decision**: No Playwright, no Cypress, no Puppeteer.

**Rejected alternative**: Playwright with a small smoke suite for builders.

**Reasoning**:
- The visual builders ARE the e2e harness. If a regression breaks the canvas, you see it within seconds in dev.
- We have 213 unit tests + 100 CLI tests + 4 registry verifier scripts + `validate-installed-variants.ts` (which actually runs the CLI against a live dev server and asserts results). That’s a strong floor.
- Playwright on Windows + Next 16 + TanStack Query was historically flaky for similar projects.

**When to revisit**: when we have a billing/auth flow or any user-data path. Currently we have neither.

---

### 1.7 [Accepted] React Hook Form + TanStack Form + useActionState — three stacks, not one
**Decision**: Maintain three form stacks. Each is shipped via the CLI separately.

**Rejected alternative**: Pick one. Tell users to deal with it.

**Reasoning**:
- Real teams choose form libraries for non-technical reasons (existing codebase, hiring market, framework opinions). Telling them to migrate is a non-starter.
- The codegen split (`form-builder/utils/codegen/staticPages/{rhf,tanstack,action}.ts`) keeps stack-specific code physically isolated. Snapshot tests prevent cross-contamination.
- The registry has `formStackInstall` per stack — a small JSON object per variant — not three separate registries.

**Cost**: 3× the snapshot surface area for form codegen. Acceptable — caught by `formCodeGenerator.test.ts`.

---

### 1.8 [Accepted] Recharts, not visx / nivo / d3-direct
**Decision**: All charts wrap Recharts in `app/components/ui/charts/<type>.tsx`.

**Rejected alternative**: visx (composable but lower-level), nivo (heavier), pure d3 (we’d be reimplementing Recharts).

**Reasoning**:
- Recharts gives accessible defaults and respects `direction` more politely than visx out of the box.
- One library means one mental model for chart authors and one set of theme tokens.

**Cost**: Some chart variants we want (e.g. polar-area with custom interactions) need heavier wrapping.

---

### 1.9 [Accepted] CLI is a separate npm package, not a workspace package
**Decision**: `afnoui-cli/` has its own `package.json`, its own `tsconfig.json`, its own `dist/` (committed). Not a pnpm workspace member.

**Rejected alternative**: pnpm workspace with the CLI as `@afnoui/cli`.

**Reasoning**:
- Workspace setups make publishing complicated (dist resolution, `pnpm publish` quirks, dual-mode imports).
- We want the CLI testable in total isolation. A workspace would let it accidentally import from `app/`.
- Hard rule enforced by grep: `afnoui-cli/src` has zero imports from outside its directory (other than npm packages).

**Cost**: Two `node_modules`, two test runs in CI. Manageable.

---

### 1.10 [Accepted] Single registry, three generators
**Decision**: Forms / tables / kanban each have their own registry build script (`generate-registry.ts`, `build-tables-registry.ts`, `build-kanban-registry.ts`). They all output into one `public/registry/` directory.

**Rejected alternative**: One mega-script that builds everything.

**Reasoning**:
- Each script encodes domain-specific install metadata (form has `stackInstall`, table has `tableInstall.optionalPeers`, kanban has its own `KanbanRegistryInstallSpec`).
- Independent rebuilds let CI skip unchanged categories.

**Cost**: 3 `pnpm run build:*-registry` commands. Aliased as `pnpm run build` chains.

---

### 1.11 [Accepted] `utils/<file>` registry paths bypass the `utils` alias
**Decision**: When a registry-shared file path begins with `utils/` (`cellJsRunner.ts`, `rowDialogTemplate.ts`), `resolveRegistryOutputPath` (`afnoui-cli/src/lib/helpers/installPaths.ts`) routes it through a dedicated `resolveUtilsHelperPath` that targets a sibling `<libBase>/utils/` folder — **NOT** the `utils` alias.

**Rejected alternative**: Reuse the existing `utils` alias entry (which points at `lib/utils.ts` for the cn helper).

**Reasoning**:
- The `utils` alias is conventionally a *single file* (`lib/utils.ts` or `app/lib/utils.ts`) that owns `cn(clsx, twMerge)`. Treating it as a directory would have created `lib/utils/cellJsRunner.ts` next to `lib/utils.ts` — folder/file collision on case-insensitive filesystems and `tsc` resolution ambiguity.
- A kanban-only install (`afnoui add kanban/<slug>`) used to drop sandbox helpers into `components/tables/`, dragging in a stray `tables/` directory the user never asked for. The `utils/` route is shared cleanly between table installs and kanban installs.
- The router is layout-aware: app-dir → `app/utils/`, src-rooted → `src/utils/`, flat → `utils/`. Inferred from the existing `aliases.lib` (no new config field needed).

**Forbidden change**: Do NOT relocate these helpers back under `components/tables/`. The build scripts (`scripts/build-tables-registry.ts`, `scripts/build-kanban-registry.ts`) have hardcoded `targetPath: "utils/<file>"` plus matching import-rewrite regexes (`from … "../../utils/<file>"`).

---

### 1.12 [Accepted] Variant bundles ship pre-rewritten relative imports
**Decision**: Charts / tables / kanban variant JSONs embed code with imports already rewritten to *relative* paths (`../../components/tables/…`, `../../utils/cellJsRunner`, …). The CLI `writeRegistryOutputFile` skips `rewriteAliasedImportsToRelative` for these variant categories.

**Rejected alternative**: Ship variants with `@/components/...` aliases and let the CLI rewrite at install time (the path forms / non-variant files take).

**Reasoning**:
- Variant bundles cross *two* alias roots in a single file (e.g. a kanban variant references both `kanban/<slug>` siblings and the engine in `components/kanban/*`). The CLI's per-import rewriter would need to know the variant's *own* install location to emit correct `../../` counts. Doing it at build-time, where we know the relationship, is simpler and snapshot-testable.
- Keeps the CLI's transform layer single-purpose: it only handles top-level alias swaps (`@` → `~`, `app/` → `src/`, etc.), never directory-relative computation.

**Forbidden change**: Do NOT add the chart / table / kanban variant categories to the `rewriteAliasedImportsToRelative` branch in `operations.ts::writeRegistryOutputFile`. Past mistake 3.7 records what happens when this guard is missing.

---

### 1.13 [Superseded by 1.15] DnD variants used to ship under the `components` alias
**Decision**: `public/registry/variants/dnd/<slug>.json` writes a single file at logical path
`components/dnd-examples/<slug>/<Pascal>Demo.tsx`. The CLI's existing `components`-alias router
handles routing; no new alias is introduced. Imports inside the snippet are pre-rewritten to
relative `../../../lib/dnd` + `../../../lib/utils` (per 1.12).

**Rejected alternative**: Add a fourth variant-style alias (`dndVariants`) alongside
`{form,table,kanban,chart}Variants` and a matching branch in `installPaths.ts`.

**Reasoning**:
- The CLI must stay **independent of frontend changes**: per the project mandate, frontend can
  iterate on `/dnd` routes / snippets at will without bumping CLI version. Reusing the
  well-known `components` alias means *zero* CLI churn for every new DnD variant we add.
- Charts / tables / kanban each carry distinct *runtime engines* alongside their variants
  (chart-primitives, table engine, kanban engine) — they earn their dedicated aliases.
  DnD variants are pure *example files*; the engine (`lib/dnd/*`) ships via the existing
  tables.json / kanban.json `shared` arrays, or `afnoui init`.
- The relative `../../../lib/{dnd,utils}` path resolves identically across app-dir
  (`app/components/.../Demo.tsx` → `app/lib/dnd`), src-dir, and flat layouts because the
  `components` ↔ `lib` sibling relationship is fixed by the standard `afnoui.json`.

**Forbidden change** (originally): Do NOT add a `dndVariants` alias or a `dnd/<slug>/...` branch to the
CLI's `installPaths.ts`. If a future variant ships an engine of its own, write that engine
as a `shared` array on a new top-level registry JSON instead.

**Why superseded**: real-world layout convention put forms / tables / kanban / charts / dnd
all at the top level of the consumer project (sibling of `components/`), so DnD was the
odd-one-out hiding under `components/dnd-examples/`. Wave-7 (DECISION 1.15) promotes DnD to
match the rest. The `dndVariants` alias the original "forbidden change" warned about is now
the right call.

---

### 1.14 [Accepted] The Pointer DnD library has its own standalone registry (`dnd.json`)
**Decision**: Ship the 7-file Pointer DnD primitives (`components/dnd/index.ts`, `DndContext.tsx`,
`useDraggable.ts`, `useDropZone.ts`, `DropIndicator.tsx`, `types.ts`, `dnd.css` — Wave-7,
were under `lib/dnd/` originally) as a **dedicated registry** at `public/registry/dnd.json`,
built by `scripts/build-dnd-registry.ts` and parsed by `parseDndRegistry` on the CLI side.
Two consumer surfaces:

1. `afnoui init --dnd` — full project init AND the DnD subsystem. The single command
   advertised on every `/dnd/*` lab page's prereq banner (via `getAfnouiDndInitCommand`).
2. `afnoui add dnd/<slug>` — auto-installs the DnD primitives first (via the new
   `ensureDndSystemForVariantSlugs`), then writes the variant example.

**Rejected alternative A**: "The kanban / tables registries already ship `lib/dnd/*` —
just rely on those." A user who only wants DnD shouldn't have to run
`afnoui add kanban/<variant>` (and accept the kanban runtime + 11 UI peers) to get the
primitives. Coupling unrelated subsystems makes `afnoui add dnd/…` unsurprising only by
accident.

**Rejected alternative B**: "Inline the DnD primitives into each variant snippet." The
variants weigh in at ~80–300 lines each; the engine is ~1.4 KLoC across 7 files.
Duplicating the engine per variant inflates registry JSON 9×, breaks idempotency
(every variant install would prompt about conflicts on subsequent variants), and forks
the runtime — a bug fix would have to be applied 9 times.

**Reasoning**:
- The DnD primitives are a genuine reusable library — they were already shipped by
  `kanban.json` and `tables.json` because those engines depend on them. Promoting them
  to their own `dnd.json` makes that fact explicit and lets the CLI install them
  *without* dragging in a kanban or table runtime.
- The registry-build pipeline already supported the shape (`{ dndInstall, shared }`
  mirrors `kanbanInstall` exactly). Adding a third instance was ~150 lines of
  byte-for-byte parallel code in the CLI (`parseDndRegistry`, `installDndSystemShared`,
  `ensureDndSystemForVariantSlugs`, `refreshDndEngineSharedFiles`,
  `isDndSystemInstalled`). Maintenance cost: zero — the kanban-side functions are the
  template, and the verify scripts can be cloned 1:1 when we add `verify:dnd-registry`.
- `dndInstall.uiComponents = ["utils"]` (not `["button", "card", …]` like kanban)
  because the DnD primitives themselves don't import any UI components — only the `cn`
  helper. Variant snippets that need icons get `lucide-react` from
  `dndInstall.npmDependencies`.
- The three sources of `lib/dnd/*` (`tables.json`, `kanban.json`, `dnd.json`) all read
  from the same canonical `app/components/ui/dnd/` source. After any of the three
  build scripts run, the file bytes are identical; the CLI's idempotency check ("local
  content matches remote content") silently skips writes when the second registry
  installs over the first.

**Forbidden change**:
- Do NOT delete the duplicated `lib/dnd/*` entries from `kanban.json` / `tables.json`
  "for DRY". Those entries make `afnoui add kanban/<variant>` work without ALSO running
  `afnoui init --dnd`. Their identical content is the contract.
- Do NOT add `installComponent("dnd-primitives", …)` to install the engine via the
  generic component pipeline — the engine is multi-file (7 files across `lib/dnd/`)
  and includes a `.css` file; the generic `installComponent` does NOT handle CSS, and
  it lives under the `ui` alias root, not `lib`. The dedicated installer is the right
  shape.
- The `init` command's bail-out for "already initialized" projects MUST still honor
  `--dnd` — if the user runs `afnoui init --dnd` against an already-initialized
  project, install only the DnD subsystem. Don't `return` early.

---

### 1.15 [Accepted] Wave-7 layout: DnD primitives → `components/dnd/*`, DnD variants → top-level `dnd/`, `progress-shared` → directly under `ui/`
**Decision** — three sibling moves applied together so the consumer project's directory
tree is shaped consistently:

| What | Old consumer location | New consumer location |
|---|---|---|
| Pointer DnD primitives (7 files) | `lib/dnd/*` | **`components/dnd/*`** |
| DnD variants (9 demos) | `components/dnd-examples/<slug>/<Pascal>Demo.tsx` | **`dnd/<slug>/<Pascal>Demo.tsx`** (top-level, sibling of `components/`) |
| Progress shared utilities | `components/lab/progress/progress-shared.tsx` | **`components/ui/progress-shared.tsx`** (directly under `ui/`, NOT `ui/progress/`) |

The in-app SOURCES did not move (`app/components/ui/dnd/*`,
`app/components/lab/dnd/variants/*.tsx`, `app/components/lab/progress/progress-shared.tsx`).
Only the **registry build scripts'** target paths and the CLI's idempotency probe + alias
routing changed.

**Rejected alternative**: leave DnD where it was. Rejected because:
- DnD was the only variant family hiding inside `components/`. Forms, tables, kanban,
  charts all live at the top level — the consumer's mental model is "all variant
  families are siblings of `components/`".
- The DnD primitive library is structurally identical to other UI primitives
  (`components/ui/button.tsx`, `components/ui/dialog.tsx`, …). Putting it under `lib/`
  was a leftover from when we were ambivalent about whether it was "library" or
  "component". It is unambiguously a component.
- `progress-shared.tsx` was nested two levels deep (`ui/progress/progress-shared.tsx`),
  but conceptually it's a shared primitive that all `progress-*` variants import from.
  Living at `ui/progress-shared.tsx` lets `import "@/components/ui/progress-shared"`
  match the convention used by every other shared UI module (`ui/chart-primitives`,
  `ui/form-primitives`).

**Reasoning**:
- A consumer running `npx afnoui add dnd/buckets` should land files at the same depth
  as `npx afnoui add kanban/sprint-board` or `npx afnoui add tables/server-crm`. After
  Wave-7 they do.
- DnD primitives moved to `components/dnd/*` so the import statement
  `import { useDraggable } from "@/components/dnd"` reads naturally — same shape as
  `import { Button } from "@/components/ui/button"`.
- Progress shared utilities at `components/ui/progress-shared.tsx` keep import paths
  flat: `import { ProgressValue } from "@/components/ui/progress-shared"` (one level of
  nesting), matching `import { ChartContainer } from "@/components/ui/chart-primitives"`.

**Variant snippet type-safety contract** (also locked in this decision because the move
required regenerating every snippet):
- DnD snippets MUST type their drag data as `type X = { … } & Record<string, unknown>`
  (NOT `interface X { … }`). Closed interfaces fail the
  `T extends DragData = Record<string, unknown>` constraint under consumer-side strict
  TS; the intersection with `Record<string, unknown>` adds the open string-index
  signature TS requires.
- Drop targets spread `{...zoneProps}` only — never
  `<div ref={zoneProps.ref} {...zoneProps}>`. Newer React/TS treat the duplicate `ref`
  prop as a hard error (`'ref' is specified more than once`).
- `react-day-picker` snippets use `autoFocus` (NOT `initialFocus` — removed in v10+).

**CLI changes required** (the parts of this decision that genuinely needed CLI work):
1. `installPaths.ts::resolveRegistryOutputPath` — added `if (norm.startsWith("dnd/"))`
   branch routing to `aliases.dndVariants`.
2. `installPaths.ts::VARIANT_ROOT_ALIASES` — added `"dndVariants"`.
3. `types.ts` — added `dndVariants: string` to `AfnoConfig.aliases`.
4. `config.ts::DEFAULT_CONFIG` + `inferMissingAliasFields` + `afnoAliasesForBaseDir` —
   default `dndVariants: "dnd"` plus migration heuristic for older `afnoui.json` files.
5. `operations.ts::isDndSystemInstalled` — probe path moved from `lib/dnd/index.ts` to
   `components/dnd/index.ts`.
6. `operations.ts::installDndSystemShared` — tip text now points consumers at
   `@/components/dnd` and `components/dnd/dnd.css`.

Pure-content changes (snippet type fixes, duplicate `ref` removal, `initialFocus` →
`autoFocus`) needed **zero** CLI changes — only `pnpm run build:variants-registry` +
`pnpm run build:dnd-registry` + redeploy.

**Build/registry changes required**:
- `scripts/build-dnd-registry.ts` — every shared file's `targetPath` changed from
  `lib/dnd/*` to `components/dnd/*`.
- `scripts/build-tables-registry.ts` + `scripts/build-kanban-registry.ts` — same path
  rename in their copies of the DnD shared block; the engine import rewriter now
  emits `../../components/dnd` instead of `../../lib/dnd`.
- `scripts/verify-dnd-registry-sync.mjs` + `verify-tables-registry-sync.mjs` +
  `verify-kanban-registry-sync.mjs` — `TARGET_TO_SOURCE` maps updated to the new paths.
- `scripts/build-registry.ts` — `progress-shared` `target` switched to
  `components/ui/progress-shared.tsx`. The 8 `progress-*` variant snippets in
  `app/registry/popover/` import via `@/components/ui/progress-shared` (NOT
  `@/components/lab/progress/progress-shared`).
- `app/components/lab/dnd/variants/*.tsx` — every snippet (9 files) switched its drag
  data type aliases to the `& Record<string, unknown>` intersection, removed duplicate
  `ref={zoneProps.ref}` where present.

**Forbidden change**:
- Do NOT move DnD primitives back under `lib/dnd/*`. The CLI's
  `isDndSystemInstalled` probe is now anchored on `components/dnd/index.ts`; flipping
  one without the other breaks idempotency (the CLI re-installs every time).
- Do NOT move DnD variants back into `components/dnd-examples/`. Use the
  `dndVariants` alias (top-level `dnd/`) consistent with forms / tables / kanban /
  charts.
- Do NOT collapse `progress-shared.tsx` back into `components/ui/progress/`. The
  registry target path lives at `components/ui/progress-shared.tsx` and the variant
  snippets import from that location.
- Do NOT replace the `& Record<string, unknown>` snippet type idiom with closed
  `interface`. Past mistake 3.14 below traces what happens when this regresses.
- Do NOT re-add `ref={zoneProps.ref}` alongside `{...zoneProps}` — it's the same
  callback ref already bundled in the spread. Past mistake 3.14 covers this too.

---

### 1.16 [Accepted] Wave-8: cross-tool AI-rule files delegate to `.ai-brain/`
**Decision** — every AI tool (Cursor, Codex, Antigravity, Claude Code, GitHub
Copilot, …) reads from a small, tool-specific entry file that POINTS at
`.ai-brain/AI_AGENT_RULES.md` + `.ai-brain/CLI_REFERENCE.md`. The entry files
do not duplicate the rules.

**Layout:**
- `AGENTS.md` (repo root) — universal entry point per the
  [agents.md](https://agents.md) convention. Read by Cursor, OpenAI Codex /
  Codex CLI, Google Antigravity, Aider, Continue, and any agent following the
  convention.
- `.cursor/rules/afnoui.mdc` — `alwaysApply: true`, broad glob, repo-wide rules.
- `.cursor/rules/cli.mdc` — `alwaysApply: false`, scoped to `afnoui-cli/**` +
  build / verify / validate scripts.
- `.github/copilot-instructions.md` — Copilot Chat repo-level instructions.
- `CLAUDE.md` — Anthropic Claude Code entry point.

**Rejected alternative**: copy the rules into each tool-specific file.
Rejected because:
- N tools × M rules = N×M maintenance burden. Wave-8 has 50+ numbered rules
  in `AI_AGENT_RULES.md` and 16 forbidden-changes entries. Copying these
  five-way is a guaranteed drift source.
- A tool's prompt budget is finite. A 30-line pointer file is cheaper than
  10kb of duplicated rules, AND it directs the model to a *file it can read
  on demand* (via Read / @-mention) when it actually needs the detail.
- New AI tools appear quarterly. Adding a one-file pointer is a 60-second
  task. Adding a 10kb rule duplication is 10 minutes plus drift risk.

**Reasoning**:
- `.ai-brain/` is the canonical source of truth for human contributors too;
  reusing it for AI tools keeps the human and AI mental models identical.
- The tool-specific entry files DO carry tool-native idioms (Cursor's
  `frontmatter` + `globs` + `alwaysApply`, Copilot's instructions format,
  Claude Code's prose style). The substance is delegated; only the wrapper
  varies.

**Forbidden change**:
- Do NOT duplicate the rule text into the entry files. If you want to add a
  rule, add it to `AI_AGENT_RULES.md`. If you want to update a flag, update
  `CLI_REFERENCE.md`. The entry files should only ever change when a NEW
  tool needs onboarding.
- Do NOT collapse `AGENTS.md` and `CLAUDE.md` — Anthropic's tool reads
  `CLAUDE.md` specifically.

---

### 1.17 [Accepted] Wave-9: the engine layer is transport-free; transport lives in variant `services.ts`

**Context.** The two-layer model (afnoui-managed engine vs user-owned variant)
was being violated by the engine itself. An audit found user-changeable code in
files that `afnoui add --force` overwrites:

- `app/tables/tableServices.ts` — raw `fetch`, hardcoded `Content-Type`,
  hardcoded `HTTP ${status}` error convention, default request bodies.
- `app/tables/useRowApiActions.hook.ts` — hardcoded `toast` + rollback policy.
- `app/forms/hooks/useInfiniteOptions.ts` — imported **both** `axios` and
  `@tanstack/react-query`, with hardcoded `staleTime` / `gcTime` / query keys.
- `app/forms/utils/dependentApiRequest.ts` — typed its public surface as
  `AxiosRequestConfig`, making the engine's *types* axios-shaped.
- 4 `action-forms` Combobox fields called `axios` inline **in the component**,
  duplicating ~90 lines each of logic their rhf/tanstack twins got from the hook.

Net effect: a project on axios + interceptors had to edit afnoui-managed files,
and every async-form install pulled in axios **and** react-query whether or not
it wanted them.

**Decision.** Split by purity, not by file (R-54). The engine keeps the
deterministic half — token grammar, request-descriptor building, response
mapping, loading/pagination state machines. The variant owns the policy half —
HTTP client, headers, caching, notifications. They meet at an injected port with
a zero-dependency default (`fetch` + React state).

Kanban, tree, dnd and charts engines were audited and found already
transport-free; R-53 now keeps them that way rather than assuming it.

**Alternative rejected.** Moving whole files to the variant layer. It would have
handed users the token grammar and pagination state machine to maintain — code
that is part of the builder's contract and must not drift per project.

**Alternative rejected.** Keeping axios/react-query and making them peer
dependencies. It does not fix the real problem: the *code* was unreachable for
editing, not merely the dependency.

**Consequences.**
- Clean break, one wave. Engine props changed; existing installs must re-add.
- `useAsyncOptions` / `useInfiniteOptions` kept identical names and return
  shapes, so all 20 field files that consume them changed by **zero lines** —
  only the 4 outliers that bypassed the hook were rewritten.
- `localStateAdapter.ts` deliberately reimplements react-query's 5-min stale /
  10-min gc / in-flight de-dupe, so dropping the dependency is not a behavioural
  regression.
- axios / react-query remain as CLI-gated generated code (R-56), not deletions.

**Forbidden change**:
- Do NOT add a transport import to an engine file to "simplify" it (R-53).
- Do NOT let a variant component import `services.ts` directly (R-55).
- Do NOT make the engine branch on whether axios/tanstack was selected — the
  whole point is that it cannot tell.

---

### 1.18 [Accepted] `async-field` / `infinite-field` ship as R-55 bundles, not single files

**Context**: the 12 snippets under `app/registry/{async-field,infinite-field}/`
were the last place a default install still pulled a transport dependency.
Each was one self-contained `.tsx` that imported `axios` +
`@tanstack/react-query` outright, so `afnoui add async-field/<slug>` installed
both with no flag passed. Not an R-53 violation — they are `registry:variant`
files landing in user-owned `ui-variants/` — but it broke R-56's promise that a
default install has **zero** transport dependencies.

**Decision**: give them the same treatment as forms / tables, i.e. a real R-55
bundle rather than a fetch-only rewrite of one big file:

```
ui-variants/<family>/<slug>/
  <Component>.tsx   renders; imports ./hooks + ./constants, never ./services
  hooks.ts          React state  | react-query adapter
  services.ts       fetch        | axios
  constants.ts      presets + every tunable (R-57)
```

**Why not the two alternatives considered**:
- *Single file + whole-file transport overrides* — works with today's
  mechanism, but the override unit is the whole ~200-line snippet, so the
  registry would carry three near-identical copies of each. That is exactly the
  "duplicate bundle" shape R-56 rejects.
- *Leave them fetch-only* — cheapest, but then two variant families would be
  the only ones where `--axios` / `--tanstack-query` silently do nothing.

**The invariant that makes it cheap**: the hook's **name, argument list and
return shape are identical** across the local-state and react-query
implementations, so `<Component>.tsx` is byte-identical in all four
combinations and appears in neither override set. Verified by sha: all four
installed components hash the same. If a future edit makes the component differ
per combo, the override payload silently triples — treat that as a regression.

**Consequences**:
- `afnoui add async-field/<slug>` now writes a folder of 4 files, not 1 file.
- Default `npmDependencies` dropped from
  `["@tanstack/react-query","axios","lucide-react"]` to `["lucide-react"]`.
- `transport.axios` → `services.ts`; `transport.tanstack` → `hooks.ts` +
  `constants.ts`. No CLI change was needed: `resolveRegistryOutputPath`'s
  `ui-variants/` branch is a prefix replace, so nested paths already worked,
  and the transport-override application in `operations.ts` was already
  category-agnostic.
- `app/components/lab/{async-field,infinite-field}/shared.*` were converted to
  the same fetch + local-state runtime. The lab page renders that code *and*
  displays the generated bundle beside it, so letting them diverge would show a
  user one thing and run another.
- `useInfiniteOptionsAutoScroll` was deleted. It existed only to give the
  sentinel demos a distinct react-query cache key; without react-query each
  hook instance owns its state, so it was the same hook twice.

**Known gap (deliberate)**: `ComponentInstall` / `CodePreview` still take a
single `fullCode` string, so the gallery shows the bundle as one concatenated
block via `buildFieldVariantPreview`. Real per-file tabs belong to the
export-tab consistency pass (shipped in the variant-gallery work).

**Caught while verifying this**: `forms.json`'s `stackInstall.{rhf,tanstack,
action}.npmDependencies` still listed `axios` and `@tanstack/react-query`,
hardcoded in `scripts/generate-registry.ts::STACK_INSTALL`. Wave-9 removed the
*imports* from the forms engine but left the *declarations*, so every
`afnoui form init` kept installing both — R-56 was false for reasons that had
nothing to do with these 12 snippets. Removed; `tables.json` was already clean.

The lesson: **an engine being import-free does not make an install
dependency-free.** Grepping `app/**` for `axios` proves nothing about what the
CLI installs. Check the registry JSON's dependency lists, or better, install
into a *fresh* `test/` and read `test/package.json` — a stale one carries the
old deps forward and hides the regression.

**Forbidden change**:
- Do NOT let the generated `<Component>.tsx` differ between transport combos.
- Do NOT re-add a transport to `STACK_INSTALL` "so it's there if a variant
  needs it". The per-variant `transport` block installs it on demand.
- Do NOT read the cache with `Date.now()` during render in the local-state
  hook — it trips `react-hooks/purity` under the React Compiler. Resolve the
  cache inside the effect, as `app/forms/transport/localStateAdapter.ts` does.
  This was caught by lint, not by `tsc`.

---

### 1.19 [Accepted] The site's CLI reference is a model of the CLI, verified — not a second copy of it

**Context**: the homepage had a hand-written list of ~20 CLI command cards.
Two of them printed slugs that do not exist —
`charts/bar/charts-bar-grouped` (the real slug is `charts/bar/grouped`) and
`button/variants` (`button/button-variants`) — so anyone who copied them got a
404 from the registry. Nobody noticed because nothing checked. This is the same
failure the tables gallery had in Wave-9, from the same cause: **command
strings assembled by hand at the call site.**

**Decision**: replace the cards with an interactive playground under
`app/components/shared/cli-playground/`, built on three separations:

| Layer | Source of truth | Can it drift? |
|---|---|---|
| Command / flag **surface** | `commandSpecs.ts`, verified against `afnoui-cli/src/cli/**` by `scripts/verify-cli-playground-flags.ts` | No — build fails |
| Installable **slugs** | imported from `public/registry/{index,variants/index}.json` | No — impossible to offer a slug that is not there |
| **Descriptions** | hand-written in `commandSpecs.ts` | **Yes** — this is the residual risk, and why R-58 exists |

The third row is deliberate. Generating prose from `--help` would have made
drift impossible, but `--help` is written for someone who already knows the
CLI; the playground exists for someone who does not. Accepting a
human-maintained description layer is the cost of that, and R-58 is the
mitigation.

**Why one section, not two**: the playground first shipped as a section of its
own, below the existing "Install Into Your Project". Two CLI sections on one
page made both look redundant. The curated cards became **presets that seed the
builder**, so browsing and building share one surface — and a preset is now a
starting point rather than a dead end.

**Consequence for future work**: the same component serves builder and variant
pages via its `scope` prop (`{ commandId, args, lockCommand }`), which is what
finally kills per-page command assembly. Until those pages are migrated they
keep their own bars, and can still disagree with each other.

### 1.20 [Accepted] `-y` / `--yes` confirms actions but never replaces edited work

**Context**: in CI and scripts every prompt was a failure: inquirer crashed
("User force closed the prompt") or the command refused. The only escape was
`--force`, which is exactly the flag that destroys edited files — so "make it
run unattended" and "overwrite my work" were the same switch.

**Decision**: one global `-y, --yes` with a two-sided rule, enforced through
`helpers/fileProvenance.ts::shouldPrompt` at every prompt site:
- questions that ask whether to **go ahead** answer yes (transport's rewrite,
  `clean`'s main confirmation, adding the theme to a `globals.css` that lacks it —
  merged into the file, never replacing it);
- questions that would **replace the user's work** keep their version (edited
  engine / variant files, the `--debug` diff overwrite, `clean`'s optional folders).

So `--yes` is never more destructive than pressing Enter on every prompt, and
`--force` stays the only way to replace edited files. `--yes --force` is the
explicit "unattended *and* overwrite". `transport`'s old command-level `--yes`
became this flag (same spelling, now also before the subcommand and as `-y`).

**Rejected**: `--non-interactive` (CURRENT_SPRINT Step 2's name) — longer, and
the established convention (`npm init -y`, `apt -y`) is `-y`. "Answer every
prompt with yes" — that would make `--yes` a second `--force`.

### 1.21 [Accepted] Form transport overrides are diffed per stack and per mode

**Context**: R-56 overrides were diffed once, against the rhf/config bundle, on
the assumption that only `services.ts` / `hooks.ts` / `constants.ts` change per
transport. But the page component also changes (it mounts
`FormTransportProvider`), and the page differs per stack and per `--static`.
The single override therefore put an RHF component into TanStack / action /
static installs, and `--axios --tanstack-query` layered two page overrides so the
second dropped the first's wiring.

**Decision**: forms ship `stackTransport{rhf,tanstack,action}` and
`staticStackTransport{…}`, each diffed against that exact bundle, and any
transport block may carry `combined` — the both-flags override set, emitted only
when the two axes touch the same path (so tables/kanban/tree registries did not
change). The CLI picks bundle + overrides in one place
(`helpers/variantBundle.ts`) for both `add` and `transport`, and records the
installed `stack` / `static` in `afnoui.json::transports` so `transport` can
match it later (falling back to sniffing the installed page component).

**Rejected**: a full duplicate bundle per stack × mode × transport (12 per form
variant) — the diff-only blocks carry the same information at a fraction of the
size. Keeping the top-level `transport` was required anyway: CLIs older than
`stackTransport` read only it, and it is still correct for rhf/config.

### 1.22 [Accepted] `aliases.forms` (the form engine folder) is user-configurable

**Context**: `inferMissingAliasFields` reset `aliases.forms` to `<components>/forms`
on every read, silently ignoring a user who moved the form engine — the only
alias that couldn't be set. The reason was real, though undocumented: form
variant bundles are built with their engine imports baked in as
`../../components/forms/…` (DECISION 1.12), so a moved engine would have left
every form variant uncompilable.

**Decision** (user, 2026-12-25: "allow it"): keep a custom `forms` on any config
that already has `formVariants` (the legacy migration — `forms` meaning the
variants folder — still happens for older configs), and re-point the baked-in
engine prefix at install time with `helpers/imports.ts::rewriteFormEngineImports`,
computed relative to each written file. It runs inside
`prepareRegistryOutputContent`, so `add`, `transport` and its diff preview stay
consistent; with default aliases it is a byte-for-byte no-op.

**Rejected**: keeping the folder fixed and only warning — the user wanted the
setting honoured; generating per-layout bundles in the registry — the relative
path depends on the consumer's aliases, which only the CLI knows.

---

## Section 2 — The "Hacks" Library

> Each entry is a non-standard piece of code. If you’re an AI tempted to "clean it up" — read the rationale first. Most of these protect against silent regressions.

### 2.1 `"use client"` is INSIDE source files of the DnD library and kanban runtime
**Where**:
- `app/components/ui/dnd/{DndContext.tsx, useDraggable.ts, useDropZone.ts}`
- `app/kanban/{KanbanBoard,KanbanCardDialog,KanbanAddCardDialog}.tsx`

**Looks weird because**: A library file with a `"use client"` directive is unusual — typically the directive lives on the importing component.

**Why we did it**:
- These files use React hooks. Next 16 App Router will fail the build if they’re imported from a server component without the directive.
- The CLI ships these files into consumer projects where the consumer’s page may default to server. Embedding the directive at source means the CLI doesn’t need to inject it.
- Alternative (CLI-side injection) was tried and is fragile across framework versions.

**Don’t**: remove `"use client"` from these files.

---

### 2.2 ~~`LEGACY_FORM_STACK_INSTALL` fallback~~ **removed** (CLI is registry-only for form deps)
**Where**: `afnoui-cli/src/lib/helpers/registryShape.ts` — `resolveFormStackInstall`, `validateModernFormRegistryShape`, `parseFormsRegistry`.

**Historical problem**: a hardcoded `LEGACY_FORM_STACK_INSTALL` duplicated `STACK_INSTALL` from `scripts/generate-registry.ts`, coupling the CLI to frontend knowledge and guaranteeing drift.

**Current behaviour**:
- `validateModernFormRegistryShape` requires `stackInstall` with **valid** entries for **all three** stacks (`rhf`, `tanstack`, `action`).
- `resolveFormStackInstall` **throws** if the requested stack’s block is missing or malformed — no embedded fallback lists.
- Legacy `forms.json` that only had `fixed` + `fields` is detected via `tryPartitionLegacyFormRegistry` but **rejected** in `parseFormsRegistry` with an explicit “regenerate `public/registry/forms.json`” message.

**Don’t**: reintroduce a CLI-side duplicate of npm/UI lists; extend `forms.json` (`stackInstall`) instead.

---

### 2.3 `dist/` is committed to git for `afnoui-cli/`
**Where**: `afnoui-cli/dist/`

**Looks weird because**: build artifacts in git are anti-pattern.

**Why it stays**:
- The CLI publishes from `dist/` (`"main": "./dist/index.js"`, `"bin": "dist/index.js"`).
- Local `npx afnoui` resolution from a workspace before publish needs `dist/` to exist.
- We DO want diffs reviewable — sometimes a TS change has surprising JS output.

**Don’t**: add `afnoui-cli/dist/` to `.gitignore`.

---

### 2.4 `cellJsRunner.ts` runs user-supplied JavaScript via `new Function(...)`
**Where**: `app/utils/cellJsRunner.ts`.

**Looks weird because**: `new Function()` is "eval-equivalent" and security tooling flags it.

**Why it stays**:
- The user-supplied JS is theirs — they own the tab where it runs. Same trust boundary as the React component itself.
- Sandboxing in the browser without WASM/iframes is performative; we accept the risk and isolate failure with try/catch.
- Used by both tables (cell formatters, row-dialog JS) and kanban (card formatters, dialog JS).

**Don’t**: refactor to a WASM sandbox without first proving the perf cost is acceptable for ≤16ms/render targets.

---

### 2.5 `generated*` TS files have a 500KB string-literal body
**Where**:
- `app/registry/formRegistryGenerated.ts` — ~500KB
- `app/registry/tableRegistryGenerated.ts` — ~80KB
- `app/registry/kanbanRegistryGenerated.ts` — ~90KB

**Looks weird because**: A 500KB TS file is intimidating; one’s instinct is to dynamic-import.

**Why it stays**:
- Dynamic imports break the export tab’s synchronous code preview UX.
- Next 16 tree-shakes unused exports. The website only loads the chunks it actually displays.
- Snapshot tests pin the file shape. Drift is caught immediately.
- Re-running the generator is one command.

**Don’t**: convert to dynamic imports without first measuring bundle impact in a real Next build.

---

### 2.6 Workspace `tsconfig.json` excludes `afnoui-cli/`
**Where**: `tsconfig.json` `"exclude": ["node_modules", "test", "afnoui-cli"]`.

**Looks weird because**: a TS project usually wants to typecheck everything.

**Why it stays**:
- The CLI has its own `strict: true` `tsconfig.json` and runs its own `tsc` in CI.
- Without the exclusion, the website tsc tries to resolve CLI imports (chalk, commander, fs-extra) against the website’s `node_modules`, which doesn’t have them, producing a wall of false errors.

**Don’t**: remove the exclusion.

---

### 2.7 `useEffect(() => setCards(initialCards), [initialCards])` in `app/(pages)/kanban/page.tsx`
**Where**: kanban variant gallery page.

**Looks weird because**: setting state from an effect in response to a prop change is "controlled-vs-uncontrolled" controversy territory. Linters and React docs both nudge you toward derived state.

**Why it stays**:
- The variant gallery switches between curated examples. When the user picks a different variant, `initialCards` is a new reference; we want to reset the local working set.
- Derived state (`useMemo` returning `initialCards`) was tried — caused a render loop the React Compiler flagged.
- A `key={variantSlug}` on the board would also work but forces a full re-mount of `KanbanBoard`, which throws away DnD active drags and animation state.

**Don’t**: refactor without understanding the trade-off. The comment in the file documents it.

---

### 2.8 `dir="auto"` on chart titles + `dir="ltr"` on shell-command snippets
**Where**: `app/components/ui/chart-primitives.tsx`, `app/page.tsx` (CLIBlock).

**Looks weird because**: explicit `dir` attributes on elements that are inside an already-direction-aware container.

**Why they stay**:
- `dir="auto"` lets the Unicode Bidi algorithm pick per-text. Mixed-direction strings (Arabic title with English numerals) render correctly without mirroring the chart’s explicit direction.
- `dir="ltr"` on shell snippets prevents `$` and CLI flags from mirroring under RTL pages, which would render commands unrunnable.

**Don’t**: remove these directives; they’re intentional Bidi controls.

---

### 2.9 The CLI re-fetches `tables.json` on every variant install of an already-installed engine
**Where**: `afnoui-cli/src/lib/operations.ts` — `ensureTableSystemForVariantSlugs`, warm path.

**Looks weird because**: an "engine already installed" branch should be a no-op.

**Why it’s not a no-op**:
- We refresh shared engine files on every variant install. This propagates engine-side updates (e.g. a new optional config flag, a type widening) without forcing the user to remember `--force`.
- Net cost: one HTTP GET (~30KB) per install. Cheap.

**Don’t**: convert this branch to a true no-op without a versioning story.

---

### 2.10 `validate-installed-variants.ts` requires `pnpm dev` to be running
**Where**: `scripts/validate-installed-variants.ts`.

**Looks weird because**: a build-validation script that depends on a *running dev server* is a weird CI shape.

**Why it stays**:
- It’s the only way we exercise the *real* CLI install path against the *real* registry over HTTP.
- It runs locally before merging anything that touches CLI install logic.
- CI runs `pnpm run verify:quick` (which excludes this script) plus the registry verifiers — that’s our gate. The full `validate:variants` is a developer pre-merge checkpoint.

**Don’t**: wire this into CI without first solving "spin up dev server in CI then tear it down".

---

### 2.11 Per-call `await validateConfig()` inside `transformPath`
**Where**: `afnoui-cli/src/lib/operations.ts::transformPath`.

**Looks weird because**: appears redundant — every call validates the same config.

**Why it stays**:
- `validateConfig` is itself memoised internally for the same `aliases` reference (via `inferMissingAliasFields` running only when fields are missing).
- The function MUST handle `config?: AfnoConfig | undefined` (some CLI helpers pass nothing). The `await getConfig()` fallback path is the safety net.

**Optimisation already applied**: regex pattern set is now WeakMap-cached per `aliases` reference (`getAliasPatterns`). The remaining `await` is essentially free.

---

### 2.12 `app/kanban/dnd/index.ts` is a re-export shim of `@/components/ui/dnd`
**Where**: `app/kanban/dnd/index.ts`.

**Looks weird because**: a one-line file that just re-exports.

**Why it stays**:
- Backward-compat for the era when DnD lived inside `app/kanban/dnd/`.
- The kanban registry’s `shared` files have hardcoded paths that mention `kanban/dnd`. Changing them would force every consumer to re-install.
- The shim is 8 lines of code, has no runtime cost, and lets us move the source of truth without breaking installed projects.

**Don’t**: delete this until we ship a registry breaking-change major version (planned but not soon).

---

### 2.13 `resolveUtilsHelperPath` is a sibling helper of `resolveRegistryOutputPath`
**Where**: `afnoui-cli/src/lib/helpers/installPaths.ts` — `resolveRegistryOutputPath` short-circuits any path starting with `utils/` to `resolveUtilsHelperPath`.

**Looks weird because**: a special-cased branch above the generic alias loop, when most other registry path families are handled by the loop.

**Why it stays**:
- The `utils` alias points at the cn-utility *file* (`lib/utils.ts`), not a directory. Letting the generic loop run would produce `lib/utils/cellJsRunner.ts` — collides with `lib/utils.ts`.
- Layout-detection is inherited from the `lib` alias (app-dir vs src-rooted vs flat) — no separate config knob.

**Don’t**: collapse the branch back into the generic loop. See decision 1.11. Tests in `afnoui-cli/tests/unit/installPaths.test.ts` (the "utils helpers" describe block) pin the behaviour.

---

### 2.14 Pinned-column z-index uses `stackBias`, not raw `index`
**Where**: `app/table-builder/TablePreview.tsx` — `pinStyle()` adds `stackBias` to header (`20 + stackBias`) and filter (`15 + stackBias`) z-index of pinned columns.

**Looks weird because**: a normal sticky-table pattern uses a single z-index per "layer". Adding a per-column bias looks over-engineered.

**Why it stays**:
- Without the bias, two adjacent left-pinned columns at the *same* z-index let the rightmost one's content overlap the leftmost one's resize handle and sort button as the user scrolls horizontally. The bias guarantees the leftmost-pinned column always paints above its right neighbours (and the rightmost-pinned column always paints above its left neighbours on the right side). Mirror-symmetric for RTL via the `inset-inline-start/end` pair.

**Don’t**: replace with a flat z-index. Re-test horizontal scroll with three or more pinned columns before changing.

---

### 2.15 `SchemaCanvas` calls `fitView` from both `onInit` AND a layout effect
**Where**: `app/schema-engine/SchemaCanvas.tsx`.

**Looks weird because**: belt-and-braces — one of the two should suffice.

**Why both**:
- `onInit`: handles first navigation when nodes exist before mount. Two passes inside `onInit` (sync + RAF) cover the case where `ResizablePanel` hasn't measured the viewport yet.
- Layout effect with `setTimeout(0)`: handles re-fit when `direction`/`laidOutNodes` change after the initial mount (e.g. user switches schema, adds nodes, or drags the resize handle wide enough to need re-fit).

**Don’t**: collapse to a single call site. The two events are genuinely independent and both fire in real usage.

---

## Section 3 — Past Mistakes (recorded so they’re not re-introduced)

### 3.1 Form export panel showed wrong `npm install` hint (missing `date-fns`)
**Symptom**: Until the recent refactor, `FormsCodePanel.tsx` and `ExportTab.tsx` hardcoded the displayed install command. The CLI’s actual install (via `forms.json`) was correct, but the displayed hint was missing `date-fns`. Users who copy-pasted got a runtime error.

**Fix landed**: both panels now derive the install command from `formStackInstall` (registry).

**Lesson encoded**: anywhere we display "the deps you need", read from the registry.

---

### 3.2 `getDependencyReport` (table) had an inline duplicate of `tableInstall`
**Symptom**: Same drift hazard. Same kind of fix.

**Fix landed**: `getDependencyReport(config)` reads from `tableInstall.npmDependencies` + `tableInstall.optionalPeers`, plus an inline list of Radix peers (kept inline because they’re a property of the AfnoUI primitives the table engine uses, not the table engine itself).

---

### 3.3 Kanban + DnD files lacked `"use client"` and broke `next build`
**Symptom**: `pnpm exec next build` failed in dev because a server component imported a hook-using DnD file.

**Fix landed**: `"use client"` added to all kanban runtime + DnD library files + kanban-builder leaf components. Kanban registry rebuilt to ship the directive.

**Lesson encoded**: any file that uses a React hook AND ships through the registry MUST have `"use client"` at source. Don’t rely on CLI-side injection alone.

---

### 3.4 `useMemo` calling `setState` caused infinite renders in kanban variant page
**Symptom**: React Compiler flagged `react-hooks/preserve-manual-memoization`.

**Fix landed**: replaced with `useEffect`.

**Lesson encoded**: never call setters from `useMemo`.

---

### 3.5 `splitPinned` helper, `cardById` map, `totalRows` prop, empty `handleAddCard` — all dead code that slipped through
**Symptom**: Wave-5 cleanup discovered them.

**Fix landed**: removed. `pnpm lint` is the floor.

**Lesson encoded**: when removing a feature, grep for every consumer first. The `visibleCols` over-removal in `TablePreview.tsx` was a near-miss — re-added in the same wave.

---

### 3.6 `tables.json` shipped `@dnd-kit/*` and `@/components/ui/dnd` imports → `Cannot find module '../ui/dnd'` after CLI install
**Symptom**: After `npx afnoui add tables/tables-pinned-virtualized`, the consumer's `DataTable.tsx` errored on `Cannot find module '../ui/dnd'`. The CLI's relative-path rewriter had transformed `@/components/ui/dnd` → `../ui/dnd` based on the *table engine's* install location, but the consumer never received the dnd files because `tables.json` didn't list them in `shared`. Worse, `tableInstall.npmDependencies` still listed `@dnd-kit/*` from a pre-Wave-5 era — wholly inconsistent.

**Fix landed**:
- `scripts/build-tables-registry.ts` removed `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` from `TABLE_INSTALL.npmDependencies`.
- `TABLE_SHARED_SOURCES` now explicitly includes `lib/dnd/*` (7 files).
- `TablePreview.tsx` engine source uses `@/components/ui/dnd`; the build script's `rewriteSharedFileImports` replaces it with `../../lib/dnd` before embedding into `tables.json`.
- `scripts/verify-tables-registry-sync.mjs` updated to assert all 7 dnd files are present.

**Lesson encoded**: registry verifiers must enumerate *every* file the engine imports, not just files in the engine directory. The verifier's `TARGET_TO_SOURCE` map is the source of truth.

---

### 3.7 Sandbox helpers used to land at `components/tables/<file>` for kanban-only installs
**Symptom**: A user running `npx afnoui add kanban/kanban-personal-tasks` — without ever installing a table — ended up with a stray `app/components/tables/cellJsRunner.ts` and `app/components/tables/rowDialogTemplate.ts`. Confusing folder structure; suggested table support was being installed when it wasn't.

**Fix landed**:
- Both build scripts changed `targetPath` to `utils/<file>` (was `components/tables/<file>`).
- CLI added `resolveUtilsHelperPath` (`afnoui-cli/src/lib/helpers/installPaths.ts`) so `utils/<file>` paths route to a sibling `<libBase>/utils/` folder that's neutral between tables and kanban.
- Engine sources (`TablePreview.tsx`, `KanbanBoard.tsx`, `KanbanCardDialog.tsx`) updated to import from `@/utils/cellJsRunner`; build scripts rewrite to `../../utils/cellJsRunner` for the embedded copy.

**Lesson encoded**: shared sandbox / template / formatter helpers belong in a category-neutral folder (`utils/`), never inside one consumer's directory.

---

### 3.8 `npx afnoui add kanban/<slug>` 404'd because no kanban variant JSONs were emitted
**Symptom**: `Failed to fetch registry data from http://localhost:3000/registry/variants/kanban/kanban-personal-tasks.json: 404 Not Found`. The kanban builder + engine + registry were all in place, but `build-variants-registry.ts` never iterated `kanbanTemplates`.

**Fix landed**:
- New `app/kanban-builder/utils/variantBundle.ts` exports `buildKanbanVariantFiles(config, cards, slug)` mirroring `table-builder/utils/variantBundle.ts`.
- `kanbanCodeGenerator.ts::generateKanbanFiles` accepts an optional `componentNameOverride` so variant bundles use the slug as the component/hook name (prevents drift if the user renames the board title).
- `scripts/build-variants-registry.ts` added a kanban block: clears `public/registry/variants/kanban/`, iterates `kanbanTemplates`, writes one `<slug>.json` per template (12 files total).
- CLI `operations.ts::writeRegistryOutputFile` adds `isKanbanVariantFile` to the predicate list that *skips* `rewriteAliasedImportsToRelative` (variant bundles are pre-rewritten — see decision 1.12).

**Lesson encoded**: when adding a new variant category, the `build-variants-registry.ts` block, the CLI's relative-rewrite skip-list, and the registry verifier must all be touched in the same PR. The kanban category was the regression-test case for this checklist.

---

### 3.9 Form export tab had `TabsTrigger` per field but no `TabsContent` — clicking a field tab showed blank
**Symptom**: In `app/form-builder/ExportTab.tsx`'s code-preview pane, the leftmost tab list rendered tabs for each required field component (e.g. "EmailField.tsx", "DateField.tsx"). Clicking them switched the active tab — but the right-hand panel rendered nothing because the component never emitted a `TabsContent` with a matching `value`.

**Fix landed**:
- Imported `getFieldFile` from `app/registry/formRegistry.ts`.
- Added a `requiredComponents.fieldComponents.map(...)` block emitting `<TabsContent value={comp.file}>` with a `<CodeBlock>` of the field's source, path, and description.
- Fallback message points the user at `pnpm run generate:registry` if the field source is missing.

**Lesson encoded**: every `TabsTrigger` must have a corresponding `TabsContent`. Add a runtime assertion in `Tabs.tsx`? Probably not (would be over-engineered for one place); keep as a code-review checklist.

---

### 3.10 Schema engine never auto-fit on first navigation
**Symptom**: First navigation to `/schema-engine` rendered all the schema nodes shrunk into the top-left, requiring a manual click on the "fit view" button. Subsequent navigations (via Next.js soft-routing) were sometimes fine, sometimes not — racy.

**Fix landed**:
- `SchemaCanvas.tsx::SchemaCanvasInner` now passes `onInit` to `ReactFlow` that calls `instance.fitView({ duration: 0 })` immediately and a second `instance.fitView({ duration: 200 })` inside `requestAnimationFrame`. Two-pass handles the case where `ResizablePanel` measures the viewport asynchronously.
- The existing layout-effect that re-fits on `laidOutNodes` / `direction` change now wraps `fitView` in `setTimeout(0)` to land after the panel-resize callback settles.
- Added `min-h-0 min-w-0` to `ReactFlow` and to the page wrapper so the flex container actually shrinks rather than overflowing horizontally.

**Lesson encoded**: any flex-child rendered via `ResizablePanel` needs `min-h-0 min-w-0` to avoid overflow + size-detection races. Any auto-fit-on-mount feature needs both `onInit` *and* a layout-effect re-fit.

---

### 3.11 Pinned-column header overlapped neighbours; filter input let cell scroll
**Symptom**: With three left-pinned columns, the second column's header text painted over the first column's resize handle as the user scrolled. Separately, typing into the per-column filter input caused horizontal overflow inside the cell because the input was narrower than its placeholder.

**Fix landed** (`app/table-builder/TablePreview.tsx`):
- `pinStyle()` now adds a `stackBias` to z-index per pinned column based on its position relative to the pinned edge — leftmost-pinned wins on the left, rightmost-pinned wins on the right. Header `z-index = 20 + stackBias`, filter row `z-index = 15 + stackBias`.
- Filter row `TableHead` got `overflow-hidden`; filter `<Input>` wrapped in a `<div className="min-w-0 max-w-full overflow-x-hidden">` so the input itself is clipped to the column width without scrolling.
- Sortable header's `<button>` got `w-full`; its label `<span>` got `min-w-0 flex-1 truncate` so long labels truncate cleanly without forcing the resize handle off-screen.

**Lesson encoded**: sticky tables with > 2 pinned columns per side need per-column z-index biasing. Filter inputs in cell containers should always be wrapped with `overflow-x-hidden` + `min-w-0`.

---

### 3.12 Pinned-column **body cells** let unpinned cell content (badges) bleed through during horizontal scroll
**Symptom**: The user reported a thin coloured sliver visible *inside* the pinned ID column on certain rows of `tables/tables-pinned-virtualized` (Trade Ledger). The sliver matched the green Buy/Sell `<Badge>` from the unpinned "Side" column. Hack 3.11 had already biased z-index for header/filter, but the **body** cell branch in `SortableRow` still used the legacy `pinStyle` defaults: `zIndex: 2`, `background: hsl(var(--background))`, no `overflow` clamp, and no `stackBias`. With three or more pinned columns, the rightmost pinned column's body cell could paint over the leftmost pinned column's edge during horizontal scroll, and any cell-internal overflow (rounded badges, long text) inside the next-cell-to-the-right could leak across the sticky boundary into the pinned area.

**Fix landed** (`app/table-builder/TablePreview.tsx`):
- `pinStyle()` accepts a new optional `zBase` parameter (default `10`). Header callers pass `20 + stackBias`, filter callers pass `15 + stackBias`, body callers pass `10 + stackBias`. Strict layering: `header > filter > body > unpinned (auto/0)`.
- Default `pinStyle()` background switched from `hsl(var(--background))` (page-level token) to `hsl(var(--card))` (the `<Card>` token that wraps the table). Fully opaque, matches the table chrome exactly.
- `pinStyle()` adds `overflow: hidden` so wide labels / rounded badges painted *inside* a pinned cell can never extend past its sticky boundary into a sibling pinned column.
- New helper `computeStackBias(col, startCols, endCols)` extracts the per-side biasing math so `SortableRow` doesn't duplicate the arithmetic.
- Body cell `widthStyle` gained `maxWidth: ${width}px` (mirroring the header's existing 3-axis lock) so the cell can never grow past its declared width and fight the sticky offsets.
- `getPinnedColumnLayout()` was reworked to call `pinStyle()` with explicit `zBase` for header/filter, then override only the translucent muted backgrounds — eliminating a redundant z-index spread+override pattern.

**Why this works defensively**: even if some future Tailwind utility or Radix primitive accidentally creates a stacking context inside an unpinned cell (transform, will-change, opacity < 1), the body pinned cell now wins by a comfortable margin (z-index 10+ vs. typical 0–2) and its content is opaquely framed against `--card`.

**Second-pass fix (Wave-6 follow-up)**: the first pass forced every pinned body cell to a flat `hsl(var(--card))` background. That mask worked for scroll bleed, but introduced a visible *visual* mismatch: striped odd rows (which carry an `bg-muted/40` overlay on `<TableRow>`) and selected rows (`bg-primary/5`) made the pinned cell look like a "patch" sitting on top of a different-coloured row. The user reported this on `tables/tables-pinned-virtualized`. Additional fixes:
- `pinStyle()` no longer sets `background` itself. Callers (header / filter / body) supply the right opaque colour for their context.
- New helper `pinnedRowBackground({ selected, striped })` uses `color-mix(in srgb, hsl(var(--card)), hsl(var(--muted)) 40%)` (or `--primary 8%` for selected) to synthesise a *single solid colour* that visually equals what an unpinned cell shows for the same row state. Pinned and unpinned cells now look identical at every row state.
- Header / filter sticky cells switched from translucent `hsl(var(--muted) / 0.4)` (which let scrolling content smudge through at scrollLeft > 0) to `color-mix(in srgb, hsl(var(--card)), hsl(var(--muted)) 40%)` — same look, fully opaque mask.
- `pinStyle()` adds `isolation: isolate` to every pinned cell, creating an explicit stacking context as defence against Radix portals / transforms / `will-change` hoisting children above the pin.
- `overflow: hidden` extended from pinned cells to **all** body cells: rounded badge edges, long unbroken text, anti-aliased pill borders inside an *unpinned* sibling can no longer paint past their own column box into a sticky neighbour's territory (the classic green-sliver bleed-through).
- The pinned-edge separator gained a soft 6-px drop shadow alongside the existing 1-px inset hairline. The hairline becomes invisible when `--border` matches `--card` in some themes; the shadow guarantees the divider is always visible.

**Don't**: revert any of these — the bleed-through is invisible until a user has > 2 pinned columns and a wide-content cell scrolls under them, so it's easy to "clean up" the changes without realising what they protect. In particular, do not put `background` back into `pinStyle()` — the per-row `pinnedRowBackground()` matching is the whole point.

---

### 3.13 `/forms` variant gallery silently dropped per-field component files (`TextField.tsx`, `SelectField.tsx`, `DateField.tsx`, …)
**Symptom**: Picking a form variant in `app/(pages)/forms/page.tsx` (e.g. *Job Application*) showed the engine + variant files in `FormsCodePanel`'s file tabs (`MyFormPage.tsx`, `formConfig.ts`, `formSchema.ts`, `formService.ts`, `ReactHookForm.tsx`, `useReactHookForm.ts`, `types.ts`, `useBackendErrors.ts`, …) but **none of the per-field-type files** the form actually used (`TextField.tsx`, `SelectField.tsx`, `FileField.tsx`, `DateField.tsx`, …). The form-builder *export tab* (`app/form-builder/ExportTab.tsx`) had previously been patched to render these via a separate `requiredComponents.fieldComponents.map(...)` loop (past-mistake 3.9), but the variant gallery's `FormsCodePanel` only iterates whatever `generateAllFiles()` returns — and `generateAllFiles()` never asked the registry for field components.

**Root cause**: `getRequiredFixedFiles(usedFieldTypes, library)` in `app/registry/formRegistry.ts` only filters the *engine* files (drops `useInfiniteOptions.ts` if no async/infinite fields). It never iterates `usedFieldTypes` to emit the matching `getFieldFile(...)`. So `generateAllFiles()` was structurally incomplete.

**Fix landed** (`app/form-builder/utils/codegen/generateAllFiles.ts`):
- After the engine-files loop, iterate `getRequiredComponents(config).fieldComponents` and append each field's registry file (via `getFieldFile(file, library)`) to the output.
- De-duplicate against an already-built `seenPaths` set to keep tab keys unique even if a future engine file lands at the same path.
- Field files are emitted with `isFixed: true` so the `FormsCodePanel` legend renders them with the gray "shared — install once" dot and badge (consistent with the rest of the engine).

**Companion cleanup** (`app/form-builder/ExportTab.tsx`):
- Removed the now-redundant `requiredComponents.fieldComponents.map(...)` `<TabsTrigger>` and `<TabsContent>` blocks. The same field files now appear in the main `generatedFiles.map(...)` rendering, eliminating the second source of truth and the chance of the two lists drifting apart.
- Dropped the `getFieldFile` import that's no longer used in this file.
- Updated the file-tab `useEffect` to derive `availableTabs` from `generatedFiles` only.

**Snapshots updated**: 6 "file shape locked" snapshots in `tests/codegen/formCodeGenerator.test.ts` (rhf/tanstack/action × config/static) — the new field files are now in the locked output. Future drift is caught immediately.

**Lesson encoded**: every panel that renders "all files for this form" must source from `generateAllFiles()`. If two panels each compute their own union (`generatedFiles` + `requiredComponents.fieldComponents`), they will inevitably drift. The single-list pattern protects against the drift by construction.

---

### 3.14 DnD variant snippets failed `next build` in the consumer project (3 separate TS errors)
**Symptom**: After Wave-7 introduced the consumer-side path moves (DECISION 1.15), running `pnpm build` in `test/` (the variant-validation sandbox) failed with three different errors across the 9 DnD variant snippets:

1. `Type 'TaskDragData' does not satisfy the constraint 'DragData'. Index signature for type 'string' is missing in type 'TaskDragData'.` — every snippet that named its drag data with `interface XxxDragData { id: string }` failed because `interface` declarations are *closed* (TS treats them as candidates for declaration-merging, so it refuses to widen them to `Record<string, unknown>`). Inline literals (`useDropZone<{ id: string }>`) would have worked but were unwieldy across 3 reuse sites per snippet.
2. `'ref' is specified more than once, so this usage will be overwritten.` — every drop target rendered `<div ref={zoneProps.ref} {...zoneProps}>`. The spread already carries the `ref` callback (`zoneProps.ref`, set by `useDropZone`), so the explicit `ref={…}` prop is a duplicate. Older React/TS tolerated it; React 19 + Next 16 + TS 5.7 treat it as a hard error.
3. `Property 'initialFocus' does not exist on type 'IntrinsicAttributes & DayPickerProps'` in `popover-date-picker.tsx`. `react-day-picker` v10 dropped `initialFocus` in favour of `autoFocus`.

**Fix landed**:
- Every `interface XxxDragData { … }` in `app/components/lab/dnd/variants/*.tsx` (9 files) was rewritten as `type XxxDragData = { … } & Record<string, unknown>`. The intersection with `Record<string, unknown>` adds the open string-index signature TS needs to satisfy the `T extends DragData` constraint, while keeping the explicitly named properties narrowly typed (so `item.data.id` still infers as `string`).
- Every `<div ref={zoneProps.ref} {...zoneProps}>` was changed to `<div {...zoneProps}>` in the 9 snippet template literals.
- `app/registry/popover/popover-date-picker.tsx` and `app/components/lab/popover/PopoverDatePicker.tsx` both swapped `initialFocus` for `autoFocus` on the `<Calendar>` component.
- `pnpm run build:variants-registry` regenerated `public/registry/variants/dnd/*.json` with the corrected snippets.
- `npm run validate:variants` was rerun end-to-end against a freshly scaffolded `test/` directory; `cd test && pnpm build` succeeded with 0 TypeScript errors and 3 static pages prerendered.

**Lesson encoded**:
- DnD variant snippets MUST use `type X = { … } & Record<string, unknown>` for their drag data shapes (NOT `interface X { … }`). DECISION 1.15's "type-safety contract" section pins this rule so future variants can't regress.
- Never co-spread a hook's props bundle AND its individual fields. If `useXxx()` returns `{ ref, onClick, onPointerDown, … }` use `<div {...xxxProps}>` — the spread is the API.
- Watch upstream API renames (`initialFocus` → `autoFocus` in `react-day-picker` v10) during `next build`, not just at lint-time. The lint passes today; the build is the gate.
- Variant validation MUST run a real `next build` inside `test/`, not just install variants. `validate:variants` does the install + Next start; the build itself is the user-equivalent gate that catches strict-TS regressions in snippet bodies. `package.json::scripts.verify:full` (TODO) should chain `validate:variants` followed by `cd test && pnpm build`.

### 3.15 Shared zone contained user-owned files: lab primitive demos in `components/ui/**` + a dead builder panel in `components/shared/`
**Symptom**: An audit of the shared-vs-variant boundary (2026-07-31) found two violations of the rule that `components/**` holds only engine-owned, props-driven, `managed: true` files:

1. **Lab primitive variants** (`accordion`, `alert`, `badge`, `button`, `breadcrumb`, `async-field`, … — 174 files) installed to `components/ui/<primitive>/<slug>.tsx`, i.e. per-variant DEMO files the user owns and edits, sitting inside the directory the CLI overwrites on every update. Every other category (`tables/`, `kanban/`, `tree/`, `dnd/`, `charts/`) already keeps variants outside its engine dir.
2. **`components/shared/VariantJsonConfigPanel.tsx`** was in `tables.json`'s shared list, but nothing in a consumer project imports it — `TablePreview.tsx` does not, and no table variant does. It is a website/builder preview affordance (`app/(pages)/kanban/page.tsx`, `app/form-builder/PreviewTab.tsx`), so it shipped as dead managed weight.

Verified clean in the same audit: all 174 tables/kanban/tree/dnd/charts variant JSONs write exclusively to `<category>/<slug>/` (0 leaks), no shared file imports from a variant dir, no shared file carries demo data, and `tableServices.ts` / the `default*Renderer` files are genuine config-driven engine fallbacks.

**Fix landed**:
- New user-owned zone `aliases.uiVariants` (default `ui-variants`, e.g. `app/ui-variants`), added to `DEFAULT_CONFIG`, `afnoAliasesForBaseDir`, and `inferMissingAliasFields` (optional in the type, so older `afnoui.json` files still parse and get backfilled).
- `resolveRegistryOutputPath` routes `components/ui/<primitive>/<slug>.tsx` → `<uiVariants>/<primitive>/<slug>.tsx`. Done CLI-side, NOT in the registry, so the live registry keeps working for already-published CLI versions. The shape is unambiguous: base components target `components/ui/<slug>.tsx` (one segment) and no engine file targets a nested `components/ui/<dir>/<file>` path.
- `VariantJsonConfigPanel.tsx` removed from `TABLE_SHARED_SOURCES` (`scripts/build-tables-registry.ts`) and from `verify-tables-registry-sync.mjs`; `tables.json` 200.9 KB → 192.9 KB, 20 embedded files. Its Radix deps stay in `tableInstall.uiComponents` because `TablePreview` itself uses collapsible/scroll-area/card.
- R-40 now documents the shared-vs-variant zone contract and the new `ui-variants/` root.

**Lesson encoded**:
- `validate:variants` invoked `npx afnoui`, which downloads the PUBLISHED package — the gate was validating registry content against the last-published CLI and silently ignoring every local `afnoui-cli/src` change. It now runs `node afnoui-cli/dist/index.js` (quoted — the repo path contains a space) and builds the CLI in step 1b. Any future CLI-side install-path work is only actually gated because of this.
- Follow-up (same day, user directive "always keep CLI and public/registry in sync"): the relocation moved INTO the registry — `build-variants-registry.ts` now emits `ui-variants/<primitive>/<slug>.tsx` and the CLI routes that prefix; the nested `components/ui/<dir>/<file>` match is kept purely as back-compat for stale registry caches. **Deploy order matters: publish the CLI before the new registry goes live**, because installed CLIs fetch the live registry and only versions carrying the `ui-variants/` route place those files correctly.
- Variant registry entries now carry `npmDependencies`, auto-detected from each variant's own imports (`detectNpmDependencies`, package-name-validated — a greedy regex first matched across newlines inside embedded template literals and produced `","` as a "package", which made `npm install` fail with EINVALIDTAGNAME). `installVariant` runs `safeInstall` on them, so `afnoui add async-field/async-field-select` in a bare project now brings its own `axios` + `@tanstack/react-query` instead of landing with unresolved imports.
- Relative-import rewriting adapts to the new depth automatically (`../../components/ui/label`), so relocating a variant zone needs no content change — but it MUST be re-verified with `VALIDATE_STRICT_TSC=1`.
- `utils/cellJsRunner.ts` + `utils/rowDialogTemplate.ts` stay in `utils/` (not `components/tables/`): they are framework-free helpers shared by BOTH the table and kanban engines, so nesting them under one engine's dir would make the other engine import across engines. `utils/` is a managed shared zone like `components/**`.

### 3.16 Variant files — user-owned code — were overwritten with no prompt and no `--force`
**Symptom**: While testing engine-file provenance, an edited variant file was silently replaced. `writeRegistryOutputFile` had an unconditional early branch: `if (kind === "variant") { write; return; }` — any content difference overwrote the file, no `--force`, no prompt. The comment justified it as "always write when switching stack or updating codegen", which is a real requirement, but it applied to *every* variant file including ones the user had edited. Meanwhile `DataTable.tsx` in the same bundle was correctly skipped, because identical-content files hit the earlier "already installed" branch — so the bug only bit files the user had actually changed. Exactly backwards.

**Fix landed**:
- `helpers/fileProvenance.ts`: after every write, `sha256(content)` (16 hex chars) is recorded in `afnoui.json::fileHashes`. On later drift, `classifyFileDrift` returns `cli-owned` (on-disk bytes are still ours → the registry simply moved on), `user-edited` (diverged → their work is at stake), or `unknown` (no record: pre-tracking install or user-created). Cached in-process so an install reads/writes the config once, and every failure path degrades to `unknown` rather than breaking an install.
- Variant writes: `cli-owned` drift still rewrites silently (keeps form-stack switching and codegen updates seamless — that was the legitimate need). `user-edited`/`unknown` prompt on a TTY (default **no**) and skip with a `--force` hint when non-interactive.
- Engine (`managed`) writes: same classification. `cli-owned`/`unknown`+non-TTY refresh silently as before; `user-edited` prompts on a TTY, and **skips** when non-interactive rather than clobbering — a stale engine surfaces as a recoverable typecheck error, silently destroyed edits do not. `unknown` drift prompts once on a TTY (default yes), after which a hash exists and classification is exact.
- Documented as R-40's "consent rule" + CLI_REFERENCE "File ownership & overwrite rules".

**Lesson encoded**:
- The consent invariant: **nothing the user wrote is overwritten without `--force` or an interactive yes.** Only two silent writes are allowed — brand-new files, and engine files still byte-identical to what the CLI last wrote. Any new write path must go through `fileProvenance`.
- "Always overwrite" branches are how consent bugs enter. The requirement behind this one (rewrite untouched generated bundles) is satisfiable with provenance instead of a blanket exemption.
- Verified per zone with deliberate local edits: engine file, variant config, lab demo, and base component were each edited then re-installed — only the engine file's behavior changed with `--force`, all four survived a plain re-install, and `tsc --noEmit` stayed clean.

### 3.17 The install lock never locked
**Symptom**: `lib/locks.ts::acquireLock` created `.afnoui-install.lock` with a plain `fs.writeFile`, which always succeeds — a second concurrent `afnoui` process silently took the lock over. Nested acquisitions (`install*SystemShared` → `installComponent`, which recurses) also deleted the outer holder's lock on release. A unit test even locked the takeover in as "current behaviour".

**Fix landed**: `wx` flag (exclusive create), a per-path hold count so re-entrant acquires within one process succeed and only the outermost release unlinks, immediate takeover of a lock whose pid is dead, and `cleanupStaleLocks` no longer touches a lock this process holds or one another process created a moment ago and has not finished writing. Tests: live-foreign-lock waits and times out without overwriting; re-entrancy; double release.

**Lesson encoded**: a lock that is never contended in tests is never tested. Assert the *failure* path (someone else holds it), not just acquire/release.

### 3.18 A 404 was retried and counted as a registry outage
**Symptom**: `fetchWithCircuitBreaker` threw its "don't retry 4xx" error *inside* its own `try`, so the `catch` retried it with backoff (~3s per bad slug) and counted it toward the circuit breaker: three mistyped slugs in one process blocked every fetch for 60s.

**Fix landed**: network errors and 5xx are the only failures that retry and count; a 4xx is thrown once and resets the failure count. Also stops leaking the timeout timer when `fetch` throws and the pointless backoff after the final attempt. A bad slug now fails in ~130ms instead of ~3.1s.

**Lesson encoded**: an exception thrown to skip retries must be thrown *outside* the block that implements retries.

### 3.19 `afnoui transport forms/<x>` rewrote nothing; form transport overrides installed the wrong engine
**Symptom**: (a) `transport` computed files from `item.files`, which is `[]` for every form variant (their files live in `stacks`) — it always ended in "recording the choice only". (b) Form overrides were built once from the rhf/config bundle but replace the page component, so `add forms/x --tanstack --axios` (or `--action`, or `--static`) installed a component importing `ReactHookForm` and `./formConfig`; with `--axios --tanstack-query` the second override dropped the first's wiring. An e2e matrix found the pre-fix CLI broken on 18 of 24 stack × mode × transport combos of `forms-contact`.

**Fix landed**: DECISION 1.21 (per-stack overrides + `combined`) and `helpers/variantBundle.ts`, shared by `installVariant` and `transport`. `transport` also refuses a variant that is not installed (it used to write a half-bundle). Verified: 456/456 fresh-install checks (`tsc` per project) and 456/456 switch-chain checks where every `transport` result is byte-identical to a fresh `add` with the same flags.

**Lesson encoded**: two code paths that decide "which files does this variant have" will disagree. Route both through one helper, and test `transport` by comparing against a fresh install, not against expectations.

### 3.20 Every `add` after the first prompted to overwrite `globals.css` — and crashed without a TTY
**Symptom**: `ensureGlobalCssSetupOrPrompt` prompted whenever `globals.css` existed, even fully configured, defaulting to "yes, overwrite" — a stray Enter replaced the user's stylesheet, and in CI / scripts / parallel installs the prompt crashed ("User force closed the prompt"), failing every add after the first. The two `--debug` diff prompts crashed the same way.

**Fix landed**: a configured file is kept with no prompt; a file missing the setup is repaired on a TTY yes, merged additively under `--yes`, left alone with a hint otherwise; whole-file replacement only with `--force`. Prompts with nobody to answer now take the keep-your-file default.

**Lesson encoded**: every `inquirer.prompt` must be guarded by `shouldPrompt(options)` and have a stated non-interactive answer.

### 3.21 `--static` form pages shipped without ever being typechecked
**Symptom**: the `--static` mode (commit `ee933c6`) generated pages that failed `tsc` for every TanStack and action form and for any form with async/infinite fields: `serializeConfig` dropped the required (empty) `options` array, static TanStack passed narrow form/schema types where `TanstackFormProvider` expects the `Record<string, unknown>` shapes, and static action passed `isPending` while omitting `setValues` / `watch`. Static pages also ignored `--axios` / `--tanstack-query` for option loading (no `FormTransportProvider`).

**Fix landed**: all four in `app/form-builder/utils/codegen/`; provider wiring now lives in one helper (`transportProvider.ts`) shared by config and static pages (config output byte-identical).

**Lesson encoded**: a new generation mode is not done until the e2e matrix installs it under `VALIDATE_STRICT_TSC=1`. The dry-run check that shipped `--static` (formConfig.ts present or not) said nothing about whether the code compiles.

### 3.22 The tree builder's Export tab ignored every builder edit
**Symptom**: `FilesPanel` called `generateTreeFiles(template.config, …)` — the template's own config — so layout, direction, drag, permissions, drop modes, read-only and the toolbar switch were shown on the canvas but absent from the exported `config.ts` (and the toolbar files followed the template, not the switch).

**Fix landed**: `app/tree-builder/utils/treeExportFiles.ts::buildTreeExportFiles` takes the merged config; a unit test asserts edited values reach `config.ts`; browser-verified on the merged build. Landed with the tree-builder refactor onto the shared builder systems.

**Lesson encoded**: when a builder keeps "template + patch", every consumer must read the merged value — grep for `template.config` outside the merge itself.

### 3.23 `init` replaced edited primitives and erased `afnoui.json`'s provenance
**Symptom**: `init` wrote every base primitive with a plain `fs.writeFile` and rebuilt `afnoui.json` from scratch. Re-running it on a partly set-up project (or with `--force`) replaced edited primitives without asking, erased `fileHashes` (so later installs saw every file as `unknown` and could refresh edited engine files silently in CI), erased `transports` (the next `add` reverted axios / TanStack), reset user aliases, overwrote `lib/utils.ts` (where projects keep their own helpers), and skipped the `"use client"` policy (`toggle-group`, `form`, `carousel` use hooks but shipped without it). The pre-change CLI was shown doing all of this in an e2e run.

**Fix landed**: primitives go through `writeRegistryOutputFile` + `resolveRegistryOutputPath` like `add`; `afnoui.json` is merged; `lib/utils.ts` is kept when it exports `cn` (warned when it doesn't), replaced only by `--force`. E2E 27/27: fresh `init` in flat / `app/` / `src/app/` layouts is file-for-file identical to before apart from the added `"use client"`, and typechecks.

**Lesson encoded**: every command that writes files must go through the provenance write path — R-40's consent rule had a whole command outside it. Grep for `fs.writeFile` in `afnoui-cli/src/cli/**` when reviewing.

### 3.24 The tree root (and locked nodes) could not be clicked
**Symptom**: `TreeCanvas` made a node interactive only if it was not the root and not locked, and `beginPointerDown` returned early for the root — both meant to stop *dragging*, but they also dropped clicks. The root's click action never fired (Preview, and every installed app), the builder couldn't select the root, and a node locked in the builder could never be selected again to unlock it.

**Fix landed**: click and drag are separate — root/locked nodes record the pointer (a click fires `onNodeClick`) but are never drag-eligible. Tree registry rebuilt. Browser-verified (root and locked node both open their properties).

**Lesson encoded**: a permission flag should gate the one capability it names; "not draggable" must not be implemented as "not interactive".

### 3.25 Infinite multi-value fields looped on any re-render while the first page was pending
**Symptom**: the generated `--tanstack-query` adapter returned `query.data?.pages ?? []` — a new `[]` every render while pending. `useInfiniteOptions` memoised `options` on `pages`, so `options` changed every render, and the Action `InfiniteMulti*` fields (which re-seed state during render when `options` changes) looped to React's limit on the first parent re-render (53 adapter calls for one re-render). The field error boundary swallowed "Too many re-renders", so nothing surfaced. Found by CodeRabbit on the RTL review (2026-12-28).

**Fix landed**: both layers — the generated adapter returns a module-level `NO_PAGES`; the engine normalises an empty `pages` to its own `NO_PAGES` before memoising (the adapter port is public, so a consumer adapter can make the same mistake). The field-snippet bundle memoises its flattened options. `tests/components/infiniteOptionsStability.test.tsx` counts adapter calls across a re-render (fails at 53 without the fix).

**Lesson encoded**: anything that state-syncs during render on a reference must get a referentially stable value — never `?? []` / `?? {}` inline in a hook's return. A test for a loop must count renders, not wait for a throw an error boundary can eat.

### 3.26 A direction test that passed without the fix
**Symptom**: the first RTL arrow-key test for multi-tab forms used two tabs. With roving-focus wrap-around, "previous" from tab 1 lands on tab 2 — the same as "next" — so the test passed with the Tabs `dir` fix reverted.

**Fix landed**: three tabs; the test was re-run against the reverted code and fails there (3 RTL cases).

**Lesson encoded**: run every new regression test once against the code without the fix. A test that can't fail proves nothing.

### 3.27 "Unset direction" forced LTR in every engine (2026-12-29)
**Symptom**: kanban (`config.direction ?? "ltr"`), charts (`direction = "ltr"` default), carousel (no Embla `direction`) and the table/kanban templates (`direction: "ltr"`) all stayed LTR on an Arabic page; Radix menus/tabs/sliders defaulted to LTR keyboard order. Kanban/tables RTL toggles had been hidden because RTL "didn't work properly".

**Fix landed**: one shared primitive, `app/components/ui/direction.tsx` (`DirectionBoundary` + `useDirection`; forms' `FormDirection` now wraps it). Explicit dir wins, unset follows the nearest ancestor `dir` live, and Radix's `DirectionProvider` is fed the resolved value. Templates no longer hardcode `"ltr"`; builders gained "Auto (follow page)". Every engine registry lists the `direction` ui component.

**Lesson encoded**: a default of `"ltr"` is not neutral — "unset" must mean "inherit", or explicit LTR overrides an RTL page.

### 3.28 DnD drops landed in the wrong slot (2026-12-29)
**Symptom**: RTL horizontal reorder off by one (the sibling branch compared `coord > mid` with no RTL flip); dropping before the first item failed (hit-testing the "make room"-translated rects); wrapped chip rows and placeholder variants drifted (live reflow under the pointer); kanban's same-column shadow sat one card above the drop (indicator placed in the full list with an index that excludes the source); end-of-column drops depended on the grab point; long scrolled columns lost the drop when the footer slid under the pointer.

**Fix landed**: per-drag slot snapshots + `edgeIndex` + one row resolver in `DndContext`; the zone falls back to the drag centre; kanban's whole column body is the zone and its indicator maps the index; table/variant shadows are exactly the item's size (no `Math.max`, no margins, `sourceRef` for handle-driven rows); the preview carries the source `dir`. Verified with a browser harness: every ordered move per zone, LTR/RTL, phone touch / tablet / desktop, zero layout shift.

**Lesson encoded**: a drop test's oracle is "lands where the shadow shows", not a fixed target — and it must also run from a non-centre grab point, in a scrolled container, and across zones.
