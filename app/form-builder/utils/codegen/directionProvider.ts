import type { FormConfig } from "@/forms/types/types";

/**
 * Direction wiring for a generated static page. A static page renders the
 * field components itself (no form shell), so it mounts the provider the shell
 * would: an explicit `dir` is applied, otherwise the page's direction is
 * followed — either way portaled popovers get the right one.
 */
export function formDirectionWiring(dir: FormConfig["dir"]) {
  return {
    imports: [`import { FormDirectionProvider } from "@/components/forms/FormDirection";`],
    open: dir ? `<FormDirectionProvider dir="${dir}">` : `<FormDirectionProvider>`,
    close: `</FormDirectionProvider>`,
  };
}
