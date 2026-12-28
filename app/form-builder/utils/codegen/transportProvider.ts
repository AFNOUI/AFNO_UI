import type { TransportChoice } from "@/lib/codegen/transport";

/**
 * The `FormTransportProvider` wiring a generated page needs for a non-default
 * transport (R-56): async / infinite option loading then uses the same client
 * and query cache as the rest of the bundle. With the default fetch + React
 * state nothing is mounted, and `imports` / `open` / `close` are empty.
 *
 * Shared by the config page and every static page, so the two modes can't
 * disagree about how a transport is wired.
 *
 * `indent` is the whitespace that follows the opening tag, i.e. the column the
 * wrapped element starts at.
 */
export function formTransportProviderWiring(transport: TransportChoice, indent = "      ") {
  const providerProps = [
    transport.http === "axios" ? "transport={optionsTransport}" : "",
    transport.query === "tanstack" ? "adapter={optionsQueryAdapter}" : "",
  ].filter(Boolean).join(" ");

  if (!providerProps) return { imports: [] as string[], open: "", close: "" };

  // Both come through `./hooks`: a page never imports `./services` (R-55).
  const fromHooks = [
    ...(transport.http === "axios" ? ["optionsTransport"] : []),
    ...(transport.query === "tanstack" ? ["optionsQueryAdapter"] : []),
  ];
  return {
    imports: [
      `import { FormTransportProvider } from "@/components/forms/transport/context";`,
      `import { ${fromHooks.join(", ")} } from "./hooks";`,
    ],
    open: `<FormTransportProvider ${providerProps}>\n${indent}`,
    close: `\n${indent}</FormTransportProvider>`,
  };
}
