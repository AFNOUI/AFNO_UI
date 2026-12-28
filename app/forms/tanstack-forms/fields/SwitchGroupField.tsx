import { useStore, type AnyFieldApi } from "@tanstack/react-form";
import { cn } from "@/lib/utils";
import { useTanstackFormContext } from "../TanstackFormContext";
import type { SwitchGroupFieldConfig } from "@/forms/types/types";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { FieldDescription, FieldError, normalizeFieldErrors, useFieldA11y } from "@/components/ui/form-primitives";

export function SwitchGroupField({
  config,
}: {
  config: SwitchGroupFieldConfig;
}) {
  const { form } = useTanstackFormContext();
  const fieldErrors = useStore(form.store, (s) => s.fieldMeta[config.name]?.errors);
  const a11y = useFieldA11y({ invalid: normalizeFieldErrors(fieldErrors).length > 0, required: config.required });
  const labelId = `${a11y.controlId}-label`;
  return (
    <form.Field name={config.name}>
      {(field: AnyFieldApi) => {
        const values = field.state.value || {};
        return (
          <div className={cn("space-y-3", config.className)}>
            {config.label && (
              <Label id={labelId}>
                {config.label}
                {config.required && (
                  <span className="text-destructive ms-1">*</span>
                )}
              </Label>
            )}
            {config.description && (
              <FieldDescription>{config.description}</FieldDescription>
            )}
            <div
              id={a11y.controlId}
              role="group"
              aria-labelledby={config.label ? labelId : undefined}
              aria-describedby={a11y.controlProps["aria-describedby"]}
              className="space-y-3"
            >
              {config.options.map((o, i) => (
                <div
                  key={o.value}
                  className="flex flex-row items-center justify-between rounded-lg border border-border p-3"
                >
                  <div className="space-y-0.5">
                    <Label htmlFor={`${a11y.controlId}-${i}`} className="font-normal cursor-pointer">
                      {o.label}
                    </Label>
                    {o.description && (
                      <p className="text-xs text-muted-foreground">
                        {o.description}
                      </p>
                    )}
                  </div>
                  <Switch
                    id={`${a11y.controlId}-${i}`}
                    checked={values[o.value] || false}
                    disabled={config.disabled || o.disabled}
                    onCheckedChange={(checked) =>
                      field.handleChange({ ...values, [o.value]: checked })
                    }
                  />
                </div>
              ))}
            </div>
            <FieldError id={a11y.errorId} error={field.state.meta.errors} />
          </div>
        );
      }}
    </form.Field>
  );
}
