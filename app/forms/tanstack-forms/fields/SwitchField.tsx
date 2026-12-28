import { useStore, type AnyFieldApi } from "@tanstack/react-form";
import { cn } from "@/lib/utils";
import type { SwitchFieldConfig } from "@/forms/types/types";
import { useTanstackFormContext } from "../TanstackFormContext";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { FieldDescription, FieldError, normalizeFieldErrors, useFieldA11y } from "@/components/ui/form-primitives";

export function SwitchField({ config }: { config: SwitchFieldConfig }) {
  const { form } = useTanstackFormContext();
  const fieldErrors = useStore(form.store, (s) => s.fieldMeta[config.name]?.errors);
  const a11y = useFieldA11y({ invalid: normalizeFieldErrors(fieldErrors).length > 0, required: config.required });
  return (
    <form.Field name={config.name}>
      {(field: AnyFieldApi) => (
        <div
          className={cn(
            "flex flex-row items-center justify-between rounded-lg border p-4",
            config.className,
          )}
        >
          <div className="space-y-0.5">
            {(config.switchLabel || config.label) && (
              <Label htmlFor={a11y.controlId} className="text-base">
                {config.switchLabel || config.label}
              </Label>
            )}
            {config.description && (
              <FieldDescription>{config.description}</FieldDescription>
            )}
          </div>
          <Switch
            {...a11y.controlProps}
            checked={field.state.value}
            onCheckedChange={(v) => field.handleChange(v)}
            disabled={config.disabled}
          />
          <FieldError id={a11y.errorId} error={field.state.meta.errors} />
        </div>
      )}
    </form.Field>
  );
}
