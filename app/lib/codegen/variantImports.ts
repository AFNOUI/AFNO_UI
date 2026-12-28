/**
 * Shared build-time import rewrite for table / kanban / tree variant bundles.
 *
 * A variant file installs two levels below its variants root
 * (`<root>/<family>/<slug>/File.tsx`), and `components/` and `lib/` are siblings
 * of that root on every supported layout (`app/`, `src/app/`, flat). So
 * `@/components/<x>` is always `../../components/<x>` and `@/lib/<x>` is
 * `../../lib/<x>` from inside a variant.
 *
 * Variant files skip the CLI's alias→relative rewriter (DECISION 1.12), so any
 * `@/` import left here ships as-is and breaks in a project whose `@/` doesn't
 * point at the folder the components landed in — the standard Next.js `app/`
 * layout. Each family used to rewrite only its own engine folder; a renderer
 * importing `@/components/ui/badge`, or the tables axios override importing
 * `@/components/tables/transport/context`, slipped through.
 */
export function rewriteVariantAliasImports(source: string): string {
  return source.replace(
    /(from\s+|import\s*\(\s*|import\s+)(["'])@\/(components|lib)\/([^"']+)\2/g,
    (_m, lead: string, quote: string, dir: string, rest: string) => `${lead}${quote}../../${dir}/${rest}${quote}`,
  );
}
