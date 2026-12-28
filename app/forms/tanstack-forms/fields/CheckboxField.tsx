import { useStore, type AnyFieldApi } from "@tanstack/react-form";
import { cn } from "@/lib/utils";
import type { CheckboxFieldConfig } from "@/forms/types/types";
import { useTanstackFormContext } from "../TanstackFormContext";

import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldDescription, FieldError, normalizeFieldErrors, useFieldA11y } from "@/components/ui/form-primitives";

export function CheckboxField({ config }: { config: CheckboxFieldConfig }) {
  const { form } = useTanstackFormContext();
  const fieldErrors = useStore(form.store, (s) => s.fieldMeta[config.name]?.errors);
  const a11y = useFieldA11y({ invalid: normalizeFieldErrors(fieldErrors).length > 0, required: config.required });
  return (
    <form.Field name={config.name}>
      {(field: AnyFieldApi) => (
        <div className={cn("flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4", config.className)}>
          <Checkbox {...a11y.controlProps} checked={field.state.value} onCheckedChange={(v) => field.handleChange(v)} disabled={config.disabled} />
          <div className="space-y-1 leading-none">
            {(config.checkboxLabel || config.label) && <Label htmlFor={a11y.controlId} className="cursor-pointer">{config.checkboxLabel || config.label}{config.required && <span className="text-destructive ms-1">*</span>}</Label>}
            {config.description && <FieldDescription>{config.description}</FieldDescription>}
          </div>
          <FieldError id={a11y.errorId} error={field.state.meta.errors} />
        </div>
      )}
    </form.Field>
  );
}
