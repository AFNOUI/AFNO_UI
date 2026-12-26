# AI_AGENT_RULES.md

> Hard rules for AI coding agents (Cursor, Codex, Claude Code, Copilot, ...) working
> in this repository. Read these BEFORE you write code.
>
> Rules are numbered for citability ("violated rule R-04 — adding @dnd-kit"). Every
> rule has a *test* you can run yourself to verify your change passes.
>
> If a rule conflicts with a user request, surface the conflict in chat — do not
> silently route around the rule. The user can always override; you cannot.
>
> Read order: `CORE_IDENTITY.md` → `STRUCTURAL_MAP.md` → `DATA_AND_LOGIC_FLOW.md` →
> `THE_DECISION_LOG.md` → `CURRENT_SPRINT.md` → **this file** → write code.

---

## 0. Meta-rules (apply to every change)

### R-00 — Single source of truth
The registry JSONs under `public/registry/` are the wire contract. If you change a file
the CLI ships to consumers (`app/components/ui/*`, `app/components/ui/dnd/*`,
`app/forms/*`, `app/kanban/*`, `app/trees/*`, `app/tables/*`, `app/table-builder/TablePreview.tsx`,
`app/utils/cellJsRunner.ts`, `app/utils/rowDialogTemplate.ts`,
`app/components/lab/dnd/variants/*`, `app/registry/**`), or the code that GENERATES
variant files (`app/*-builder/utils/codegen/**`, `*/variantBundle.ts`, `*CodeGenerator.ts`),
you MUST rebuild the matching registry generator(s) in the same commit:

| Touched | Run |
|---|---|
| `app/forms/**` | `pnpm run build:forms-registry` (alias: `generate:forms-registry` — there is no `generate:registry`) |
| `app/tables/**`, `app/table-builder/TablePreview.tsx`, `app/table-builder/hooks/useTablePreview.ts` | `pnpm run build:tables-registry` |
| `app/kanban/**` | `pnpm run build:kanban-registry` |
| `app/trees/**`, `app/components/ui/graph/**` | `pnpm run build:tree-registry` |
| `app/components/ui/dnd/**` | `pnpm run build:dnd-registry` (AND tables + kanban because both also embed DnD) |
| `app/components/lab/dnd/variants/**`, `app/registry/forms/*.tsx`, any `app/*-builder/data/*Templates.ts(x)`, chart variant configs, form/table/kanban/tree **codegen** (`app/*-builder/utils/**`) | `pnpm run build:variants-registry` (forms: compare `stacks` before/after — config-mode output should only move when you meant it to) |
| `app/components/ui/charts/**`, `app/components/ui/chart-primitives.tsx` | `pnpm run build:registry` (each chart is its own `charts-<name>` entry, not one bundle; `verify:charts-registry` fails on drift, on a new chart that was never registered, and on an orphan entry) |
| `app/components/lab/<primitive>/*`, `app/registry/<primitive>/<variant>.tsx` | `pnpm run build:registry` |
| `app/utils/themeExport.ts`, theme tokens | `pnpm run verify:theme-export-sync` (auto-fail if not regenerated) |

**Verify**: `pnpm run verify:quick` is green.

### R-01 — Read `.ai-brain/` before edits
Do not edit `app/components/ui/**`, `afnoui-cli/**`, `scripts/build-*.ts`, or any
registry generator without first reading `THE_DECISION_LOG.md`. Many "obvious"
cleanups are recorded there as **Forbidden change**. Examples: re-adding
`@dnd-kit/*` (1.5), collapsing `dist/` into `.gitignore` (2.3), moving sandbox
helpers under `components/tables/` (1.11), inlining DnD primitives into variants
(1.14), reverting Wave-7 layout (1.15).

### R-02 — Update `.ai-brain/` on structural changes
If your change moves files, renames aliases, changes the registry JSON shape, alters
build script outputs, or contradicts an existing decision: update
`STRUCTURAL_MAP.md`, `DATA_AND_LOGIC_FLOW.md`, and add (or supersede) an entry in
`THE_DECISION_LOG.md` in the SAME commit. Add a Wave-N entry to `CURRENT_SPRINT.md`.

**Verify**: `git diff --stat .ai-brain/` shows ≥ 1 file when `git diff --stat scripts/ afnoui-cli/ app/registry/` is non-empty.

### R-03 — `0 errors, no commits` floor for lint, tests, CLI
```
pnpm lint                       # floor: 0 errors (warnings OK)
pnpm test                       # every test passes (391 on 2026-12-25)
pnpm run build:cli              # afnoui-cli tsc only
(cd afnoui-cli && npm test)     # CLI unit tests (151 on 2026-12-25) — build:cli does NOT run them
```
Plus `pnpm run verify:quick`. If your edit is structural enough to touch the variant
registries, also run:
```
VALIDATE_STRICT_TSC=1 pnpm run validate:variants   # without the env var, installed code is NOT typechecked
cd test && pnpm build           # MUST succeed cleanly
```
Run them with `afnoui-cli` on the branch that matches the main repo's (see
ARCHITECTURE_OVERVIEW §6 "Branch pairing").

### R-04 — Forbidden dependencies
- `@dnd-kit/*` — use `app/components/ui/dnd` (DECISION 1.5).
- Any global-store library (redux / zustand / jotai / valtio) — use
  `useBuilderHistory` (DECISION 1.1).
- `prettier` — ESLint flat config only (DECISION 1.4).
- `playwright` / `cypress` for e2e — visual builders are the e2e harness (DECISION 1.6).

**Verify**: `grep -r "@dnd-kit\|prettier\|zustand\|redux\|jotai\|valtio" package.json afnoui-cli/package.json` is empty.

---

## 1. CLI / Registry separation rules

### R-10 — Registry is the wire format. CLI ≠ frontend.
The `afnoui-cli/` directory MUST NOT import from `app/` (DECISION 1.9). If you need
the CLI to know something about the frontend, **embed it in `public/registry/*.json`**
at build time via a script in `scripts/`.

**Verify**:
```
grep -r "from\s*['\"]\.\./\.\./app" afnoui-cli/src   # must be empty
```

### R-11 — When IS a CLI change required?
You need to touch `afnoui-cli/` ONLY for these structural concerns:

| Concern | File | Triggered by |
|---|---|---|
| New top-level path prefix (e.g. `themes/<slug>/...`) | `installPaths.ts::resolveRegistryOutputPath` + `VARIANT_ROOT_ALIASES` | adding a new variant family |
| New alias in `afnoui.json` | `types.ts::AfnoConfig.aliases` + `config.ts::DEFAULT_CONFIG` + `config.ts::inferMissingAliasFields` + `afnoAliasesForBaseDir` | new variant family OR new shared install target |
| Idempotency probe for new engine | `operations.ts::is<X>SystemInstalled` | new shared subsystem |
| New registry JSON shape | `types.ts::<X>RegistryJson` + `registryShape.ts::parse<X>Registry` | new shared subsystem with its own `<X>.json` |
| Help / tip strings printed to the user | `operations.ts::install<X>SystemShared` console.log lines, `init.ts` description | UX improvement |

Everything else — **file contents, new variants, dep additions, peer changes, snippet
type-safety, removed lint warnings** — is a **registry-only** change. Run the matching
build script, redeploy, no CLI work.

**Verify**: if your PR changes `app/components/ui/<X>` or `app/registry/**` but does
not move files or add an alias, `git diff --stat afnoui-cli/` should be empty.

### R-12 — Improve the routing in JSON if you find yourself adding a 5th `if (norm.startsWith(...))` branch.
Today's hardcoded prefix table in `installPaths.ts` (forms/, tables/, kanban/, charts/,
dnd/, utils/) is acceptable at 6 entries. If you're about to add a 7th, instead consider
externalizing the prefix → alias map to a `public/registry/routing.json` so future
categories require zero CLI churn. Flag it in `CURRENT_SPRINT.md` if you don't do the
refactor inline.

---

## 2. Reusable / Maintainable / Scalable rules

### R-20 — Reuse before extract
Three uses → extract a helper. Two uses → inline copy is fine. One use → never extract.
DECISION 3.0 (DRY-on-third-occurrence) supersedes any premature abstraction instinct.

### R-21 — Pure functions for codegen, side-effects at the edges
`*-builder/utils/codegen/*` is pure: `(config) => string`. IO lives in
`afnoui-cli/src/lib/operations.ts` and Next route handlers only. Adding a `fs.writeSync`
to a codegen file is automatically wrong.

**Verify**: `grep -rn "fs\.\|fetch(\|axios\." app/{form,table,kanban,ui}-builder/utils/codegen/` is empty.

### R-22 — Every shared file ships through ONE registry
If file `F` is referenced by two engines (kanban + tables → DnD primitives), it must
be defined in **one in-app source file** (`app/components/ui/dnd/index.ts`) and shipped
via **multiple registry JSONs** (`tables.json`, `kanban.json`, `dnd.json`) that point
back to the same source. Never copy the file body into two source locations. Idempotency
relies on byte equality across all three registries.

**Verify**: any file in `tables.json::shared`, `kanban.json::shared`, `dnd.json::shared`
exists exactly once in `app/`.

### R-23 — Strict TS, named generics, no `any`
- `strict: true` everywhere (workspace + CLI). No exceptions.
- `any` is allowed only in two places: at parser boundaries (immediately followed by
  type narrowing), and in registry-shape validators (`registryShape.ts`). Every other
  `any` requires a `// eslint-disable-next-line @typescript-eslint/no-explicit-any`
  with a comment explaining the trade-off.
- Generic constraints over `extends`. e.g. `<TRow extends { id: string }>` over
  `<T extends any>`.

### R-24 — Comments explain *why*, never *what*
Forbidden: `// increment counter`, `// import module`, `// return value`. Use a comment
to document a non-obvious trade-off, a constraint the code can't express, or a
"don't fix this" rationale that names what we tried and rejected.

### R-25 — `"use client"` at source for hook-using shipped files
Files in `app/components/ui/dnd/`, `app/kanban/`, `app/forms/{rhf,tanstack,action}/`
that use React hooks MUST carry the `"use client"` directive at the top of the SOURCE
file (DECISION 2.1, past mistake 3.3). Do not rely on CLI-side injection alone.

---

## 3. DnD-specific rules (Wave-7+ — DECISION 1.15)

### R-30 — DnD primitives live at `components/dnd/*` on the consumer
- In-app source: `app/components/ui/dnd/*.{ts,tsx,css}` — unchanged.
- Registry target paths: `components/dnd/<file>` — three registries (`tables.json`,
  `kanban.json`, `dnd.json`) all emit identical bytes.
- Consumer install path: `<componentsBase>/dnd/*`. Import as `@/components/dnd`.

### R-31 — DnD VARIANTS live at top-level `dnd/<slug>/`
The consumer's import path inside a snippet is `../../components/dnd` (and
`../../lib/utils` for `cn`). Generated by `dndVariantSources.ts::buildDndUsageCode`.
The CLI routes via `aliases.dndVariants` (default `"dnd"`) — see
`installPaths.ts::resolveRegistryOutputPath`.

### R-32 — Snippet drag-data types use `type X = { ... } & Record<string, unknown>`
**Past mistake 3.14**. NEVER declare drag data as `interface X { id: string }` in a
snippet template literal — closed interfaces fail the
`T extends DragData = Record<string, unknown>` constraint under consumer-side strict TS.
The intersection with `Record<string, unknown>` adds the open string-index signature.
Property types remain narrow (`item.data.id` is still `string`).

Good:
```ts
type TaskDragData = { id: string } & Record<string, unknown>;
const { dragProps } = useDraggable<TaskDragData>({ id, data: { id } });
```

Bad:
```ts
interface TaskDragData { id: string }   // fails T extends DragData constraint
useDraggable<TaskDragData>({ ... });
```

**Verify**: regenerate `public/registry/variants/dnd/*.json` and inspect the snippets.
Or: `cd test && pnpm build` succeeds.

### R-33 — `<div {...zoneProps}>` only, never `<div ref={zoneProps.ref} {...zoneProps}>`
**Past mistake 3.14**. `zoneProps` is `{ ref, "data-dnd-zone", "data-dnd-over" }`. The
spread already carries the callback ref. Adding `ref={...}` next to the spread is a
hard error in React 19 / TS 5.7 (`'ref' is specified more than once`).

### R-34 — `react-day-picker` uses `autoFocus`, not `initialFocus`
**Past mistake 3.14**. v10+ removed `initialFocus`. Any snippet, lab demo, or registry
file with a `<Calendar mode="single" ... />` must use `autoFocus`.

---

## 4. Filesystem layout rules

### R-40 — Top-level consumer directories are stable
This is the contract a consumer sees after `npx afnoui add ...`:

```
<consumer-root>/
├── components/
│   ├── ui/<primitive>.tsx          ← AfnoUI primitives + chart-primitives, form-primitives, progress-shared
│   ├── ui/charts/<type>.tsx        ← chart engines
│   ├── ui/table/<file>.tsx         ← table engine wrappers (mirrors ui/charts)
│   ├── forms/                      ← AfnoUI form glue + per-stack engines
│   ├── kanban/                     ← kanban engine
│   ├── tables/                     ← table engine
│   ├── tree/                       ← TreeCanvas engine
│   ├── graph/                      ← graph types (+ toolbar when a variant enables it)
│   └── dnd/                        ← Pointer DnD primitives (Wave-7)
├── lib/
│   └── utils.ts                    ← cn helper (single file)
├── utils/                          ← sandbox helpers (cellJsRunner, rowDialogTemplate)
├── hooks/                          ← engine hooks
├── forms/<slug>/                   ← form variants
├── tables/<slug>/                  ← table variants
├── kanban/<slug>/                  ← kanban variants
├── charts/<type>/<slug>/           ← chart variants
├── tree/<slug>/                    ← tree variants
├── ui-variants/<primitive>/<slug>.tsx  ← lab primitive demos (NOT inside components/ui)
└── dnd/<slug>/                     ← DnD variants (Wave-7)
```

**Shared vs variant zones.** Everything under `components/**` (plus `lib/`, `hooks/`,
`utils/`) is ENGINE-OWNED: installed with `managed: true`, so the CLI silently refreshes
it on every later install — users must never edit those files, and no variant-specific
file may be written there. Everything under the variant roots
(`forms/ · tables/ · kanban/ · tree/ · charts/ · dnd/ · ui-variants/`) is USER-OWNED:
never managed, preserved unless `--force`. A file only belongs in a shared zone if it is
fully props/config-driven and imported by an engine file.

**Consent rule.** Nothing a user wrote is overwritten without an explicit `--force` or an
interactive confirmation. `afnoui.json::fileHashes` records what the CLI wrote, so drift is
classified as `cli-owned` (safe to rewrite), `user-edited`, or `unknown`; the latter two
prompt on a TTY and skip otherwise. See `helpers/fileProvenance.ts` + CLI_REFERENCE
"File ownership & overwrite rules". Never add a write path that bypasses this.

Any new top-level directory requires DECISION-LOG approval. Any reshuffle of an
existing directory requires DECISION-LOG supersede + AI_AGENT_RULES update.

### R-41 — `progress-shared.tsx` lives directly under `components/ui/`
**Wave-7** (DECISION 1.15). NOT `components/ui/progress/progress-shared.tsx`. NOT
`components/lab/progress/progress-shared.tsx`. Mirrors `chart-primitives.tsx` and
`form-primitives.tsx` — flat, one level of nesting. The 8 progress variants
(`progress-circular.tsx`, `progress-step.tsx`, …) all import via
`@/components/ui/progress-shared`.

### R-42 — `utils/<file>` is a NEUTRAL location, not the `utils` alias
**DECISION 1.11**. The `utils` alias points at the cn-helper FILE (`lib/utils.ts`).
Sandbox helpers (`cellJsRunner.ts`, `rowDialogTemplate.ts`) live in a sibling
`<libBase>/utils/` DIRECTORY, routed via `resolveUtilsHelperPath`. Don't conflate
the two.

---

## 4b. Engine / variant layering rules (Wave-9)

> These four rules exist because the engine layer had leaked user-changeable
> code. A project that wanted axios instead of `fetch`, or its own toast, had to
> edit an afnoui-managed file — which `afnoui add --force` then overwrote.
> DECISION 1.17 has the full write-up.

### R-53 — No transport library in the engine layer
No file that ships as an **engine/shared** file may import `axios`,
`@tanstack/react-query`, or any other HTTP / data-fetching library. This is a
hard gate, not a preference: a default install must pull in **zero** transport
dependencies.

Applies to every engine source: `app/forms/**`, `app/tables/**`, `app/kanban/**`,
`app/trees/**`, `app/components/ui/dnd/**`, `app/components/ui/charts/**`,
`app/utils/{cellJsRunner,rowDialogTemplate}.ts`, and anything listed in a build
script's `*_SHARED_SOURCES` / `buildShared()`.

Check before committing:
```
grep -rn "from \"axios\"\|@tanstack/react-query" app/forms app/tables app/kanban app/trees
# must print nothing
```

### R-54 — Split by purity, not by file
When a file mixes "can never change" with "every project wants to own this",
**do not move the whole file**. Split it along the purity line:

| Stays in the ENGINE (pure, deterministic) | Moves to the VARIANT (policy) |
|---|---|
| Token grammar / interpolation (`:id`, `{{value}}`, `{value}`) | Which HTTP client sends the request |
| Building a request **descriptor** | Headers, auth, interceptors, retries |
| Response→option mapping driven by config | Caching strategy / query keys |
| Loading + pagination state machines | Toasts, error copy, rollback policy |

The seam is an **injected port**: the engine describes, a context supplies the
implementation, and the default implementation is the zero-dependency one
(`fetch` + React state). Reference implementations:

- forms — `app/forms/transport/{types,requestBuilder,defaultTransport,localStateAdapter,context}.ts(x)`
- tables — `app/tables/transport/{types,requestBuilder,defaultTransport,context}.ts(x)`

An adapter object whose members are **hooks** (e.g. `OptionsQueryAdapter`) MUST
be a module-level constant — never rebuilt in a component body, or it violates
the rules of hooks on re-render.

### R-55 — `component → hooks.ts → services.ts` in every variant
Every variant bundle layers its logic in exactly one direction:

```
<Variant>.tsx     ← renders. Never imports services.ts.
   ↓
hooks.ts          ← React state, optimistic updates, rollback. The ONLY caller of services.
   ↓
services.ts       ← transport. The only file that talks to the network.
```

- A **component importing `services.ts` directly is a rule violation**, even for
  a one-line submit handler.
- `services.ts` is emitted for **every** variant in tables / kanban / tree /
  forms / async-field / infinite-field — including variants with no backend
  yet, where the service body is a documented TODO stub. Uniform shape now
  beats restructuring later.
- `async-field` / `infinite-field` are bundles too, not single files: they ship
  `ui-variants/<family>/<slug>/{<Component>.tsx,hooks.ts,services.ts,constants.ts}`
  built by `app/registry/fieldVariantBundle.ts` (DECISION 1.18). A snippet
  module there exports `data` + `componentName` + `componentCode`, never a
  hand-written full-file `code` string.
- The hook layer is `hooks.ts` by default. A family with genuinely separate
  concerns may use descriptive `use*.ts` files instead (tables ships
  `useTableData.ts` + `useRowInteractions.ts`) — but the one-direction rule and
  the "only the hook layer calls services" rule still hold.
- API calls for **kanban, tree, dnd and charts** live in variant files only.
  Their engines are transport-free today; keep them that way.

### R-56 — axios / TanStack Query are CLI-gated opt-ins
The generated default is always **`fetch` + local React state**, so a plain
install has no transport dependency.

The axios and TanStack Query code paths still exist and are still generated —
they are *selected*, not written from scratch:

- **default (no flags)** → `services.ts` uses `fetch`, the hook uses React state,
  `npmDependencies` gains nothing.
- **`--axios`** → `services.ts` emits the axios transport; `axios` is added to
  the variant's `npmDependencies` and installed by the CLI.
- **`--tanstack-query`** → the hook emits the react-query adapter (and
  `constants.ts` gains the cache windows); `@tanstack/react-query` is installed.
- **both flags** → both of the above.

> **Flag naming trap:** it is `--tanstack-query`, NOT `--tanstack`. `--tanstack`
> was already taken years earlier as the shortcut for `--stack tanstack`
> (TanStack **Form**) on forms variants. Reusing it would silently change which
> form stack a user gets.

**The two axes are orthogonal, and the generated code must keep them that way.**
Do not write four templates. Collapse each axis to a single seam so the two
choices compose:

- `services.ts` funnels every call through one small `request()` helper, so the
  ~12 lines inside it are the *only* difference between fetch and axios — every
  service function is byte-identical across both.
- the TanStack hook shims `setData` / `setTotal` onto the query cache, so every
  mutator and row-action handler is byte-identical across both strategies.

The registry therefore ships **overrides, not bundles**: a variant's `transport`
block carries only the files each flag actually changes (`axios` → `services.ts`;
`tanstack` → hook + `constants.ts`). Passing both flags applies both override
sets — **unless** the two axes rewrite the same file, in which case the block
also carries `combined` and that is used instead (form page components mount
both the axios transport and the query adapter; DECISION 1.21). Form variants
carry these blocks per stack and per `--static` (`stackTransport` /
`staticStackTransport`), because their page differs per bundle. Never pick or
apply overrides by hand — use `afnoui-cli/src/lib/helpers/variantBundle.ts`.

This only stays cheap while the **hook's name, arguments and return shape are
identical** across the local-state and react-query implementations — that is
what keeps the component file byte-identical across all four combos and out of
every override set. This holds for table / kanban / tree components — not for
form pages (or tables' `--axios` `DataTable.tsx`), which own the transport
wiring and differ per combo by design. Check it the blunt way after changing a
generator:

```
# install a non-form variant four ways; the component must hash the same every time
shasum <installed>/<Component>.tsx
```

If the component starts differing per combo, the override payload silently
triples. Treat that as a regression, not a new baseline.

Mark every such block with a `TODO(cli-gated)` comment naming the flag that
selects it, so it is obvious the code is inert until the CLI installs it. The
engine must remain agnostic: it never branches on which option was chosen.

### R-57 — Generated tunables live in the variant's `constants.ts`
No magic numbers or inline endpoint strings in generated `hooks.ts` /
`services.ts`. Every knob a user will realistically want to change goes in one
`constants.ts` beside them, and both files import from it:

| Knob | Applies to |
|---|---|
| `STALE_TIME_MS`, `GC_TIME_MS` | TanStack Query combos |
| `API_BASE`, `BASE_HEADERS` | every combo |
| `PAGE_SIZE`, `DEBOUNCE_MS` | paginated / searchable variants |
| endpoint paths | every combo |

The point is a single obvious place to configure a variant, so re-tuning a
cache window or swapping a base URL never means reading generated logic.

### R-58 — A CLI change is not done until the playground knows about it
The site ships an interactive CLI reference at
`app/components/shared/cli-playground/`. It is a *model* of the CLI, so it can
lie — and a reference that lies is worse than no reference, because people copy
what it prints.

**Whenever you add, rename, remove or re-scope a command, subcommand, flag or
flag value in `afnoui-cli/src/cli/**`, update the playground in the same
commit:**

| What changed in the CLI | What to update |
|---|---|
| New command / subcommand | a `CliCommandSpec` in `commandSpecs.ts` (with `tagline`, `whenToUse`, `whatItDoes`) **and** an entry in `FILE_TO_COMMAND_IDS` in `scripts/verify-cli-playground-flags.ts` |
| New flag | a `CliFlagSpec` on that command — or, if it is another spelling of an existing axis, an `aliasFlags` entry on that axis |
| New global flag (`program.ts`) | `GLOBAL_FLAGS`, plus each command's `globalFlags` list where it is meaningful |
| Flag now only applies in some cases | that flag's `relevantWhen` / `inertWhen` predicate |
| A command's effects changed (where files land, what it installs) | `whatItDoes`, and `catalog.ts`'s category routing if the destination moved |
| New variant category in the registry | `EXPLICIT_CATEGORIES` in `catalog.ts` — otherwise it falls back to the primitive-demo routing, which is silently wrong |

`pnpm run verify:cli-playground` (part of `verify` and `verify:quick`) fails the
build when the flag sets disagree, in either direction. It cannot check
*semantics* — a wrong `whatItDoes` or a wrong `relevantWhen` passes — so read
the flag's real behaviour, do not paraphrase its `--help` string.

Slugs offered anywhere in the playground must come from the registry indexes,
never a hand-written list. The static command cards this replaced shipped
`charts/bar/charts-bar-grouped` and `button/variants`, neither of which exists;
both 404'd for anyone who copied them. See DECISION 1.19.

### R-59 — Every CLI prompt goes through `shouldPrompt` and states its unattended answer
Never call `inquirer.prompt` directly on a code path that CI can reach. Gate it with
`helpers/fileProvenance.ts::shouldPrompt(options)` (a TTY **and** no `--yes`) and
write down what happens otherwise:
- a confirmation to **go ahead** → `--yes` proceeds; with no TTY and no `--yes`,
  refuse with a hint (`transport`, `clean`) rather than guess;
- a question that would **replace user work** → keep their version, hint `--force`.

`--yes` must never be more destructive than answering every prompt with its
default; only `--force` replaces edited files (DECISION 1.20). The pre-2026-12
`globals.css` prompt broke this — it fired on every `add`, defaulted to
"overwrite", and crashed CI (past mistake 3.20).

**Verify**: `grep -rnF "inquirer.prompt" afnoui-cli/src` — every hit sits under a
`shouldPrompt` / `canPromptInteractively` / `options.yes` guard.

---

## 5. Test / verify rules

### R-50 — Snapshots are the contract
`tests/codegen/*` snapshots pin the *byte shape* of generated code. Updating a
snapshot is a sin if you didn't intend a public-contract change. When you DO mean it,
run `pnpm exec vitest run -u` and document the diff in the PR body.

### R-51 — Registry verifiers are the second-tier gate
For every registry generator there is a `verify-*-registry-sync.mjs`. CI runs them
on every PR. If you modify a build script, also modify the matching verifier in the
same commit. The verifier's `TARGET_TO_SOURCE` map is the canonical list of files
the engine ships.

### R-52 — Production-equivalent gate: `validate:variants` + `next build` in `test/`
Run before any release-shaped PR:
```
VALIDATE_STRICT_TSC=1 npm run validate:variants
cd test && pnpm build
```
Must produce: lint 0 errors, every vitest test passing (repo and `afnoui-cli`), every
variant in `variants/index.json` installed with the strict typecheck passing, and
`pnpm build` in `test/` cleanly emitting all static pages. Last green baseline
(2026-12-25): repo 391/391, CLI 151/151, 358/358 variants. `validate:variants`
serves its own registry (`next start` on `VALIDATE_REGISTRY_PORT`, default 3105)
and uses the local CLI build — no dev server needed.

For CLI install-path changes, also prove the flag combinations end to end: install
each combination into a scratch project with the local CLI and `tsc --noEmit` it
(the 2026-12 matrix: 3 form stacks × config/static × 4 transports, plus
`transport` switch chains compared byte-for-byte against fresh installs). A
generation mode that never had an installed-and-typechecked combination is how
past mistake 3.21 shipped.

---

## 6. Don't touch this list (Forbidden changes — accumulated)

| # | Don't | Why |
|---|---|---|
| F-01 | Move DnD primitives back to `lib/dnd/*` | DECISION 1.15. Breaks CLI idempotency probe. |
| F-02 | Move DnD variants back to `components/dnd-examples/` | DECISION 1.15. Inconsistent with forms / tables / kanban / charts. |
| F-03 | Move `progress-shared.tsx` back into `components/ui/progress/` | DECISION 1.15. Variant snippet imports are pinned at `@/components/ui/progress-shared`. |
| F-04 | Use `interface X { ... }` for DnD drag-data types in snippets | Past mistake 3.14. Use `type X = { ... } & Record<string, unknown>` instead. |
| F-05 | Re-add `ref={zoneProps.ref}` alongside `{...zoneProps}` | Past mistake 3.14. Duplicate `ref` is a hard error. |
| F-06 | Use `initialFocus` on `<Calendar>` | Past mistake 3.14. `react-day-picker` v10+ uses `autoFocus`. |
| F-07 | Add `@dnd-kit/*` to any `package.json` | DECISION 1.5. Use `app/components/ui/dnd`. |
| F-08 | Delete `afnoui-cli/dist/` from git | DECISION 2.3. Published CLI needs it. |
| F-09 | Move sandbox helpers under `components/tables/` | DECISION 1.11. Use `utils/<file>`. |
| F-10 | Delete duplicated `lib/dnd/*` entries (now `components/dnd/*`) from `kanban.json` / `tables.json` "for DRY" | DECISION 1.14. The duplication IS the contract. |
| F-11 | Add `installComponent("dnd-primitives", ...)` to ship DnD via the generic component pipeline | DECISION 1.14. Multi-file + CSS doesn't fit the generic shape. |
| F-12 | Import from `app/` inside `afnoui-cli/src/` | DECISION 1.9. CLI must be self-contained. |
| F-13 | Reformat with Prettier | DECISION 1.4. Breaks snapshots, noisy diffs. |
| F-14 | Replace `useBuilderHistory` with Redux / Zustand / Jotai | DECISION 1.1. Single-config builders don't need globals. |
| F-15 | Remove `"use client"` from `app/kanban/`, `app/components/ui/dnd/` source files | DECISION 2.1, past mistake 3.3. |
| F-16 | Skip `pnpm run verify:quick` before merging | DECISION 3.X. Quality gate is non-negotiable. |

---

## 7. When in doubt

1. Read the relevant `THE_DECISION_LOG.md` entry first.
2. If your intended change contradicts a `[Accepted]` decision: stop, surface the
   conflict in chat, propose a `[Superseded]` write-up. Don't go around it.
3. If your intended change is genuinely new ground: add an entry to the decision log
   in the same commit, mark it `[Accepted]`, name the alternative you rejected.
4. Run the full gate (R-52). The cost of a Wave-N follow-up "production-readiness pass"
   is FAR higher than running `cd test && pnpm build` once before you say "done".

---

## 8. Quick "did I touch the right things?" matrix

| If you... | You must also touch |
|---|---|
| Add a new AfnoUI primitive | `scripts/build-registry.ts` ENTRIES + lab demo + variant tsx + `pnpm run build:registry` |
| Add a new form field type | `app/forms/{rhf,tanstack,action}/fields/*` + `scripts/generate-registry.ts` STACK_INSTALL + form-builder `fieldRegistry.ts` + 3 snapshot files |
| Add a new variant family (e.g. "modals/") | new build script + new verifier + new CLI alias + new `VARIANT_ROOT_ALIASES` entry + new prefix branch in `installPaths.ts` + new registry JSON shape + parser + `.ai-brain/` updates + `CURRENT_SPRINT.md` step + DECISION entry |
| Rename / move a consumer-visible directory | build script `targetPath` + verifier `TARGET_TO_SOURCE` + CLI probe (if any) + tip text + `.ai-brain/` updates + DECISION entry + Wave-N sprint entry |
| Fix a build error inside a snippet template literal | the snippet TSX in `app/registry/` or `app/components/lab/.../variants/` + `pnpm run build:variants-registry` (or `build:registry`) + rerun `validate:variants` + `cd test && pnpm build` |
| Add a new CLI subcommand | `afnoui-cli/src/cli/commands/<cmd>.ts` + `program.ts` register call + tests + `STRUCTURAL_MAP.md` § 5 update |
| Add anything that makes a network call | variant `services.ts` ONLY (R-55) — never an engine file, never a component, never `hooks.ts` itself |
| Want axios / react-query in generated code | the CLI-gated branch in the variant generator (R-56) + per-variant `npmDependencies` — never an engine import (R-53) |

If your touch matrix is empty, your change is likely a no-op or a documentation tweak.
Add the doc.
