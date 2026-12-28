import type { FormConfig } from "@/forms/types/types";
import { DEFAULT_TRANSPORT, type TransportChoice } from "@/lib/codegen/transport";

import { formTransportProviderWiring } from "../transportProvider";
import { formDirectionWiring } from "../directionProvider";
import {
  buildDefaultValues,
  buildSubmitExcludedSetLiteral,
  generateSectionFieldsJSX,
  getFieldImports,
} from "../sectionRendering";

/**
 * Generate the complete static page code for React Hook Form.
 * Static mode always uses compile-time schema (no JSON config exists to build from at runtime).
 */
export function generateStaticRHF(config: FormConfig, transport: TransportChoice = DEFAULT_TRANSPORT): string {
  const fieldImports = getFieldImports(config);
  const defaults = buildDefaultValues(config);
  const submitExcluded = buildSubmitExcludedSetLiteral(config);
  const provider = formTransportProviderWiring(transport, "    ");
  const direction = formDirectionWiring(config.dir);

  const imports = [
    `import { useState } from "react";`,
    `import { useForm } from "react-hook-form";`,
    `import { zodResolver } from "@hookform/resolvers/zod";`,
    `import { Form } from "@/components/ui/form";`,
    `import { Button } from "@/components/ui/button";`,
    `import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";`,
    `import { Alert, AlertDescription } from "@/components/ui/alert";`,
    `import { AlertCircle, X } from "lucide-react";`,
    ...fieldImports.map(f => `import { ${f.component} } from "@/components/forms/react-hook-form/fields/${f.file.replace('.tsx', '')}";`),
    `import { useFormSubmit } from "./hooks";`,
    ...provider.imports,
    ...direction.imports,
    `import { formSchema } from "./formSchema";`,
  ];

  // Build section JSX
  const sectionsJSX = config.sections.map((section: FormConfig["sections"][number], i: number) => {
    const cols = section.columns || 1;
    const colClass = cols === 2 ? ' md:grid-cols-2' : cols === 3 ? ' md:grid-cols-3' : cols === 4 ? ' md:grid-cols-4' : '';
    const fieldsJSX = generateSectionFieldsJSX(section, 14);

    if (config.sections.length === 1 && !section.title) {
      return `            <div className="grid gap-4${colClass}">
${fieldsJSX}
            </div>`;
    }

    return `            <Card>
              <CardHeader>
                <CardTitle>${section.title || `Section ${i + 1}`}</CardTitle>${section.description ? `\n                <CardDescription>${section.description}</CardDescription>` : ''}
              </CardHeader>
              <CardContent className="grid gap-4${colClass}">
${fieldsJSX}
              </CardContent>
            </Card>`;
  }).join('\n\n');

  return `${imports.join('\n')}

export default function MyFormPage() {
  const SUBMIT_EXCLUDED = ${submitExcluded};
  const { submit } = useFormSubmit();
  const [globalError, setGlobalError] = useState<string | null>(null);

  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: ${JSON.stringify(defaults, null, 4).split('\n').map((l, i) => i === 0 ? l : '    ' + l).join('\n')},
    mode: "onSubmit",
  });

  const onSubmit = form.handleSubmit(async (data) => {
    const payload = { ...data } as Record<string, unknown>;
    for (const name of SUBMIT_EXCLUDED) {
      delete payload[name];
      const p = \`\${name}__\`;
      for (const k of Object.keys(payload)) {
        if (k.startsWith(p)) delete payload[k];
      }
    }
    setGlobalError(null);
    try {
      await submit(payload);
    } catch (error: any) {
      const backend = error?.response?.data ?? error;
      for (const fieldError of backend?.errors ?? []) {
        form.setError(fieldError.field, { type: "server", message: fieldError.message });
      }
      if (!backend?.errors?.length || backend?.message) {
        setGlobalError(backend?.message || error?.message || "An unexpected error occurred");
      }
    }
  });

  return (
    ${direction.open}${provider.open}<div className="container mx-auto py-8 max-w-3xl">
      <Form {...form}>
        <form onSubmit={onSubmit} className="space-y-6">
          {globalError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="flex items-center justify-between">
                {globalError}
                <button type="button" aria-label="Dismiss error" onClick={() => setGlobalError(null)}><X className="h-4 w-4" /></button>
              </AlertDescription>
            </Alert>
          )}

${sectionsJSX}

            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Submitting..." : "${config.submitLabel || 'Submit'}"}
            </Button>
        </form>
      </Form>
    </div>${provider.close}${direction.close}
  );
}
`;
}
