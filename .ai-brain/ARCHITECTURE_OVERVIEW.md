# ARCHITECTURE_OVERVIEW.md

> **Synthesis layer.** A single, source-verified walkthrough of how AfnoUI turns
> authored components into files inside a consumer's repo. It ties the three
> deep docs together and pins the exact functions that do the work.
>
> This doc **synthesizes**; it does not replace. For exhaustive detail go to:
> - `CORE_IDENTITY.md` — who/what/why.
> - `STRUCTURAL_MAP.md` — every directory + dependency boundary.
> - `DATA_AND_LOGIC_FLOW.md` — the three lifecycles in narrative form.
> - `THE_DECISION_LOG.md` — decisions + past mistakes (1.x / 2.x / 3.x).
> - `AI_AGENT_RULES.md` — numbered hard rules (R-00…R-59, F-01…F-16).
> - `CLI_REFERENCE.md` — every command, flag, alias.
>
> If this file disagrees with the source, the **source wins** — fix this file.
> Anchors are `file::symbol` — grep the symbol. Line numbers were dropped on
> 2026-12-25 because every one of them had drifted.
>
> Last source-verified: 2026-12-25 (afnoui-cli `fix/cli-bugs`, 1.0.24).

---

## 1. The 30-second model

AfnoUI is a **"copy-in" distributor**: it does not publish a runtime
package consumers import from. It *writes source files into the consumer's repo*
and lets them own the code. Four layers, decoupled on purpose:

```
 app/**                scripts/build-*.ts        public/registry/*.json        afnoui-cli/
 (authoring + lab)  ──►  (bake / verify)     ──►   (the WIRE CONTRACT)     ──►   (inject into
 source of truth        generators + sync          the only thing the CLI         consumer repo)
                        verifiers                   ever reads (over HTTP)
```

The hard boundary: **`afnoui-cli/src/**` MUST NOT import from `app/**`** (R-10,
F-12). Every fact the CLI needs about a component is *baked into the registry
JSON at build time*. This is what lets the CLI ship as a standalone npm package.

**Three lifecycles** (`DATA_AND_LOGIC_FLOW.md`):
- **A — builder → exported code.** Visual builders (`app/{form,table,kanban,ui}-builder`)
  do pure codegen `(config) => string`; nothing is persisted server-side.
- **B — source → registry JSON.** `pnpm run build:*-registry` reads whitelisted
  `app/**` files, embeds their source, writes `public/registry/*.json` + a
  `app/registry/*Generated.ts` twin. A `verify-*-sync.mjs` fails CI on drift.
- **C — registry JSON → consumer repo.** `afnoui add` fetches JSON and writes
  files. **A, B, and C agree byte-for-byte** because they share one format.

---

## 2. Layer 1 — CLI & distribution flow

Entry: `afnoui-cli/src/index.tsx` → `cli/program.ts` (commander wiring) → one
`register<Cmd>Command` per file in `cli/commands/`.

### 2.1 `afnoui add` pipeline (`cli/commands/add.ts::registerAddCommand`)

1. **Config.** `getConfig()` reads `afnoui.json` from cwd. If absent, it
   auto-creates one: requires `package.json`, checks Tailwind
   (`ensureTailwindDependencyOrExit`), detects `src/` vs app-dir, calls
   `config.ts::afnoAliasesForBaseDir`, infers Tailwind v4 via `tailwindIsV4`.
2. **Classify args.** `name.includes("/")` splits **base components** (`button`)
   from **`category/variant` slugs** (`forms/forms-contact`, `charts/bar/x`).
3. **Expand base set.** Variant categories add their prereq base components:
   `charts/<type>` → `charts-<type>` + `chart-primitives`; `progress/*` →
   `progress-shared`; `toggle/*` in `TOGGLE_GROUP_VARIANTS` → `toggle-group`.
   `tables` / `kanban` / `tree` / `dnd` are **skipped here** — their engines come
   from the `ensure*` step (avoids a 404 base lookup). Any other category adds the
   category itself as a base component. `dropdown` aliases to `dropdown-menu`.
4. **Validate against `index.json`.** Unknown base names are dropped (with a note
   if the user typed them explicitly alongside a variant).
5. **Global CSS / theme.** `ensureGlobalCssSetupOrPrompt` (`cli/internal/globalsCss.ts`)
   — runs on every add; see §2.3 for when it writes.
6. **Install base components.** `operations.ts::installComponent` — recursive
   over `registryDependencies`, dedupes via `installed` set +
   `install-state.ts` globals, installs npm deps via `safeInstall`.
7. **Ensure subsystems** (order matters):
   `ensureFormSystemForVariantSlugs` → `…Table…` → `…Kanban…` → `…Tree…` → `…Dnd…`.
   Each is a no-op unless a slug in its category is present. Tree always requests
   the `toolbar` optional group (GraphToolbar files).
8. **Install variants.** `operations.ts::installVariant` picks the file set through
   `helpers/variantBundle.ts::selectVariantBundle` (form stack, `--static`) and
   applies `--axios` / `--tanstack-query` via `applyTransportOverrides` (§5), then
   writes each file. It stops at the first variant that fails.
9. **Summary.** Prints the deduped, sorted list of written paths.

### 2.2 The "ensure subsystem" pattern (forms/tables/kanban/tree/dnd)

All five share one shape — read `installTableSystemShared` / `installKanbanSystemShared`
/ `installTreeSystemShared` / `installDndSystemShared` / `installFormSystemFixed` as
variations on a theme (`chart init` is the sixth `<engine> init`, but charts are
plain components, so it installs `chart-primitives` + every `charts-*` instead):

- **Cold path** (engine absent — probed by `is<X>SystemInstalled`, e.g.
  `isKanbanSystemInstalled` checks `components/kanban/KanbanBoard.tsx`):
  full install — npm deps (+ `optionalPeers` for tables), UI components, then every
  `registry.shared` file written as a **`managed`** file.
- **Warm path** (engine present): top up runtime deps + `refresh<X>EngineSharedFiles`
  — re-writes shared engine files the CLI still owns **without `--force`** so
  registry-side engine fixes propagate on every `add`. Files the user edited are
  not touched silently — see §2.3.

Idempotency across subsystems relies on the DnD primitives being **byte-identical**
in `tables.json`, `kanban.json`, and `dnd.json` (R-22, F-10): install one then
another and the equality check skips the writes.

### 2.3 Write-decision tree (`operations.ts::writeRegistryOutputFile` + `::writeFormSystemFile`)

Every write records a sha256 in `afnoui.json::fileHashes`
(`helpers/fileProvenance.ts::recordWrittenFile`). `classifyFileDrift` compares the
file on disk with it: **cli-owned** (matches), **user-edited** (differs), or
**unknown** (no hash — written before tracking existed). "Ask" below means
`shouldPrompt(options)`: a TTY **and** no `--yes`.

```
target exists?
 ├─ no                          → write, record hash
 └─ yes
     ├─ content identical       → skip
     ├─ --force                 → overwrite (engine/component files print a diff first)
     ├─ variant file
     │    ├─ cli-owned          → overwrite silently
     │    └─ user-edited/unknown→ ask (default: keep) · no prompt possible → keep, hint --force
     ├─ engine (managed) file
     │    ├─ cli-owned          → refresh silently ("🔄 Refreshed (engine update)")
     │    ├─ unknown            → ask (default: refresh) · no prompt possible → refresh
     │    └─ user-edited        → ask (default: keep)    · no prompt possible → keep, hint --force
     ├─ component file + --debug→ show diff, ask (default: keep) · no prompt possible → keep
     └─ component file          → refuse, "use --force"
```

`globals.css` (`cli/internal/globalsCss.ts`): a configured file is kept with no
prompt; a file missing the AfnoUI theme is repaired on a TTY "yes", merged
additively under `--yes`, left alone with a hint in a non-interactive shell, and
replaced whole only by `--force`.

### 2.4 Resilience & statelessness

- **Lockfile** `.afnoui-install.lock` (`lib/locks.ts::acquireLock`) is created with
  the `wx` flag, so a second `afnoui` process really waits (up to `LOCK_TIMEOUT`,
  120s). It is **re-entrant** within one process (engine installs call
  `installComponent`, which recurses, all under the lock); only the outermost
  release deletes the file. A lock whose pid is dead is taken over at once;
  `cleanupStaleLocks` also clears locks older than 5 min whose pid is gone.
- **Network** `lib/network.ts::fetchWithCircuitBreaker`: network failures and 5xx
  are retried with backoff and count toward the breaker (3 → 60s cooldown). A
  **4xx is thrown once, never retried, and never counts** — a mistyped slug is not
  an outage.
- **Stateless** `ENABLE_CACHE = false` — no `.afnoui-cache/`; every install hits HTTP.
- **Package manager** `detectPackageManager` by lockfile (pnpm→yarn→bun→npm);
  `safeInstall` skips already-present deps and promotes dev→runtime when needed.
- **Non-interactive runs** `-y` / `--yes` (global): confirmations go ahead, edited
  files are kept; only `--force` replaces edited files. Without it, commands that
  must confirm (`transport`, `clean`) refuse in a non-TTY shell instead of hanging.
- **Registry URL** `constants.ts::getRegistryUrl`: `AFNOUI_REGISTRY_URL` override →
  `NODE_ENV=development` ⇒ `http://localhost:3000/registry` → else production CDN
  `https://afnoui.com/registry`.

---

## 3. Layer 2 — Directory & token topology (the mirror principle)

**The repo's layout is the consumer's layout.** A source dir in `app/` maps to a
stable consumer dir (R-40). Authoring on the left, what the user gets on the right:

| In-app source | Ships to consumer | Via |
|---|---|---|
| `app/components/ui/<name>.tsx` | `components/ui/<name>.tsx` | `<name>.json` (one per primitive, listed in `index.json`) |
| `app/components/ui/charts/<type>.tsx` | `components/ui/charts/<type>.tsx` | components |
| `app/components/ui/dnd/*` | `components/dnd/*` (**Wave-7**, was `lib/dnd`) | `tables/kanban/dnd.json` (identical bytes) |
| `app/components/ui/progress/progress-shared.tsx` | `components/ui/progress-shared.tsx` (flat!) | components (R-41, F-03) |
| `app/forms/{rhf,tanstack,action}/**` | `components/forms/**` | `forms.json` stacks |
| `app/kanban/**` | `components/kanban/**` | `kanban.json::shared` |
| `app/table-builder/TablePreview.tsx` + `app/tables/**` (engine) | `components/tables/*` | `tables.json::shared` |
| `app/trees/**` (`TreeCanvas`, `treeLayout`, `types`) + `app/components/ui/graph/*` | `components/tree/*` + `components/graph/*` | `tree.json::shared` / `optionalShared` |
| `app/utils/{cellJsRunner,rowDialogTemplate}.ts` | `utils/<file>` (**neutral**, not the `utils` alias) | shared (R-42, DECISION 1.11) |
| `app/lib/utils.ts` | `lib/utils.ts` (the `cn` helper file) | components |
| variant TSX (forms/tables/kanban/charts/dnd) | `<root>/<slug>/…` top-level | `variants/<cat>/<slug>.json` |

### 3.1 Placement routing (`helpers/installPaths.ts::resolveRegistryOutputPath`)

Prefix-first, then longest-alias match:
- `ui-variants/` → `aliases.uiVariants` (depth-agnostic by design); a legacy
  `components/ui/<primitive>/<slug>` path is also routed there.
- `forms/` `charts/` `tables/` `kanban/` `tree/` `dnd/` → the matching **variant-root
  alias** (`aliases.{formVariants,chartVariants,tableVariants,kanbanVariants,treeVariants,dndVariants}`).
  These six are `VARIANT_ROOT_ALIASES` and are deliberately excluded from the
  generic alias loop.
- `utils/<file>` → `resolveUtilsHelperPath`: a sibling
  `<libBase>/utils/` DIRECTORY (app-dir → `app/utils`, src → `src/utils`, flat →
  `utils`). **Not** the `utils` *alias*, which is the `lib/utils.ts` cn FILE —
  conflating them collides on case-insensitive filesystems (DECISION 1.11).
- everything else → longest-alias-first match over the non-variant aliases
  (cached per `aliases` ref in a `WeakMap`, `getNonVariantAliasEntries`).
- **R-12 watch:** there are now 8 hardcoded prefix rules (`ui-variants/`, six
  variant roots, `utils/`) plus the legacy `components/ui/<p>/<slug>` regex — past
  the point R-12 asked to externalize them to a `routing.json`. Do that before
  adding another `if`.

### 3.2 Alias inference (`config.ts::inferMissingAliasFields`)

Old `afnoui.json` files get missing aliases backfilled from siblings by string
surgery (e.g. `…/tables` → `…/kanban` → `…/dnd`, `…/components` → `…/lib`). It
never overwrites a user-set value. The one migration: in a config written before
`formVariants` existed, `forms` meant the variants folder — it moves into
`formVariants` and `forms` is reset to the default engine folder
(`<components>/forms`). A modern config keeps a custom `forms` (engine folder);
form variant files, which are built with their engine imports baked in as
`../../components/forms/…`, get those imports re-pointed at the configured
folder by `helpers/imports.ts::rewriteFormEngineImports` (run in
`prepareRegistryOutputContent`; a no-op with default aliases).
`afnoAliasesForBaseDir` derives the whole alias set
from app-dir-vs-src detection at init time. The repo's own root `afnoui.json`
points aliases back at `app/**` so the website can self-host the registry.

---

## 4. Layer 3 — Component injection (read → transform → write)

Each file goes through **two transform passes**, then directive policy, then write.

### 4.1 Pass 1 — placement
`resolveRegistryOutputPath(file.path, aliases)` (see §3.1) → logical consumer path.

### 4.2 Pass 2 — source text (alias swap, then relative rewrite)
Both run, in this order; the relative rewrite is skipped for some variant files.
- **Alias-prefix swap** — `operations.ts::transformPath`: rewrites `~alias`,
  `"alias/`, `'alias/` to the consumer's alias using pre-compiled regexes cached
  per `aliases` ref (`getAliasPatterns`). Every caller runs it before writing.
- **Alias→relative** — `helpers/imports.ts::rewriteAliasedImportsToRelative`:
  turns `@/components/ui/button` into `./`/`../` specifiers resolved against the
  target file on disk (`resolveAliasedImportSpecifier` + `pickResolvedModuleFile`).
  Runs inside `operations.ts::prepareRegistryOutputContent`, which both
  `writeRegistryOutputFile` and `afnoui transport`'s diff preview call.
- **THE SKIP RULE** — for chart/table/kanban/tree **variant** files,
  `prepareRegistryOutputContent` **skips** the relative rewriter. Variant bundles
  cross two alias roots in one file, so their `variantBundle.ts` builders
  pre-rewrite imports to relative at **build time** (DECISION 1.12, past mistake
  3.8). The CLI's rewriter only does flat alias swaps, never `../` arithmetic.

### 4.3 Framework-aware `"use client"` (`helpers/imports.ts::applyClientDirectivePolicy`)
- `framework === "next"`: inject `"use client"` **iff** the file actually uses a
  client feature (`usesClientFeatures` — hooks, custom `useX(`, JSX `onX=`, browser
  globals; comments/strings stripped first). Existing directives preserved.
- `framework === "none"` (Vite/CRA/unknown): strip both `"use client"` and
  `"use server"` (dead/illegal outside App Router).
- Source files that use hooks already carry `"use client"` at authoring time
  (R-25, F-15) — CLI injection is a safety net, not the primary mechanism.
- Framework resolved once via `resolveTargetFramework` (`AFNOUI_FRAMEWORK` env →
  `detectFramework`).

### 4.4 Targeted fixups
- `helpers/imports.ts::rewriteChartPrimitivesImportForInstalledCharts`:
  `../chart-primitives` → `../ui/chart-primitives` when a chart engine lands in
  `components/charts/` next to `components/ui/`.
- `installVariant` removes legacy `forms/<variant>.tsx` and
  `components/forms/variants/<variant>/` left by pre-Wave layouts.

### 4.5 Tailwind / theme (`operations.ts::handleTailwindSetup`)
v4 → idempotently ensures `@import "tailwindcss"` + appends the `@theme` block to
`globals.css` (skips if `@theme` exists). v3 → writes CSS variables + a
`tailwind.config.{ts,js}`. With `overwriteCss` (only `--force`) it replaces the
whole file with `theme.json`'s version instead. `verify:theme-export-sync` keeps
the theme export plan (`app/data/globalsCssExportPlan.ts`) aligned with
`app/globals.css`.

---

## 5. Registry JSON shapes (quick reference)

Validated by `helpers/registryShape.ts` (parsers throw LOUD at the boundary).

There is **no `components.json`** — base primitives are one file each.

- **`index.json`** — `string[]` of base component names. `variants/index.json` —
  `string[]` of every `<category>/<slug>` (358 today).
- **`<name>.json`** (one per primitive, incl. `charts-<type>`, `chart-primitives`,
  `progress-shared`, `utils`) — `{name, dependencies, devDependencies,
  registryDependencies, files[{path, type, content}]}`.
- **`theme.json`** — `{version, v4.css, v3{variables, config}}`.
- **`forms.json`** — `shared.{core,hook,util}` + per-stack `stacks.{rhf,tanstack,action}`
  (`fixed.{core,hook,util}` + `fields{}`) + `stackInstall` (npm + uiComponents).
  Engine files use `code`, not `content`.
- **`tables.json` / `kanban.json`** — `{table,kanban}Install` (+ `optionalPeers`
  for tables) + `shared[]` of `{path, code, language}` engine + `components/dnd/*` +
  `utils/*`. **No `@dnd-kit/*`** (R-04, F-07).
- **`tree.json`** — `treeInstall` + `shared[]` (TreeCanvas, treeLayout, types,
  `graph/types.ts`) + `optionalShared[{feature:"toolbar", files, uiComponents, npmDependencies}]`.
- **`dnd.json`** — `dndInstall` (`uiComponents:["utils"]`) + the 7 `components/dnd/*`
  primitives only.
- **`variants/<cat>/<slug>.json`** — `{name, category, variant, files[], features?,
  npmDependencies?}`, `content` **already rewritten to relative** for
  chart/table/kanban/tree/dnd. Forms ship `files: []` and keep their files in
  `stacks{rhf,tanstack,action}` + `staticStacks{…}` (`--static`).
- **Transport overrides** (R-56) on a variant: `transport{axios?, tanstack?, combined?}`
  — each group `{files, npmDependencies}` replaces files by path when its flag is
  on. `combined` exists only when both axes rewrite the same file (form page
  components); with both flags it is used *instead of* the union. Forms also ship
  `stackTransport{rhf,tanstack,action}` and `staticStackTransport{…}` — overrides
  diffed against *that* bundle; the top-level `transport` is the rhf/config block,
  kept for CLIs that predate the per-stack keys. Pick + apply via
  `afnoui-cli/src/lib/helpers/variantBundle.ts`.

---

## 6. Edge cases & guardrails (the load-bearing ones)

- **Variant install with no engine** → `ensure*ForVariantSlugs` installs the engine
  first; the user only ever types the variant.
- **Engine drift on existing projects** → warm-path `refresh*EngineSharedFiles`
  (managed, no `--force`).
- **Sandbox helper would collide with `lib/utils.ts`** → `resolveUtilsHelperPath`
  routes to a neutral `utils/` dir (DECISION 1.11, F-09).
- **DnD drag-data generics** → `type X = { id: string } & Record<string, unknown>`,
  never `interface X` (R-32, F-04). Drop zones spread `{...zoneProps}` only, never
  `ref={zoneProps.ref} {...zoneProps}` (R-33, F-05).
- **Forbidden deps** → `@dnd-kit/*`, redux/zustand/jotai/valtio, prettier,
  playwright/cypress (R-04). DnD is the in-house `app/components/ui/dnd`.
- **Concurrent / crashed installs** → exclusive, re-entrant lockfile; dead-pid
  takeover. **Registry down** → circuit breaker (4xx excluded). **User-modified
  file** → `fileHashes` provenance: kept unless the user confirms or passes `--force`.
- **CI / scripts** → `--yes` never prompts and never replaces edited files.

### Production gate (R-03/R-52 — run before "done")
```
pnpm lint && pnpm test && pnpm run build:cli && (cd afnoui-cli && npm test) \
  && pnpm run verify:quick && VALIDATE_STRICT_TSC=1 pnpm run validate:variants \
  && cd test && pnpm build
```
`validate:variants` builds the site, serves it with `next start` on
`VALIDATE_REGISTRY_PORT` (default 3105), and installs every variant into the
gitignored `test/` app with the **local** CLI build — no dev server needed.
`VALIDATE_STRICT_TSC=1` is what typechecks the installed code; without it,
generated-code type errors slip through.

**Branch pairing:** `verify:cli-playground` reads `afnoui-cli/src` on disk, so
run gates with `afnoui-cli` checked out on the branch that matches the main
repo's (main-repo branch from `dev` ↔ `afnoui-cli` `main`).
And per R-00: any edit to a shipped file (`app/components/ui/**`, `app/forms/**`,
`app/kanban/**`, `app/components/ui/dnd/**`, `app/components/lab/dnd/variants/**`,
`app/registry/**`, the sandbox utils) MUST rebuild its registry generator in the
same commit.

---

## 7. Drift reconciled + things to watch

Caught during the source scan and **fixed** (see commit alongside this doc):

1. ~~**Registry URL** — `STRUCTURAL_MAP.md` claimed the prod CDN URL is "commented
   out."~~ Corrected: `constants.ts:17 getRegistryUrl` actively returns
   `https://afnoui.com/registry` for non-dev; the dev branch keys
   on `NODE_ENV === "development"`; `AFNOUI_REGISTRY_URL` overrides both.
2. ~~**`lib/dnd` vs `components/dnd`**~~ — Wave-7 moved DnD primitives to
   `components/dnd/*`. Stale **present-tense** mentions were corrected in the
   table/kanban install tips (`operations.ts`), the `build-dnd-registry.ts` header,
   and `DATA_AND_LOGIC_FLOW.md`. Build scripts already emit `components/dnd/*`
   (verified against `public/registry/variants/**`).
3. **2026-12-25 source re-scan.** Every `file:line` anchor had drifted (now
   `file::symbol`); the tree subsystem was missing from §2; the write-decision tree
   predated `fileHashes` provenance; `components.json` (never existed) was listed
   as a registry file; §4.2 claimed the two import passes were exclusive; §3.2
   claimed no alias is ever overwritten (`forms` was — now user-configurable,
   DECISION 1.22). The same pass fixed the
   CLI bugs this doc now describes (lock, 4xx retry, forms transport, globals.css
   prompt) — see `THE_DECISION_LOG.md` 1.20–1.22 and 3.17–3.24.

**By design — not drift:**
- **Historical `lib/dnd` references remain on purpose** in `THE_DECISION_LOG.md`
  and `CURRENT_SPRINT.md` (they document the Wave-7 *migration*: "was `lib/dnd`").
  Leave them — rewriting history there is wrong.
- **Version fields differ:** `constants.ts CLI_VERSION` (the published CLI) vs root
  `afnoui.json version` (the website's self-host manifest) track separately. Per
  AGENTS.md a CLI publish bumps `afnoui-cli/package.json` + `CLI_VERSION` only.

---

## 7b. The transport seam (Wave-9)

The three-layer pipeline above answers *where code lands*. This answers *who is
allowed to edit it*, which is the second axis of the same model.

**The problem it fixes.** Engine files are hash-tracked and replaced by
`afnoui add --force` / `update`. So any user-changeable code that lives in an
engine file is a trap: the user edits it, the next update silently reverts them.
Pre-Wave-9 the table row-action `fetch`, the toast policy, and the forms
axios + react-query stack all sat in engine files.

**The rule.** Split by purity, not by file (R-54):

```
ENGINE (afnoui-owned, never edited)          VARIANT (user-owned, edit freely)
──────────────────────────────────           ─────────────────────────────────
token grammar, request descriptors,     →    which client sends it, headers,
response mapping, loading/pagination         auth, caching, toasts, rollback
state machines                               policy, error copy
        │                                            │
        └──────── injected port (React context) ─────┘
                  default = fetch + React state
```

**Where it is implemented.**

| Engine | Pure half | Port + default |
|---|---|---|
| forms | `app/forms/transport/requestBuilder.ts`, `utils/dependentApiRequest.ts` | `transport/context.tsx` → `defaultTransport.ts` (fetch) + `localStateAdapter.ts` (React state) |
| tables | `app/tables/transport/requestBuilder.ts` | `transport/context.tsx` → `defaultTransport.ts` (fetch) + bundled toast notifier |
| kanban / tree / dnd / charts | n/a — engines make no network calls | variant `services.ts` only |

**Consumer-side shape** (R-55): `component → hooks.ts → services.ts`, one
direction, and only the hook layer may call services.

**Why the default is `fetch` + React state** (R-56): a bare install must add no
transport dependency. `localStateAdapter.ts` reimplements react-query's 5-min
stale / 10-min gc / in-flight de-dupe precisely so removing the dependency is not
a behavioural regression. The axios and react-query paths still exist as
CLI-gated generated code — selected by a flag, never hand-written, and marked
`TODO(cli-gated)`.

Full rationale and the rejected alternatives: `THE_DECISION_LOG.md § 1.17`.

---

## 8. Where to look next

| I want to… | Open |
|---|---|
| add a primitive / variant / field | `AI_AGENT_RULES.md §8` matrix + the matching `scripts/build-*.ts` |
| understand a routing decision | `installPaths.ts` + `THE_DECISION_LOG.md` (1.11, 1.12, 1.14, 1.15) |
| change the registry shape | `lib/types.ts` + `helpers/registryShape.ts` + R-11 |
| trace a CLI command | `cli/commands/<cmd>.ts` → `lib/operations.ts` |
| see the full dir map | `STRUCTURAL_MAP.md` |
| check current wave / queued work | `CURRENT_SPRINT.md` |
