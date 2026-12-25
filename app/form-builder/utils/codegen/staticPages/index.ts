import type { FormConfig } from "@/forms/types/types";
import { DEFAULT_TRANSPORT, type TransportChoice } from "@/lib/codegen/transport";

import type { FormLibrary } from "../types";

import { generateStaticAction } from "./action";
import { generateStaticRHF } from "./rhf";
import { generateStaticTanStack } from "./tanstack";

/** Generate static page code — dispatches to library-specific generator */
export function generateStaticPageCode(
  config: FormConfig,
  library: FormLibrary,
  // Static pages still render the async / infinite field components, which load
  // their options through the transport port — so they mount the provider too.
  transport: TransportChoice = DEFAULT_TRANSPORT,
): string {
  switch (library) {
    case 'rhf': return generateStaticRHF(config, transport);
    case 'tanstack': return generateStaticTanStack(config, transport);
    case 'action': return generateStaticAction(config, transport);
  }
}

export { generateStaticAction, generateStaticRHF, generateStaticTanStack };
