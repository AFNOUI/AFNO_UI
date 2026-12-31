# AfnoUI CLI — Authoritative Command Reference

> One-stop reference for every `afnoui` command, every flag, every variant
> category, every alias. Built from the registry index (319 variants across
> 38 categories) on 2026-05-15; commands, flags and overwrite rules re-verified
> against `afnoui-cli/src` on 2026-12-25 (358 variants, 39 categories — run
> `npx afnoui list variants` for the live list; §13's tables / kanban / tree lists are from the registry, the others are
> the 2026-05 snapshot).
>
> When this file disagrees with `afnoui-cli/src/**` or `public/registry/**`,
> trust the source code / registry — and open a PR to fix this file.

## 0. TL;DR

```bash
# Bootstrap a brand-new project
npx afnoui init                                      # primitives + Tailwind + globals.css
npx afnoui init --dnd                                # also installs Pointer DnD engine

# Install variants
npx afnoui add button card dialog                    # base primitives
npx afnoui add forms/forms-contact                   # React Hook Form (default)
npx afnoui add forms/forms-job-application --tanstack
npx afnoui add forms/forms-contact --stack action
npx afnoui add tables/tables-server-crm              # table engine + DnD + variant
npx afnoui add kanban/kanban-sprint-board            # kanban engine + DnD + variant
npx afnoui add charts/bar/grouped                    # specific chart variant
npx afnoui add dnd/sortable-list                     # DnD engine + demo
npx afnoui add forms/forms-contact --static          # unrolled JSX instead of formConfig.ts
npx afnoui add tables/tables-server-crm --axios      # axios instead of fetch (R-56)

# Engines without a variant
npx afnoui table init        # also: kanban init · tree init · dnd init · chart init · form init

# CI / scripts — never prompts, never replaces files you edited
npx afnoui add forms/forms-contact --yes

# Maintenance
npx afnoui list                                      # base components
npx afnoui list variants --json                      # scriptable variant index
npx afnoui doctor                                    # health check
npx afnoui diagnose                                  # auto-repair locks + cache
npx afnoui update button input                       # refresh primitives
npx afnoui clean                                     # interactive uninstall
```

## 1. Global flags (any command)

These attach to the root program and propagate to every sub-command.

| Flag | Behaviour |
|---|---|
| `--dry-run` | Preview every write and every `npm/yarn/pnpm install` without touching disk or the package manager. Combine with any command. |
| `--debug`   | Print stack traces, the registry fetch URLs, the detected package manager, and verbose write-skipped reasons. |
| `--force`   | Overwrite managed files even when the user edited them locally. Required to re-bootstrap an already-initialized project with `init`. |
| `-y`, `--yes` | Never stop to ask — for CI and scripts. Questions that ask whether to go ahead are answered yes (`transport`'s rewrite, `clean`'s confirmation, adding the theme to a `globals.css` that lacks it — merged, not replaced, except an untouched create-next-app starter, which holds no work of yours and is replaced). Questions that would replace your work keep your version (edited engine/variant files, `clean`'s optional folders). On `add` / `update` only `--force` replaces edited files. Two exceptions are the confirmed action itself: `transport --yes` rewrites that variant's transport-owned files even if edited, and `clean --yes` deletes the UI folder. An engine file with **no** recorded hash (installed before tracking) is treated as CLI-owned and refreshed — the log says so. Works before or after the subcommand. |

Without `--yes`, a command that must confirm (`transport`, `clean`) **refuses**
in a non-interactive shell rather than guessing; every other prompt takes its
keep-your-file default.

## 2. Command index

| Command | Purpose | Key flags |
|---|---|---|
| `init` | Scaffold `afnoui.json`, install Tailwind + base UI primitives + globals.css | `--dnd`, `--force`, `--dry-run` |
| `add [components...]` | Install one or more base components and/or variant bundles | `--stack`, `--react-hook-form`, `--tanstack`, `--action`, `--static`, `--no-static`, `--axios`, `--tanstack-query` |
| `form init` | Install shared form types + ONE stack (RHF / TanStack / Action) | `--stack`, `--react-hook-form`, `--tanstack`, `--action` |
| `table init` · `kanban init` · `tree init` · `dnd init` | Install that engine's shared files + deps, no variant (one factory: `commands/system.ts`) | (global only) |
| `chart init` | Install `chart-primitives` + every `charts-*` type | (global only) |
| `update [components...]` | Re-fetch + overwrite base components (always `--force`) | (global only) |
| `transport [variant]` | Switch an installed variant's transport, or list current choices | `--axios`, `--fetch`, `--tanstack-query`, `--local-state` (+ global `--yes`) |
| `list [scope]` | List base components OR every `category/variant` slug | `--json`, scope = `variants` |
| `doctor` | Verify Tailwind + globals.css + cn helper + registry connectivity | (global only) |
| `diagnose` | Auto-repair stale install locks + expired registry-cache entries | (global only) |
| `clean` | Interactive removal of UI components, form system, form variants, `afnoui.json` | (global only) |
| `help` | Print the full menu with copy-pasteable examples | (global only) |

## 3. `afnoui init`

**Purpose:** Bootstrap a project for AfnoUI in one shot.

**What it does (in order):**

1. Asserts `package.json` exists.
2. Ensures Tailwind is installed (auto-detects Tailwind v4 vs v3 from `package.json`). When it is missing, installs `tailwindcss` + `@tailwindcss/postcss` and creates `postcss.config.mjs` (an existing PostCSS config is never edited — the log says what to add).
3. Writes `afnoui.json` with auto-detected aliases.
4. Confirms / writes `globals.css` with the AfnoUI theme tokens (`@theme` block for v4, `:root` vars for v3). "Already themed" means the AfnoUI tokens (`--primary`, plus `--color-primary` on v4) are present — any `@theme` / `:root` is not enough. With `--yes` the theme is merged into your file; an untouched starter stylesheet (create-next-app with or without Tailwind, create-vite react-ts) is replaced instead, because its unlayered rules would override the theme. A project whose theme is missing counts as partially initialized, so re-running `init --yes` repairs it.
   - **Which stylesheet:** the first that exists of `app/globals.css` (or `src/app/`), `styles/globals.css` (Pages Router), `src/index.css` (Vite — `main.tsx` imports it), `src/globals.css`, `globals.css`, `index.css`. With none, it is created where that kind of project keeps it (`app/globals.css`, `styles/globals.css` for a Pages-only Next app, `src/index.css` otherwise).
   - **Tailwind v3:** the stylesheet gets the `@tailwind` directives + AfnoUI variables, and the theme goes in `tailwind.afnoui.preset.js` (CommonJS or ESM to match the package). Your existing `tailwind.config.*` only gains `presets: [...]` — content globs, theme and plugins stay yours; a config shape it can't edit safely is left alone with the exact line to add. With no config, a complete one is written. `--force` rewrites both. A stray `tailwind.config.ts` that AfnoUI ≤ 1.0.27 wrote next to your own config is removed. `doctor` checks the preset is wired.
5. Generates `lib/utils.ts` with the `cn` helper.
6. Fetches every entry from `index.json` and installs the matching UI primitive.
7. If `--dnd` is set, also installs the Pointer DnD engine (`components/dnd/*` + `lucide-react`).

**Flags:**

| Flag | Effect |
|---|---|
| `--dnd` | Also install the Pointer DnD primitives. Safe when AfnoUI is already initialized — falls back to a DnD-only install. |
| `--force` | Re-bootstrap an already-initialized project, overwriting managed files. |
| `--dry-run` | Print every planned write + install without touching disk. |
| `--debug` | Show the registry URL, the chosen package manager, and a stack trace on failure. |

**Examples:**

```bash
npx afnoui init                  # default
npx afnoui init --dnd            # default + Pointer DnD engine
npx afnoui init --force          # re-bootstrap
npx afnoui init --dnd --dry-run  # preview-only
```

## 4. `afnoui add [components...]`

**Purpose:** Install one or more base components and/or variant bundles.

**Argument shape:**

Each positional argument is one of:

* a **base component slug** — e.g. `button`, `dialog`, `form`.
* a **`<category>/<variant>` slug** — e.g. `forms/forms-contact`, `tables/tables-server-crm`.
* a **`charts/<type>/<variant>` slug** — e.g. `charts/bar/grouped`.

Pass any number of arguments; mixing kinds is supported.

**Category routing (where files land):**

| Slug pattern | Install root | Side-effects |
|---|---|---|
| `forms/<slug>` | `aliases.formVariants` (default `forms/`) | + form engine + RHF/TanStack/Action stack |
| `tables/<slug>` | `aliases.tableVariants` (default `tables/`) | + table engine + Pointer DnD + sandbox helpers |
| `kanban/<slug>` | `aliases.kanbanVariants` (default `kanban/`) | + kanban engine + Pointer DnD + sandbox helpers |
| `charts/<type>/<slug>` | `aliases.chartVariants/<type>/<slug>/` | + `chart-primitives` base |
| `tree/<slug>` | `aliases.treeVariants` (default `tree/`) | + tree engine (`TreeCanvas`, layout, types) + GraphToolbar files |
| `dnd/<slug>` | `aliases.dndVariants` (default `dnd/`) | + Pointer DnD engine (`components/dnd/*`) |
| `progress/<slug>` | `aliases.uiVariants` | + `components/ui/progress-shared.tsx` |
| `<primitive>/<slug>` | `aliases.uiVariants` (default `ui-variants/`) | (lab primitive demos, e.g. `badge/badge-outline` → `app/ui-variants/badge/badge-outline.tsx`) |
| `<base>` | `aliases.ui` (default `components/ui/`) | + every transitive dep |

`add` stops at the first variant that fails (e.g. a 404 for an unknown slug).
A 4xx is reported once and never retried.

### File ownership & overwrite rules

Every file the CLI writes is hashed into `afnoui.json::fileHashes` (logical path → truncated
sha256 of the written content). On a later install, when on-disk content differs from the
registry, that hash says WHO wrote it: `cli-owned` (byte-identical to our last write),
`user-edited` (diverged), or `unknown` (no record — pre-tracking install or user-created).

"Prompt" below happens only with a TTY and without `--yes`; otherwise the stated
unattended answer applies.

| Zone | Content matches registry | `cli-owned` drift | `unknown` drift | `user-edited` drift |
|---|---|---|---|---|
| Engine (`components/**`, `utils/*`, `hooks/*` — `managed: true`) | skipped, no output | refreshed silently (`🔄 Refreshed …`) | prompt (default **yes**) · unattended: **refreshed** | prompt (default **no**) · unattended: **kept** with a `--force` hint |
| Variant (`tables/ · kanban/ · tree/ · charts/ · dnd/ · forms/ · ui-variants/`) | `⚠️ already installed. Use --force` | rewritten (form-stack switches, codegen updates) | prompt (default **no**) · unattended: **kept** | prompt (default **no**) · unattended: **kept** with a `--force` hint |
| Base component (`components/ui/<slug>.tsx`) | `⚠️ already exists. Use --force` | — | `⚠️ already exists. Use --force` | `⚠️ already exists. Use --force` |
| `globals.css` | configured → kept, no prompt | — | missing the AfnoUI theme → prompt to repair (default yes) · `--yes`: theme **merged in** · no TTY: **kept** with a hint | (same) |

`--force` overwrites everywhere without prompting; engine and component writes print a line
diff first, variant writes do not, and `globals.css` is replaced whole. `--dry-run` previews
every write without touching disk. Nothing the user wrote is replaced without an explicit
`--force` or an interactive yes — the only silent writes are new files, engine files still
byte-identical to what the CLI last wrote, and pre-tracking (`unknown`) engine files in an
unattended run.

`init` follows the same rules (since 2026-12-25): primitives go through the same write
path as `add`, a re-run merges `afnoui.json` (keeping `fileHashes`, `transports` and your
aliases) instead of replacing it, and `lib/utils.ts` is kept when it already exports
`cn` — only `--force` replaces it.

Variant registry entries may carry `npmDependencies` (auto-detected from the variant's own imports, e.g. `axios`, `zod`, `@tanstack/react-query`, embla plugins). `add` installs them before the base-component pass, so a variant works even in a project that never ran the matching engine `init`.

**Transport flags (R-56; variants with a `services.ts` / `hooks.ts` seam):**

| Flag | Effect |
|---|---|
| _(none)_ | `fetch` + React state — adds no dependency (default) |
| `--axios` | `services.ts` (and, for forms, the page's transport provider) uses axios; installs `axios` |
| `--tanstack-query` | the hook layer uses TanStack Query; installs `@tanstack/react-query` |
| both | both — form variants get a dedicated combined page so neither wiring is lost |

The choice is recorded in `afnoui.json::transports` (with the form stack and
`--static` mode) and sticks on later `add` / `update` until changed — use
`afnoui transport` to switch an installed variant without overwriting your edits.

**Form-stack flags (apply ONLY to `forms/<slug>` arguments):**

| Flag | Stack installed |
|---|---|
| _(none)_ | React Hook Form (default) |
| `--stack rhf` | React Hook Form (explicit) |
| `--stack tanstack` | `@tanstack/react-form` |
| `--stack action` | React 19 `useActionState` |
| `--react-hook-form` | Same as `--stack rhf` |
| `--tanstack` | Same as `--stack tanstack` |
| `--action` | Same as `--stack action` |

Pass either `--stack` or one boolean flag. Both together must agree (`--stack tanstack --tanstack` is fine); `--stack rhf --tanstack` is an error rather than a silent pick.

**Implementation-mode flag (applies ONLY to `forms/<slug>` arguments):**

| Flag | Page installed |
|---|---|
| _(none)_ | JSON Config — a `formConfig.ts` field array + generic `<ReactHookForm config={...}/>` that reads it at runtime (default) |
| `--static` | Static JSX — each field hand-unrolled as literal JSX in the page component; no `formConfig.ts`, no runtime dispatcher |
| `--no-static` | Back to JSON Config after a `--static` install |

Falls back to the JSON Config version (with a warning) if a variant ships no static bundle for the requested stack.

A form's stack and mode are recorded per variant and kept on a later plain
`add` (the log says so) — a stack flag or `--static` / `--no-static` changes them.

**Examples:**

```bash
# Pure primitives
npx afnoui add button card dialog input

# Forms with explicit stack
npx afnoui add forms/forms-contact                          # RHF (default)
npx afnoui add forms/forms-job-application --tanstack       # TanStack Form
npx afnoui add forms/forms-payment --stack action           # React 19 ActionForm
npx afnoui add forms/forms-contact --static                 # hand-unrolled JSX page

# Tables / Kanban / Charts / DnD
npx afnoui add tables/tables-server-crm
npx afnoui add kanban/kanban-sprint-board
npx afnoui add charts/bar/grouped
npx afnoui add charts/heatmap/default
npx afnoui add dnd/sortable-list

# Mixed
npx afnoui add button card forms/forms-contact tables/tables-default-pin

# Maintenance
npx afnoui add forms/forms-contact --dry-run   # preview
npx afnoui add forms/forms-contact --force     # overwrite local edits
```

## 5. `afnoui form init`

**Purpose:** Install the AfnoUI form runtime ONCE per stack (shared field
types, the `cn` helper, the FormField glue, TanStack Query for async fields,
plus the chosen form stack).

**Flags:**

| Flag | Stack |
|---|---|
| `--stack rhf` (default) | React Hook Form 7 + `@hookform/resolvers` + `zod` |
| `--stack tanstack` | `@tanstack/react-form` 1.x |
| `--stack action` | React 19 `useActionState` |
| `--react-hook-form` | Same as `--stack rhf` |
| `--tanstack` | Same as `--stack tanstack` |
| `--action` | Same as `--stack action` |

**Idempotency:** re-running with the same stack is a no-op. Re-running with
a different stack installs the second stack alongside the first.

**Examples:**

```bash
npx afnoui form init                            # RHF (default)
npx afnoui form init --stack rhf                # explicit RHF
npx afnoui form init --tanstack                 # TanStack Form
npx afnoui form init --action                   # React 19 ActionForm
npx afnoui form init --stack tanstack --dry-run # preview-only
npx afnoui form init --tanstack --force         # overwrite managed files
```

After `form init`, add a real variant with `npx afnoui add forms/<slug>`.

## 6. `afnoui update [components...]`

**Purpose:** Re-fetch and overwrite installed BASE components from the registry.
This is `add` with `--force` baked in, scoped to base components only.

**Why it's separate from `add --force`:**

* `update` works only on **base** slugs (the names from `npx afnoui list`).
* `add --force` is required for **variants** (`<category>/<variant>`).

**Examples:**

```bash
npx afnoui update button input             # refresh two primitives
npx afnoui update calendar form            # refresh primitives with peer deps
npx afnoui update button --dry-run         # list what would be written (no diff)
```

## 6b. `afnoui transport [variant]`

**Purpose:** Change which transport an already-installed variant uses, touching
only the files that transport axis owns. Run with no argument to list what every
installed variant is currently on.

**Why it's separate from `add --force`:** `add --force` rewrites **every** file
in the bundle, so switching an HTTP client also discarded whatever you had
customised in the component and config. `transport` restricts the write to the
axis you named.

**Flags** — two independent axes (R-56), both reversible:

| Flag | Effect | Installs |
|---|---|---|
| `--axios` | requests go through axios | `axios` |
| `--fetch` | requests go through built-in `fetch` (the default) | — |
| `--tanstack-query` | results held in TanStack Query | `@tanstack/react-query` |
| `--local-state` | results held in plain React state (the default) | — |

Skip the confirmation with the global `-y` / `--yes`.

Each axis moves **only when a flag names it**, so `--axios` will not reset an
existing TanStack Query choice. Opposing flags (`--axios --fetch`) are rejected.

**What it touches:** the union of the paths named by the axes that are actually
changing — typically `services.ts` for the HTTP axis, `hooks.ts` +
`constants.ts` for the query axis. A few bundles legitimately include the
component in an axis (tables' `--axios` owns `DataTable.tsx`; every form's page
component mounts the transport provider), because the component body differs
per transport; those are named explicitly before the prompt. Every change is
shown as a diff first.

**Form variants:** the overrides differ per stack and per `--static`, so
`transport` uses the bundle recorded at install (`afnoui.json → transports`),
or detects it from the installed page component for installs made before the
CLI recorded it. The rewritten files are byte-identical to a fresh `add` with the
same stack and transport flags — including a transport-owned page you edited:
confirming the switch (or `--yes`) replaces it, after showing the diff.

**Not installed:** if none of the variant's files exist, `transport` exits 1 and
prints the `afnoui add <variant> --axios …` command to use instead.

**Turning an axis off does not uninstall the package** — another part of the
project may import it. The command prints a note instead.

The effective choice is recorded in `afnoui.json → transports["<cat>/<slug>"]`,
so a later plain `add` / `update` keeps it rather than reverting to the default.

**Examples:**

```bash
npx afnoui transport                                          # list current transports
npx afnoui transport tables/tables-server-crm --axios          # fetch -> axios
npx afnoui transport tables/tables-server-crm --fetch          # and back again
npx afnoui transport forms/forms-contact --tanstack-query      # add TanStack Query
npx afnoui transport forms/forms-contact --local-state         # drop it again
npx afnoui transport tree/tree-org --axios --dry-run           # preview, write nothing
npx afnoui transport tree/tree-org --axios --yes               # CI, no prompt
```

Without `--yes` in a non-interactive shell the command refuses rather than
writing unattended. `--dry-run` never writes.

## 7. `afnoui list [scope]`

**Purpose:** Read-only listing of what `add` knows how to install.

**Modes:**

| Form | Output |
|---|---|
| `npx afnoui list` | Base components (button, dialog, input, …) |
| `npx afnoui list --json` | Same, as a JSON array |
| `npx afnoui list variants` | Every `<category>/<variant>` slug |
| `npx afnoui list variants --json` | Same, as a JSON array |

**Examples:**

```bash
npx afnoui list
npx afnoui list --json
npx afnoui list variants
npx afnoui list variants --json | jq '.[] | select(startswith("forms/"))'
npx afnoui list variants --json | jq '.[] | select(startswith("charts/bar/"))'
```

## 8. `afnoui doctor`

**Purpose:** Read-only health check; never touches disk or package manager.

**What it verifies:**

1. `cn` helper exists at `aliases.utils` path.
2. A `globals.css` file is reachable from the project root.
3. Tailwind directives are present (v4: `@import "tailwindcss"`; v3: `@tailwind`).
4. The AfnoUI theme tokens are present (without them every component renders unstyled; fix with `npx afnoui init --yes`). On Tailwind v3, also that the AfnoUI preset is wired into the config Tailwind loads.
5. Registry URL responds to `GET /index.json` within the circuit-breaker window.

**Exit code:** `0` (all green) or `1` (at least one check failed).

**Examples:**

```bash
npx afnoui doctor
npx afnoui doctor --debug   # also print registry URL
```

## 9. `afnoui diagnose`

**Purpose:** Self-heal common CLI-state issues. Safe to run any time.

**What it fixes:**

* Stale `.afnoui-install.lock` files (older than 5 min AND owner pid is dead).
* Invalid (corrupt-JSON) lock files.
* Cache entries past TTL.
* Invalid (corrupt-JSON) cache entries.

**Examples:**

```bash
npx afnoui diagnose
```

## 10. `afnoui clean`

**Purpose:** Interactive removal of AfnoUI-managed directories.

**Steps (each step asks for confirmation):**

1. Confirm overall: remove `aliases.ui/` (default `components/ui`).
2. If present, prompt to remove `aliases.forms/` (form engine + field components).
3. If present, prompt to remove `aliases.formVariants/` (installed `forms-*` bundles).
4. Remove `afnoui.json`.

**Safety:** `package.json` dependencies are NEVER auto-uninstalled. A kept form folder that sits inside a removed one (e.g. `aliases.forms` under `components/ui`) is preserved, and the walk never follows a symlink out of the project.

**`--dry-run`:** prints what would be removed and kept, deletes nothing (including `afnoui.json`). Needs no confirmation, so it also runs in a non-interactive shell (prompts take their `--yes` answers).

**Unattended:** with `--yes`, steps 1 and 4 run without asking and steps 2–3
**keep** those folders (their default). Without `--yes` in a non-interactive
shell, `clean` exits 1 instead of deleting anything.

```bash
npx afnoui clean
npx afnoui clean --yes      # CI: remove components/ui + afnoui.json, keep the form folders
```

## 11. `afnoui help`

Prints a grouped menu of every command + flag + example. Equivalent to
this document but in the terminal.

```bash
npx afnoui help
npx afnoui <command> --help    # per-command flag reference (commander)
```

## 12. Aliases (`afnoui.json → aliases`)

The CLI auto-detects sensible defaults at `init`. Override by editing
`afnoui.json` after `init`.

| Alias key | Default (app-router) | Default (src-dir) | Default (flat) | Where it routes |
|---|---|---|---|---|
| `components` | `app/components` | `src/components` | `components` | catch-all primitive root |
| `ui` | `app/components/ui` | `src/components/ui` | `components/ui` | base primitives + `progress-shared.tsx` |
| `utils` | `app/lib/utils` | `src/lib/utils` | `lib/utils` | `cn` helper |
| `hooks` | `app/hooks` | `src/hooks` | `hooks` | shared React hooks |
| `lib` | `app/lib` | `src/lib` | `lib` | misc shared modules |
| `forms` | `app/components/forms` | `src/components/forms` | `components/forms` | form engine (RHF/TanStack/Action). Customisable since 2026-12: form variants re-point their engine imports to it at install. |
| `formVariants` | `app/forms` | `src/forms` | `forms` | installed `forms-*` bundles |
| `chartVariants` | `app/charts` | `src/charts` | `charts` | chart variant bundles |
| `tableVariants` | `app/tables` | `src/tables` | `tables` | table variant bundles |
| `kanbanVariants` | `app/kanban` | `src/kanban` | `kanban` | kanban variant bundles |
| `dndVariants` | `app/dnd` | `src/dnd` | `dnd` | DnD variant bundles |
| `uiVariants` | `app/ui-variants` | `src/ui-variants` | `ui-variants` | Lab primitive variant demos (kept out of managed `components/ui`) |

## 13. Variant catalog (358 total)

Slugs you can pass to `afnoui add`. Reference snapshot — query
`npx afnoui list variants` for the live list.

### Forms (10) — supports `--stack rhf|tanstack|action`

```
forms/forms-async-infinite
forms/forms-conditional
forms/forms-contact
forms/forms-display-only
forms/forms-invoice
forms/forms-job-application
forms/forms-login
forms/forms-multi-step
forms/forms-payment
forms/forms-survey
```

### Tables (26) — installs table engine + Pointer DnD on first add

```
tables/tables-clickable-users           tables/tables-page-size-selector
tables/tables-default-pin               tables/tables-per-column-renderer
tables/tables-expert-gallery            tables/tables-pinned-virtualized
tables/tables-expert-pinned-grouped     tables/tables-product-catalog
tables/tables-expert-stats-expand       tables/tables-real-estate-listings
tables/tables-expert-timeline           tables/tables-reusable-cell-renderer
tables/tables-invoice-tracker           tables/tables-sandbox-js-demo
tables/tables-jsx-dialog-renderer       tables/tables-server-crm
tables/tables-jsx-expanded-row-renderer tables/tables-simple-list
tables/tables-jsx-pagination-renderer   tables/tables-sticky-dashboard
tables/tables-minimal-pagination        tables/tables-task-board
tables/tables-no-pagination-list        tables/tables-team-members
tables/tables-order-management          tables/tables-underlined-reports
```

### Kanban (16) — installs kanban engine + Pointer DnD on first add

```
kanban/kanban-bug-tracker               kanban/kanban-jsx-card-dialog
kanban/kanban-compact-grid              kanban/kanban-long-columns
kanban/kanban-content-calendar          kanban/kanban-per-card-renderer
kanban/kanban-crm-pipeline              kanban/kanban-personal-tasks
kanban/kanban-dense-backlog             kanban/kanban-product-roadmap
kanban/kanban-draggable-columns         kanban/kanban-reusable-card-renderer
kanban/kanban-hiring-pipeline           kanban/kanban-rtl-sprint-timeline
kanban/kanban-infinite-scroll-demo      kanban/kanban-sprint-board
```

### Tree (30) — installs the TreeCanvas engine + GraphToolbar on first add

```
tree/tree-afno-architecture             tree/tree-onboarding
tree/tree-afno-features                 tree/tree-org
tree/tree-approval                      tree/tree-panel-runbook
tree/tree-ci-pipeline                   tree/tree-radial
tree/tree-credit-risk                   tree/tree-renderer-fallback
tree/tree-data                          tree/tree-renderer-per-node
tree/tree-decision                      tree/tree-renderer-reusable
tree/tree-dialog-product-catalog        tree/tree-route-site-map
tree/tree-edge-decision-tree            tree/tree-sitemap
tree/tree-edge-survey-flow              tree/tree-static-mindmap
tree/tree-enrolment                     tree/tree-static-org
tree/tree-file-tree                     tree/tree-static-org-chart
tree/tree-fixed-template                tree/tree-support
tree/tree-fulfilment                    tree/tree-table-dialog-orders
tree/tree-mindmap                       tree/tree-table-panel-cohort
```

### DnD (9) — auto-installs Pointer DnD engine (`components/dnd/*`)

```
dnd/buckets                             dnd/multi-list
dnd/files                               dnd/sortable-list
dnd/horizontal-reorder                  dnd/table-reorder
dnd/image-grid                          dnd/trash
                                        dnd/tree
```

### Charts (93) — 17 chart types

```
area / bar / bump / candlestick / donut-progress / funnel / gauge /
heatmap / line / pie / polar-area / radar / radial-bar / sankey /
scatter / treemap / waterfall
```

Use `npx afnoui list variants --json | jq '.[] | select(startswith("charts/"))'`
for the full list.

### Other variant categories (≥1 variant each)

```
accordion (2)   alert (2)   alert-dialog (5)   async-field (4)   badge (4)
breadcrumb (5)  button (4)  card (8)           carousel (7)      checkbox (9)
collapsible (5) combobox (5)command (6)         composite-input (10)
dialog (7)      dropdown (9) form (1)          infinite-field (8) input (1)
menubar (3)     navigation-menu (4)            popover (7)        progress (9)
radio (1)       scroll-area (6)                select (1)         separator (8)
sheet (6)       slider (1)                      switch (5)         tabs (1)
toggle (12)     tooltip (8)
```

## 14. Exit codes

| Code | Meaning |
|---|---|
| `0` | Success (or a no-op, e.g. nothing to update) |
| `1` | Error — invalid arguments, registry fetch failure, validation failure, or `doctor` found a missing check |

## 15. CI recipes

```bash
# Fail the build if a fresh project can't initialize from the registry
npx afnoui init --debug --force
npx afnoui doctor

# Snapshot the list of variants for a release-notes diff
npx afnoui list variants --json > variants.json

# Re-sync every component to the published registry (no fork drift)
xargs -a baseline-list.txt npx afnoui update --

# Auto-repair before running install
npx afnoui diagnose

# Install unattended: never prompts, never replaces files you edited
npx afnoui add forms/forms-contact tables/tables-server-crm --yes

# Switch a variant's transport in CI
npx afnoui transport tables/tables-server-crm --axios --yes
```

Every command that can prompt accepts `--yes`; in a non-interactive shell
without it, `transport` and `clean` refuse and every other prompt keeps your
file. Use `--force` only when you mean to overwrite edits.
